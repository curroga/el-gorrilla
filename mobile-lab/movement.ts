export const maxAgeMs = 5000;
export const unknownMovement = 'Sin determinar';

type Sample = { speed: number | null; accuracy: number | null };

function classify({ speed, accuracy }: Sample) {
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 15 ||
      speed == null || !Number.isFinite(speed) || speed < 0) return unknownMovement;

  if (speed <= 0.3) return 'Reposo';
  if (speed >= 0.8 && speed <= 2) return 'A pie';
  if (speed >= 6) return 'Posible vehículo';
  return unknownMovement;
}

export function createMovementEstimator() {
  let lastTime = -Infinity;
  let candidate = unknownMovement;
  let count = 0;

  return (timestamp: number, sample: Sample, now: number) => {
    if (!Number.isFinite(timestamp) || timestamp <= lastTime ||
        timestamp > now || now - timestamp > maxAgeMs) {
      count = 0;
      return unknownMovement;
    }

    const movement = classify(sample);
    if (timestamp - lastTime > maxAgeMs || movement !== candidate) count = 0;
    lastTime = timestamp;
    candidate = movement;
    count += 1;
    return count >= 3 ? candidate : unknownMovement;
  };
}
