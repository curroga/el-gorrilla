import assert from 'node:assert/strict';
import test from 'node:test';
import { createMovementEstimator } from './movement.ts';
import { formatHistoryEntry, formatReading } from './format.ts';

test('el historial solo incluye la hora local de la muestra, la velocidad y la precisión', () => {
  const timestamp = new Date(2026, 4, 12, 8, 3, 5).getTime();
  const coords = { latitude: 37.4012346, longitude: -5.987654, speed: 2.5, accuracy: 6.25 };
  assert.deepEqual(formatHistoryEntry(timestamp, coords), {
    time: '08:03:05', speed: '9.0 km/h', accuracy: '6.3 m',
  });
});

test('muestra coordenadas, convierte m/s a km/h y conserva la precisión en metros', () => {
  assert.deepEqual(formatReading({
    latitude: 37.4012346, longitude: -5.987654, speed: 2.5, accuracy: 6.25,
  }), { position: '37.401235, -5.987654', speed: '9.0 km/h', accuracy: '6.3 m' });
});

test('distingue el reposo de la falta de datos', () => {
  const point = { latitude: 0, longitude: 0, speed: 0, accuracy: 0 };
  assert.deepEqual(formatReading(point), {
    position: '0.000000, 0.000000', speed: '0.0 km/h', accuracy: '0.0 m',
  });
  assert.deepEqual(formatReading({ ...point, speed: null, accuracy: null }), {
    position: '0.000000, 0.000000', speed: '—', accuracy: '—',
  });
  assert.equal(formatReading({ ...point, speed: -1 }).speed, '—');
});

const unknown = 'Sin determinar';

test('exige tres muestras consecutivas por estado e ignora picos aislados', () => {
  const estimate = createMovementEstimator();
  const speeds = [0, 0.1, 0.3, 12, 0.8, 1.4, 2, 6, 9, 12];
  assert.deepEqual(speeds.map((speed, i) =>
    estimate(i * 1000, { speed, accuracy: 15 }, i * 1000)
  ), [
    unknown, unknown, 'Reposo', unknown, unknown, unknown, 'A pie',
    unknown, unknown, 'Posible vehículo',
  ]);
});

test('las velocidades ambiguas y las lecturas no fiables rompen la secuencia', () => {
  const good = { speed: 1, accuracy: 5 };
  for (const change of [
    { speed: 0.5 }, { speed: 4 }, { speed: null }, { speed: -1 }, { speed: Infinity },
    { accuracy: null }, { accuracy: -1 }, { accuracy: 16 }, { accuracy: NaN },
  ]) {
    const estimate = createMovementEstimator();
    const samples = [good, good, ...Array(3).fill({ ...good, ...change }), good, good];
    assert.deepEqual(samples.map((coords, i) => estimate(i * 1000, coords, i * 1000)),
      Array(samples.length).fill(unknown));
  }
});

test('descarta muestras antiguas, futuras, repetidas o desordenadas', () => {
  const coords = { speed: 0, accuracy: 5 };
  for (const [timestamp, now] of [[NaN, 2000], [500, 2000], [1000, 2000], [2000, 8000], [3000, 2000]]) {
    const estimate = createMovementEstimator();
    estimate(0, coords, 0);
    estimate(1000, coords, 1000);
    assert.equal(estimate(timestamp, coords, now), unknown);
    assert.equal(estimate(now, coords, now), unknown);
  }
});

test('tras una pausa o al iniciar otra sesión vuelve a reunir muestras', () => {
  const estimate = createMovementEstimator();
  const coords = { speed: 10, accuracy: 5 };
  assert.deepEqual([0, 1000, 2000, 8000, 9000, 10000].map(t => estimate(t, coords, t)),
    [unknown, unknown, 'Posible vehículo', unknown, unknown, 'Posible vehículo']);
  assert.equal(createMovementEstimator()(11000, coords, 11000), unknown);
});
