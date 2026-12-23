// S3 (seguridad-abusos): aparcar y desaparcar comparten un límite por usuario, y una
// sola cuenta no puede hacer desaparecer los huecos avisados por otros vecinos.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { api, Calles, Cars, connected, Eventos, loginAs, mongoose } from "./helpers.mjs";

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

const WINDOW = 10 * 60_000;
const BLOCKED = { errorMessage: "Has aparcado y desaparcado demasiadas veces seguidas. Inténtalo de nuevo en unos minutos." };
const PARKED = { message: "Coche añadido a la calle" };
const UNPARKED = { message: "Coche quitado de la calle" };

const createCalle = (name = "Feria") => Calles.create({ name, numAparcamientos: 10, positionMarker: [37.4, -5.98] });
const ownCar = (user, matricula = "1234ABC") => Cars.create({ modelo: "Ibiza", matricula, owner: user._id });
const path = (calle, car) => `/api/calle/${calle._id}/coches/${car._id ?? car}`;
const park = (auth, calle, car) => api().post(path(calle, car)).set("Authorization", auth);
const unpark = (auth, calle, car) => api().delete(path(calle, car)).set("Authorization", auth);
const publico = async () => (await api().get("/api/calle/publico").expect(200)).body;
const state = async (auth) => JSON.stringify([
  (await api().get("/api/calle").set("Authorization", auth).expect(200)).body,
  (await api().get("/api/car").set("Authorization", auth).expect(200)).body,
  await Eventos.countDocuments(),
]);
const expectOk = (res, body) => {
  expect(res.status).toBe(200);
  expect(res.body).toEqual(body);
};
const expectBlocked = (res) => {
  expect(res.status).toBe(429);
  expect(res.body).toEqual(BLOCKED);
};
/** Spends n movements (even number) parking and unparking. */
const spend = async (n, auth, calle, car) => {
  for (let i = 0; i < n / 2; i++) {
    expectOk(await park(auth, calle, car), PARKED);
    expectOk(await unpark(auth, calle, car), UNPARKED);
  }
};

describe("park and unpark share 20 movements per user in 10 minutes", () => {
  it("counts only changes, blocks both without changing anything and frees up after 10 minutes", async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);
    const { user, auth } = await loginAs({ username: "ana" });
    const { user: neighbour, auth: other } = await loginAs({ username: "luis" });
    const [calle, b] = [await createCalle(), await createCalle("Relator")];
    const [car, parked] = [await ownCar(user), await ownCar(user, "5678DEF")];
    const theirs = await ownCar(neighbour);

    expectOk(await park(auth, calle, parked), PARKED);
    // nothing changes: repeated park, unpark of a car that is not there, rejected requests
    for (let i = 0; i < 3; i++) {
      expectOk(await park(auth, calle, parked), PARKED);
      expectOk(await unpark(auth, b, parked), UNPARKED);
      expect((await park(auth, calle, theirs)).status).toBe(404);
      expect((await unpark(auth, calle, theirs)).status).toBe(404);
      expect((await park(auth, { _id: car._id }, car)).status).toBe(404);
      expect((await unpark(auth, { _id: car._id }, car)).status).toBe(404);
      expect((await park(auth, calle, "not-an-id")).status).toBe(404);
      expect((await park(auth, { _id: "not-an-id" }, car)).status).toBe(404);
    }
    await spend(18, auth, calle, car);
    // the 20th: moving a car is one movement
    expectOk(await park(auth, b, parked), PARKED);

    const before = await state(auth);
    expectBlocked(await park(auth, calle, car));
    expectBlocked(await park(auth, calle, parked));
    expectBlocked(await unpark(auth, b, parked));
    expect(await state(auth)).toBe(before);
    expectOk(await park(other, calle, theirs), PARKED);

    // blocked attempts do not extend the wait
    clock.mockReturnValue(start + WINDOW - 1);
    expectBlocked(await unpark(auth, b, parked));
    clock.mockReturnValue(start + WINDOW);
    expectOk(await unpark(auth, b, parked), UNPARKED);
  });

  it("simultaneous movements never pass the limit", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    await spend(16, auth, calle, await ownCar(user));
    const cars = await Promise.all(Array.from({ length: 8 }, (_, i) => ownCar(user, `${2000 + i}ABC`)));

    const responses = await Promise.all(cars.map((car) => park(auth, calle, car)));

    expect(responses.filter((r) => r.status === 200)).toHaveLength(4);
    responses.filter((r) => r.status !== 200).forEach(expectBlocked);
    expect(await Eventos.countDocuments({ tipo: "aparcado" })).toBe(12);
    expect((await Calles.findById(calle._id)).coches).toHaveLength(4);
  });

  it("a movement that fails does not count", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await ownCar(user);
    await spend(18, auth, calle, car);

    const failure = vi.spyOn(Eventos, "create").mockRejectedValue(new Error("write failed"));
    for (let i = 0; i < 3; i++) expect((await park(auth, calle, car)).status).toBe(500);
    failure.mockRestore();

    await spend(2, auth, calle, car);
    expectBlocked(await park(auth, calle, car));
  });

  it("an admin can always free a space, their own or another user's, but parking is limited", async () => {
    const { user: admin, auth } = await loginAs({ username: "jefa", role: "admin" });
    const { user, auth: neighbour } = await loginAs({ username: "luis" });
    const calle = await createCalle();
    const [car, theirs] = [await ownCar(admin), await ownCar(user)];
    expectOk(await park(neighbour, calle, theirs), PARKED);

    for (let i = 0; i < 20; i++) {
      expectOk(await park(auth, calle, car), PARKED);
      expectOk(await unpark(auth, calle, car), UNPARKED);
    }
    expectBlocked(await park(auth, calle, car));
    expectOk(await unpark(auth, calle, theirs), UNPARKED);

    expect((await Calles.findById(calle._id)).coches).toEqual([]);
  });
});

describe("one user consumes at most one announced space per calle (GET /api/calle/publico)", () => {
  const { ObjectId } = mongoose.Types;
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000 - 1000);
  const levelOf = async (calle) => (await publico()).find((c) => c._id === String(calle._id)).disponibilidad;

  it("parking several cars, or the same one repeatedly, does not hide other neighbours' spaces", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    await Eventos.create([
      { calle, tipo: "hueco_libre", usuario: new ObjectId(), fecha: ago(9) },
      { calle, tipo: "hueco_libre", usuario: new ObjectId(), fecha: ago(5) },
    ]);

    for (const matricula of ["1111AAA", "2222BBB", "3333CCC"]) expectOk(await park(auth, calle, await ownCar(user, matricula)), PARKED);

    expect(await levelOf(calle)).toEqual({ nivel: "1", tipo: "hueco_avisado", minutos: 5 });
    // another neighbour does take the remaining space
    const { user: other, auth: otherAuth } = await loginAs({ username: "luis" });
    expectOk(await park(otherAuth, calle, await ownCar(other)), PARKED);
    expect((await levelOf(calle)).nivel).not.toBe("1");
  });

  it("leaving and returning twice only consumes the user's own notices", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await ownCar(user);
    expectOk(await park(auth, calle, car), PARKED);
    await Eventos.updateMany({}, { fecha: ago(12) });
    await Eventos.create({ calle, tipo: "hueco_libre", usuario: new ObjectId(), fecha: ago(9) });

    for (let i = 0; i < 2; i++) {
      expectOk(await unpark(auth, calle, car), UNPARKED);
      expectOk(await park(auth, calle, car), PARKED);
      expect(await levelOf(calle)).toEqual({ nivel: "1", tipo: "hueco_avisado", minutos: 9 });
    }
  });
});
