// Regression probes from the independent verification of odd/tasks/prueba-calle.md (S2-S5).
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from './session.ts';
import { buildReport } from './report.ts';
import { trajectories } from './trajectories.mjs';

const route = trajectories['Vuelves al coche y arrancas'];

test('S2: identificadores obsoletos o inválidos no cambian la vista', () => {
  const s = createSession();
  const a = route.slice(0, 35).map((x) => s.receive(x)).at(-1);
  const b = route.slice(35).map((x) => s.receive(x)).at(-1);
  const before = JSON.stringify(b);
  for (const id of [a.pendingId, null, undefined, 0, -1, b.pendingId + 1, String(b.pendingId), NaN]) {
    for (const confirmed of [true, false]) assert.equal(JSON.stringify(s.resolve(id, confirmed)), before);
  }
});

test('S2: los identificadores no se repiten entre sesiones y uno ajeno se ignora', () => {
  const s1 = createSession();
  const s2 = createSession();
  const v1 = route.slice(0, 35).map((x) => s1.receive(x)).at(-1);
  const v2 = route.slice(0, 35).map((x) => s2.receive(x)).at(-1);
  assert.notEqual(v1.pendingId, v2.pendingId);
  const before = JSON.stringify(v2);
  assert.equal(JSON.stringify(s2.resolve(v1.pendingId, true)), before);
});

test('S3: en la simulación la caducidad usa el reloj ficticio', () => {
  const s = createSession();
  let v = s.snapshot();
  while (!v.pending && v.cursor < route.length) v = s.advance(route);
  assert.ok(v.pending, 'el trayecto debe producir un indicio');
  const time = v.history.at(-1).time;
  const resolved = s.resolve(v.pendingId, true);
  const added = s.expire().transitions.slice(resolved.transitions.length);
  assert.ok(added.length > 0, 'la caducidad debe registrar una transición');
  for (const message of added) {
    assert.ok(message.startsWith(time), message);
  }
});

test('S4: en los siete trayectos el cursor avanza, se detiene al final y no cambia al decidir', () => {
  for (const r of Object.values(trajectories)) {
    const s = createSession();
    let v = s.snapshot();
    while (v.cursor < r.length) {
      const previous = v.cursor;
      v = s.advance(r);
      assert.ok(v.cursor > previous);
      if (v.pending) {
        const cursor = v.cursor;
        v = s.resolve(v.pendingId, true);
        assert.equal(v.cursor, cursor);
      }
    }
    assert.equal(s.advance(r), v);
    assert.equal(s.advance(r), v);
  }
});

test('S5: en los siete trayectos, coordenadas de alta precisión nunca aparecen en el informe', () => {
  for (const original of Object.values(trajectories)) {
    const r = original.map((x) => ({
      ...x,
      latitude: 40.41677539811823 + x.latitude * 1e-3,
      longitude: -3.70379012345678 + x.longitude * 1e-3,
    }));
    const s = createSession(() => Date.now());
    const views = [];
    for (const x of r) {
      let v = s.receive(x);
      if (v.pending) v = s.resolve(v.pendingId, false);
      views.push(v);
    }
    views.push(s.expire());
    for (const v of views) {
      const text = buildReport('GPS', v);
      if (v.reading) assert.ok(!text.includes(v.reading.position));
      for (const x of r) {
        for (const value of [x.latitude, x.longitude]) {
          for (let digits = 2; digits <= 8; digits++) {
            const fixed = value.toFixed(digits);
            assert.ok(!text.includes(fixed) && !text.includes(fixed.replace('.', ',')));
          }
        }
      }
    }
  }
});
