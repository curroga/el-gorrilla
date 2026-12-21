import { formatHistoryEntry, formatReading } from './format.ts';
import { unknownMovement } from './movement.ts';
import { createParkingTracker, type Sample } from './parking.ts';

type Detection = 'aparcamiento' | 'liberación';

export function createSession() {
  const tracker = createParkingTracker();
  let pending: Detection | null = null;
  let movement = unknownMovement;
  let reading: ReturnType<typeof formatReading> | null = null;
  let history: ReturnType<typeof formatHistoryEntry>[] = [];
  let transitions: string[] = [];

  function snapshot() {
    return { history, transitions, pending, reading, movement,
      distance: tracker.distance, parked: tracker.parked };
  }

  function log(message: string) {
    transitions = [...transitions, `${history.at(-1)?.time} · ${message}`];
  }

  function updateMovement() {
    if (movement === tracker.movement) return;
    movement = tracker.movement;
    log(movement);
  }

  function receive(sample: Sample, now = sample.timestamp) {
    const event = tracker.detect(sample, now);
    reading = formatReading(sample);
    history = [...history, formatHistoryEntry(sample.timestamp, sample)];
    updateMovement();
    if (event) {
      pending = event.type;
      log(`Posible ${pending}`);
    }
    return snapshot();
  }

  function advance(route: Sample[]) {
    const count = transitions.length;
    while (history.length < route.length && transitions.length === count) {
      receive(route[history.length]);
    }
    return snapshot();
  }

  function expire() {
    tracker.expire();
    reading = null;
    updateMovement();
    return snapshot();
  }

  function resolve(confirmed: boolean) {
    if (pending) {
      tracker.resolve(confirmed);
      if (pending === 'aparcamiento') log(confirmed ? 'aparcamiento confirmado' : 'aparcamiento descartado');
      else log(confirmed ? 'liberación confirmada' : 'liberación descartada');
      pending = null;
    }
    return snapshot();
  }

  return { receive, advance, expire, resolve, snapshot };
}
