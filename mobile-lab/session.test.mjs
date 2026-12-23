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
    while (view.cursor < samples.length) {
      const previous = view;
      view = session.advance(samples);
      assert.ok(view.cursor > previous.cursor);
      assert.equal(view.history.length, view.cursor);
      if (view.history.length < samples.length) {
        assert.equal(view.transitions.length, previous.transitions.length + 1);
      }
      if (view.pending && view.pending !== previous.pending) events.push(view.pending);
    }
    assert.equal(view.history.length, samples.length);
    assert.equal(view.cursor, samples.length);
    assert.equal(session.advance(samples), view, 'un trayecto terminado no avanza más');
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
  assert.deepEqual(Object.keys(view.history[0]), ['time', 'speed', 'accuracy', 'step', 'car']);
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
  const corrected = session.resolve(view.pendingId, false);
  assert.equal(corrected.distance, null);
  assert.equal(corrected.pending, null);
  assert.match(corrected.transitions.at(-1), /aparcamiento descartado/);
  for (const sample of route.slice(35)) assert.equal(session.receive(sample).pending, null);
});

test('confirmar conserva el punto y descartar la liberación lo recupera', () => {
  const session = createSession();
  const parkedView = route.slice(0, 35).map(s => session.receive(s)).at(-1);
  const confirmed = session.resolve(parkedView.pendingId, true);
  assert.equal(confirmed.pending, null);
  assert.equal(confirmed.distance, 36);
  assert.match(confirmed.transitions.at(-1), /aparcamiento confirmado/);
  const end = route.slice(35).map(s => session.receive(s)).at(-1);
  assert.equal(end.pending, 'liberación');
  assert.equal(end.distance, null);
  const restored = session.resolve(end.pendingId, false);
  assert.equal(restored.pending, null);
  assert.equal(restored.distance, 100);
  assert.match(restored.transitions.at(-1), /liberación descartada/);
  assert.equal(session.receive({ ...route.at(-1), timestamp: 88000 }).distance, 100);
});

test('confirmar la liberación deja la sesión sin coche', () => {
  const session = createSession();
  const end = route.map(s => session.receive(s)).at(-1);
  const confirmed = session.resolve(end.pendingId, true);
  assert.equal(confirmed.pending, null);
  assert.equal(confirmed.distance, null);
  assert.match(confirmed.transitions.at(-1), /liberación confirmada/);
});

test('ignora pulsaciones sobre un indicio ya sustituido o resuelto', () => {
  const session = createSession();
  const parkedView = route.slice(0, 35).map(s => session.receive(s)).at(-1);
  assert.equal(parkedView.pending, 'aparcamiento');
  const stale = parkedView.pendingId;
  assert.equal(typeof stale, 'number');
  const end = route.slice(35).map(s => session.receive(s)).at(-1);
  assert.equal(end.pending, 'liberación');
  assert.notEqual(end.pendingId, stale);
  const ignored = session.resolve(stale, true);
  assert.deepEqual(ignored, end, 'la pulsación obsoleta no cambia nada');
  assert.equal(ignored.transitions.length, end.transitions.length);
  const released = session.resolve(end.pendingId, false);
  assert.equal(released.pending, null);
  assert.equal(released.pendingId, null);
  assert.equal(released.distance, 100);
  assert.match(released.transitions.at(-1), /liberación descartada/);
  assert.deepEqual(session.resolve(end.pendingId, true), released, 'repetir la pulsación no hace nada');
  assert.deepEqual(session.resolve(null, true), released);
  const other = createSession();
  const otherView = route.slice(0, 35).map(s => other.receive(s)).at(-1);
  assert.ok(![stale, end.pendingId].includes(otherView.pendingId), 'otra sesión no reutiliza identificadores');
});

const clockTime = (h, m, s) => new Date(2026, 11, 23, h, m, s).getTime();

test('las decisiones y la caducidad usan la hora real del reloj de la sesión', () => {
  let now = clockTime(9, 15, 42);
  const session = createSession(() => now);
  const parkedView = route.slice(0, 35).map(s => session.receive(s)).at(-1);
  const lastReading = parkedView.history.at(-1).time;
  assert.notEqual(lastReading, '09:15:42');
  const confirmed = session.resolve(parkedView.pendingId, true);
  assert.equal(confirmed.transitions.at(-1), '09:15:42 · aparcamiento confirmado');
  now = clockTime(9, 16, 3);
  const expired = session.expire();
  assert.equal(expired.transitions.at(-1), '09:16:03 · Sin determinar');
  assert.equal(expired.history.at(-1).time, lastReading, 'las lecturas conservan su propia hora');
});

test('en la simulación las decisiones siguen el reloj ficticio del trayecto', () => {
  const session = createSession();
  let view = session.snapshot();
  while (!view.pending && view.cursor < route.length) view = session.advance(route);
  assert.ok(view.pending, 'el trayecto debe producir un indicio');
  const decided = session.resolve(view.pendingId, false);
  assert.equal(decided.transitions.at(-1), `${view.history.at(-1).time} · aparcamiento descartado`);
});

const metre = 180 / (Math.PI * 6371000);

test('cada lectura guarda los metros desde la anterior, también con mala precisión', () => {
  const session = createSession();
  const read = (second, metres, change) => session.receive({
    timestamp: second * 1000, latitude: metres * metre, longitude: 0, speed: 1, accuracy: 5, ...change,
  }).history.at(-1).step;
  assert.equal(read(1, 0), '—', 'la primera lectura no tiene anterior');
  assert.equal(read(2, 1.4), '1.4 m');
  assert.equal(read(3, 51.4, { accuracy: 40 }), '50.0 m', 'un salto del GPS queda registrado');
  assert.equal(read(4, 51.4), '0.0 m');
  assert.equal(read(5, 0, { latitude: NaN }), '—', 'sin posición válida no hay distancia');
  session.expire();
  assert.equal(read(60, 61.4), '10.0 m', 'tras un corte se mide desde la última posición válida');
});

test('cada lectura guarda los metros hasta la parada y, al detectar el aparcamiento, hasta el coche', () => {
  const session = createSession();
  const parkedView = route.slice(0, 35).map(s => session.receive(s)).at(-1);
  const cars = parkedView.history.map(({ car }) => car);
  assert.equal(cars[4], '—', 'conduciendo no hay parada');
  const firstStop = cars.indexOf('0 m (parada)');
  assert.ok(firstStop > 0, 'la parada candidata se mide desde que se detecta');
  assert.ok(cars.slice(0, firstStop).every(car => car === '—'));
  assert.ok(cars.slice(firstStop, -1).every(car => /^\d+ m \(parada\)$|^—$/.test(car)), cars.join());
  assert.match(cars.at(-2), /^3\d m \(parada\)$/);
  assert.equal(cars.at(-1), '36 m');
  const unreliable = session.receive({ ...route[34], timestamp: route[34].timestamp + 1000, accuracy: 40 });
  assert.equal(unreliable.history.at(-1).car, '—', 'una lectura imprecisa no mide la distancia al coche');
  assert.equal(unreliable.history[34].car, '36 m', 'las lecturas anteriores no cambian');
});
