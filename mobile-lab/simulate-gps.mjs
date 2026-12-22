import { createParkingDetector } from './parking.ts';
import { trajectories } from './trajectories.mjs';

for (const [name, samples] of Object.entries(trajectories)) {
  const detect = createParkingDetector();
  const timeline = [];
  for (const sample of samples) {
    const event = detect(sample);
    if (event) timeline.push(`${event.type} a los ${event.timestamp / 1000} s`);
  }
  console.log(`${name}: ${timeline.join(' → ') || 'sin indicios'}`);
}
