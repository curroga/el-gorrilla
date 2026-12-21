import assert from 'node:assert/strict';
import test from 'node:test';
import { createParkingDetector } from './parking.ts';
import { trajectories } from './trajectories.mjs';

const parked = { type: 'aparcamiento', timestamp: 35000, latitude: 0, longitude: 0 };
const released = { ...parked, type: 'liberación', timestamp: 81000 };
const timelines = {
  'Conduces, paras y caminas': [parked],
  'Paras en un semáforo y arrancas': [],
  'Circulas en un atasco': [],
  'Vuelves al coche y arrancas': [parked, released],
  'Regresas al coche a recoger algo': [parked],
  'Pasas andando junto al coche': [parked],
  'Pierdes la señal GPS': [
    { ...parked, timestamp: 146000, longitude: 197 * 180 / (Math.PI * 6371000) },
    { ...released, timestamp: 323000, longitude: 197 * 180 / (Math.PI * 6371000) },
  ],
};

for (const [name, expected] of Object.entries(timelines)) {
  test(name, () => {
    const detect = createParkingDetector();
    const events = trajectories[name].map(sample => detect(sample)).filter(Boolean);
    assert.deepEqual(events, expected);
  });
}
