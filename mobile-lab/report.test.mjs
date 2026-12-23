import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReport } from './report.ts';
import { createSession } from './session.ts';
import { trajectories } from './trajectories.mjs';

// Desplaza el trayecto a coordenadas reconocibles para buscarlas en el texto.
const route = trajectories['Vuelves al coche y arrancas'].map(sample => ({
  ...sample, latitude: 37.3891234 + sample.latitude, longitude: -5.9845678 + sample.longitude,
}));

const columns = 'hora · velocidad · precisión horizontal · desde la lectura anterior · hasta el coche';

function run() {
  const session = createSession();
  let view = session.snapshot();
  while (!view.pending && view.cursor < route.length) view = session.advance(route);
  assert.ok(view.pending, 'el trayecto debe producir un indicio');
  view = session.resolve(view.pendingId, true);
  while (view.cursor < route.length) view = session.advance(route);
  return view;
}

test('resume modo, transiciones, decisiones, velocidades y precisión con sus horas', () => {
  const view = run();
  const text = buildReport('Simulación · Vuelves al coche y arrancas', view);
  const lines = text.split('\n');
  assert.equal(lines[0], 'Gorrilla Lab · resultados de la prueba');
  assert.equal(lines[1], 'Modo: Simulación · Vuelves al coche y arrancas');
  for (const message of view.transitions) assert.ok(lines.includes(message), message);
  assert.ok(text.includes('aparcamiento confirmado'));
  assert.ok(text.includes('Posible liberación'));
  for (const { time, speed, accuracy, step, car } of view.history) {
    assert.ok(lines.includes(`${time} · ${speed} · ${accuracy} · ${step} · ${car}`));
  }
  assert.ok(lines.includes(`Lecturas (${view.history.length}): ${columns}`));
});

test('nunca incluye coordenadas, aunque sí distancias', () => {
  const session = createSession();
  const live = route.slice(0, 20).map(s => session.receive(s)).at(-1);
  assert.ok(live.reading.position.includes('37.389'), 'la lectura en directo sí tiene la posición');
  for (const view of [live, run()]) {
    const text = buildReport('GPS', view);
    assert.ok(!text.includes(live.reading.position));
    for (const sample of route) {
      for (const value of [sample.latitude, sample.longitude]) {
        for (const digits of [3, 4, 5, 6]) assert.ok(!text.includes(value.toFixed(digits)), `${value}`);
        assert.ok(!text.includes(String(value)));
      }
    }
    assert.match(text, / m · \d+\.\d m · /);
    assert.doesNotMatch(text, /37[.,]38|5[.,]98|latitud|longitud|posición/i);
  }
});

test('indica cuando todavía no hay datos', () => {
  const text = buildReport('GPS', createSession().snapshot());
  assert.equal(text, [
    'Gorrilla Lab · resultados de la prueba', 'Modo: GPS',
    '', 'Transiciones (0)', 'Sin transiciones',
    '', `Lecturas (0): ${columns}`, 'Sin lecturas',
  ].join('\n'));
});
