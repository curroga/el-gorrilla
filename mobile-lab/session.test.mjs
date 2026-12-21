import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from './session.ts';
import { trajectories } from './trajectories.mjs';

const route = trajectories['Vuelves al coche y arrancas'];

for (const [name, samples] of Object.entries(trajectories)) {
  test(`Sesión: ${name}`, () => {
    const session = createSession();
    const events = [];
    let view = session.snapshot();
    while (view.history.length < samples.length) {
      const previous = view;
      view = session.advance(samples);
      assert.ok(view.history.length > previous.history.length);
      if (view.history.length < samples.length) {
        assert.equal(view.transitions.length, previous.transitions.length + 1);
      }
      if (view.pending && view.pending !== previous.pending) events.push(view.pending);
    }
    assert.equal(view.history.length, samples.length);
    const expected = {
      'Conduces, paras y caminas': ['aparcamiento'],
      'Paras en un semáforo y arrancas': [],
      'Circulas en un atasco': [],
      'Vuelves al coche y arrancas': ['aparcamiento', 'liberación'],
      'Regresas al coche a recoger algo': ['aparcamiento'],
      'Pasas andando junto al coche': ['aparcamiento'],
      'Pierdes la señal GPS': ['aparcamiento', 'liberación'],
    };
    assert.deepEqual(events, expected[name]);
  });
}

test('solo registra cambios de movimiento y la caducidad; otra sesión comienza limpia', () => {
  const session = createSession();
  const view = route.slice(0, 5).map(s => session.receive(s)).at(-1);
  assert.equal(view.movement, 'Posible vehículo');
  assert.deepEqual(view.transitions, [`${view.history[2].time} · Posible vehículo`]);
  assert.equal(view.history.length, 5);
  assert.deepEqual(Object.keys(view.history[0]), ['time', 'speed', 'accuracy']);
  const expired = session.expire();
  assert.equal(expired.movement, 'Sin determinar');
  assert.equal(expired.distance, null);
  assert.equal(expired.transitions.length, 2);
  const fresh = createSession().receive(route[5]);
  assert.equal(fresh.history.length, 1);
  assert.deepEqual(fresh.transitions, []);
});

test('descartar el aparcamiento borra el punto y evita una falsa liberación', () => {
  const session = createSession();
  const view = route.slice(0, 35).map(s => session.receive(s)).at(-1);
  assert.equal(view.distance, 36);
  assert.equal(view.pending, 'aparcamiento');
  const corrected = session.resolve(false);
  assert.equal(corrected.distance, null);
  assert.equal(corrected.pending, null);
  assert.match(corrected.transitions.at(-1), /aparcamiento descartado/);
  for (const sample of route.slice(35)) assert.equal(session.receive(sample).pending, null);
});

test('confirmar conserva el punto y descartar la liberación lo recupera', () => {
  const session = createSession();
  for (const sample of route.slice(0, 35)) session.receive(sample);
  const confirmed = session.resolve(true);
  assert.equal(confirmed.pending, null);
  assert.equal(confirmed.distance, 36);
  assert.match(confirmed.transitions.at(-1), /aparcamiento confirmado/);
  const end = route.slice(35).map(s => session.receive(s)).at(-1);
  assert.equal(end.pending, 'liberación');
  assert.equal(end.distance, null);
  const restored = session.resolve(false);
  assert.equal(restored.pending, null);
  assert.equal(restored.distance, 100);
  assert.match(restored.transitions.at(-1), /liberación descartada/);
  assert.equal(session.receive({ ...route.at(-1), timestamp: 88000 }).distance, 100);
});

test('confirmar la liberación deja la sesión sin coche', () => {
  const session = createSession();
  for (const sample of route) session.receive(sample);
  const confirmed = session.resolve(true);
  assert.equal(confirmed.pending, null);
  assert.equal(confirmed.distance, null);
  assert.match(confirmed.transitions.at(-1), /liberación confirmada/);
});
