// Un segundo por muestra. Recorridos ficticios sobre el ecuador, en metros.
function route(...legs) {
  let time = 0;
  let east = -40;
  const samples = [];
  for (const [seconds, velocity, accuracy = 4] of legs) {
    if (velocity === null) {
      time += seconds;
      continue;
    }
    for (let i = 0; i < seconds; i++) {
      east += velocity;
      samples.push({
        timestamp: ++time * 1000, speed: Math.abs(velocity), accuracy,
        latitude: 0, longitude: east * 180 / (Math.PI * 6371000),
      });
    }
  }
  return samples;
}

const drive = [5, 8];
const stop = [6, 0];
const walk = [30, 1.5];
const back = [30, -1.5];
const depart = [10, 10];
const park = [drive, stop, walk];
const gap = [10, null];
const poor = [1, 0, 60];

export const trajectories = {
  'Conduces, paras y caminas': route(...park, [30, 1.5]),
  'Paras en un semáforo y arrancas': route(drive, stop, depart, [130, 0], walk),
  'Circulas en un atasco': route(drive, stop, [10, 1.5], stop, [8, 1], drive, stop, [20, 3], walk),
  'Vuelves al coche y arrancas': route(...park, back, stop, depart),
  'Regresas al coche a recoger algo': route(...park, back, stop, walk, depart),
  'Pasas andando junto al coche': route(...park, back, [30, -1.5]),
  'Pierdes la señal GPS': route(
    drive, stop, gap, walk, drive, stop, [18, 1.5], poor, walk,
    ...park, back, gap, depart, [10, -10], back, walk, poor, depart,
    [10, -10], [10, -1.5], [10, 1.5], stop, depart,
  ),
};
