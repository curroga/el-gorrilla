import assert from 'node:assert/strict';
import test from 'node:test';
import { formatReading } from './format.ts';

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
