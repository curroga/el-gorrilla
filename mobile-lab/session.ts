import { formatHistoryEntry, formatReading, formatTime } from './format.ts';
import { unknownMovement } from './movement.ts';
import { createParkingTracker, metres, type Sample } from './parking.ts';

type Detection = 'aparcamiento' | 'liberación';

// Identificadores únicos también entre sesiones: una pulsación antigua nunca coincide con otra.
let detections = 0;

// Sin reloj propio, la sesión sigue la hora de la última muestra: el reloj ficticio de la simulación.
export function createSession(clock?: () => number) {
  const tracker = createParkingTracker();
  let pending: Detection | null = null;
  let pendingId: number | null = null;
  let cursor = 0;
  let lastTimestamp = 0;
  let movement = unknownMovement;
  let reading: ReturnType<typeof formatReading> | null = null;
  let previous: Sample | null = null;
  let history: (ReturnType<typeof formatHistoryEntry> & { step: string; car: string })[] = [];
  let transitions: string[] = [];
  let view = build();

  function build() {
    return { history, transitions, pending, pendingId, cursor, reading, movement,
      distance: tracker.distance, parked: tracker.parked };
  }

  function snapshot() {
    return view;
  }

  function log(time: number, message: string) {
    transitions = [...transitions, `${formatTime(time)} · ${message}`];
  }

  function now() {
    return clock ? clock() : lastTimestamp;
  }

  function updateMovement(time: number) {
    if (movement === tracker.movement) return;
    movement = tracker.movement;
    log(time, movement);
  }

  // Metros desde la última posición válida, aunque la precisión sea mala: así se ven los saltos del GPS.
  function measureStep(sample: Sample) {
    if (!Number.isFinite(sample.latitude) || !Number.isFinite(sample.longitude)) return '—';
    const step = previous ? `${metres(previous, sample).toFixed(1)} m` : '—';
    previous = sample;
    return step;
  }

  function measureCar() {
    if (tracker.distance !== null) return `${tracker.distance} m`;
    return tracker.stopDistance === null ? '—' : `${tracker.stopDistance} m (parada)`;
  }

  function receive(sample: Sample, now = sample.timestamp) {
    const event = tracker.detect(sample, now);
    lastTimestamp = sample.timestamp;
    reading = formatReading(sample);
    history = [...history, {
      ...formatHistoryEntry(sample.timestamp, sample), step: measureStep(sample), car: measureCar(),
    }];
    updateMovement(sample.timestamp);
    if (event) {
      pending = event.type;
      pendingId = ++detections;
      log(sample.timestamp, `Posible ${pending}`);
    }
    return view = build();
  }

  function advance(route: Sample[]) {
    const count = transitions.length;
    while (cursor < route.length && transitions.length === count) {
      receive(route[cursor++]);
    }
    return view;
  }

  function expire() {
    tracker.expire();
    reading = null;
    updateMovement(now());
    return view = build();
  }

  // Solo cuenta la pulsación hecha sobre el indicio que sigue en pantalla.
  function resolve(id: number | null, confirmed: boolean) {
    if (!pending || id !== pendingId) return view;
    tracker.resolve(confirmed);
    if (pending === 'aparcamiento') log(now(), confirmed ? 'aparcamiento confirmado' : 'aparcamiento descartado');
    else log(now(), confirmed ? 'liberación confirmada' : 'liberación descartada');
    pending = null;
    pendingId = null;
    return view = build();
  }

  return { receive, advance, expire, resolve, snapshot };
}
