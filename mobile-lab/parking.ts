import { createMovementEstimator, maxAgeMs, unknownMovement } from './movement.ts';

type Point = { latitude: number; longitude: number };
export type Sample = Point & { timestamp: number; speed: number | null; accuracy: number | null };
type Indication = Point & { type: 'aparcamiento' | 'liberación'; timestamp: number };

export function metres(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function createParkingDetector() {
  return createParkingTracker().detect;
}

export function createParkingTracker() {
  let movement = unknownMovement;
  let released: Point | null = null;
  let current: Point | null = null;
  let estimate = createMovementEstimator();
  let lastTime = -Infinity;
  let parked: Point | null = null;
  let driving = false;
  let stop: (Point & { since: number }) | null = null;
  let walkingSince: number | null = null;
  let nearAt = -Infinity;
  let uncertain = 0;

  function clearSequence() {
    driving = false;
    stop = null;
    walkingSince = null;
    nearAt = -Infinity;
  }

  function interrupt() {
    clearSequence();
    movement = unknownMovement;
    estimate = createMovementEstimator();
    uncertain = 0;
  }

  function detect(sample: Sample, now = sample.timestamp): Indication | null {
    current = null;
    const { timestamp, latitude, longitude, speed, accuracy } = sample;
    if (!Number.isFinite(timestamp) || !Number.isFinite(now) || timestamp <= lastTime ||
        timestamp > now || now - timestamp > maxAgeMs) {
      interrupt();
      return null;
    }
    if (timestamp - lastTime > maxAgeMs) interrupt();
    lastTime = timestamp;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
        speed == null || !Number.isFinite(speed) || speed < 0 ||
        accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 15) {
      interrupt();
      return null;
    }

    current = { latitude, longitude };
    movement = estimate(timestamp, sample, now);
    // El estimador tarda dos lecturas en confirmar cada cambio de categoría.
    if (movement === unknownMovement) {
      if (walkingSince !== null) stop = null;
      walkingSince = null;
      if (++uncertain > 2) interrupt();
      return null;
    }
    uncertain = 0;

    if (parked) {
      const distance = metres(parked, sample);
      if (movement === 'A pie') nearAt = distance <= 12 ? timestamp : -Infinity;
      if (movement === 'Reposo' && distance > 12) nearAt = -Infinity;
      if (movement === 'Posible vehículo' && timestamp - nearAt <= 15000 && distance >= 40) {
        released = parked;
        parked = null;
        driving = true;
        return { type: 'liberación', timestamp, ...released };
      }
      return null;
    }

    if (movement === 'Posible vehículo') {
      driving = true;
      stop = null;
    } else if (movement === 'Reposo') {
      if (driving) stop = { latitude, longitude, since: timestamp };
      else if (stop && metres(stop, sample) > 12) stop = null;
      driving = false;
      walkingSince = null;
    } else {
      driving = false;
      if (!stop) return null;
      const distance = metres(stop, sample);
      if (walkingSince === null && (distance > 15 || timestamp - stop.since > 120000)) {
        stop = null;
        return null;
      }
      walkingSince ??= timestamp;
      if (timestamp - walkingSince >= 20000 && distance >= 35) {
        released = null;
        parked = { latitude: stop.latitude, longitude: stop.longitude };
        stop = null;
        walkingSince = null;
        return { type: 'aparcamiento', timestamp, ...parked };
      }
    }
    return null;
  }

  return {
    detect,
    get movement() { return movement; },
    get parked() { return parked !== null; },
    get distance() { return parked && current ? Math.round(metres(parked, current)) : null; },
    // Metros hasta la parada que todavía puede acabar en aparcamiento.
    get stopDistance() { return !parked && stop && current ? Math.round(metres(stop, current)) : null; },
    expire() {
      current = null;
      interrupt();
    },
    resolve(confirmed: boolean) {
      if (!confirmed) {
        // Sin una liberación pendiente, descartar significa quitar el aparcamiento.
        parked = released;
        clearSequence();
      }
      released = null;
    },
  };
}
