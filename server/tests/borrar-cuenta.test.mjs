// S2 (cuenta-y-cabeceras): borrar la cuenta propia y todos sus datos.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setTimeout as sleep } from "node:timers/promises";
import { api, bcrypt, Calles, Cars, connected, Eventos, loginAs, User, VALID_PASSWORD } from "./helpers.mjs";

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

const DELETED = { message: "Cuenta borrada" };
const EXPIRED = { errorMessage: "Token no valido o no hay token" };
const LAST_ADMIN = { errorMessage: "Eres el único administrador: nombra a otro antes de borrar tu cuenta" };

const remove = (auth, body = { password: VALID_PASSWORD }) => api().delete("/api/auth/me").set("Authorization", auth).send(body);
const call = (method, path, auth, body) => api()[method](path).set("Authorization", auth).send(body);
const createCalle = (name = "Feria") => Calles.create({ name, numAparcamientos: 10, ocupadosExternos: 1, positionMarker: [37.4, -5.98] });
const ownCar = (user, matricula = "1234ABC") => Cars.create({ modelo: "Ibiza", matricula, owner: user._id });
const spot = (calle, car) => `/api/calle/${calle._id}/coches/${car._id}`;
const expectRes = (res, status, body) => {
  expect(res.status).toBe(status);
  expect(res.body).toEqual(body);
};
/** Everything stored about a user: account, cars, events and parked cars. */
const stored = async (user, carIds = []) => ({
  users: await User.countDocuments({ _id: user._id }),
  cars: await Cars.countDocuments({ owner: user._id }),
  events: await Eventos.countDocuments({ usuario: user._id }),
  parked: await Calles.countDocuments({ coches: { $in: carIds } }),
});
const NOTHING = { users: 0, cars: 0, events: 0, parked: 0 };

describe("DELETE /api/auth/me", () => {
  it("deletes the account, its cars and events, frees the spaces and keeps everyone else's data", async () => {
    const { user, auth } = await loginAs({ username: "ana" });
    const { user: neighbour, auth: other } = await loginAs({ username: "luis" });
    const [a, b] = [await createCalle(), await createCalle("Relator")];
    const cars = [await ownCar(user), await ownCar(user, "5678DEF")];
    const theirs = await ownCar(neighbour);
    await call("post", spot(a, cars[0]), auth).expect(200);
    await call("post", spot(b, cars[1]), auth).expect(200);
    await call("post", spot(a, theirs), other).expect(200);
    for (const token of [auth, other]) {
      await call("post", `/api/calle/${a._id}/eventos`, token, { tipo: "habia_sitio" }).expect(201);
      await call("post", `/api/calle/favoritos/${a._id}`, token).expect(200);
    }
    const theirData = async () => [
      (await call("get", "/api/car", other)).body,
      (await call("get", "/api/auth/verify", other)).body,
      await Eventos.find({ usuario: neighbour._id }).lean(),
      await User.findById(neighbour._id).lean(),
    ];
    const before = JSON.stringify(await theirData());

    expectRes(await remove(auth), 200, DELETED);

    expect(await stored(user, cars.map((c) => c._id))).toEqual(NOTHING);
    expect(JSON.stringify(await theirData())).toBe(before);
    const calles = (await call("get", "/api/calle", other)).body;
    expect(calles.map((c) => [c.name, c.numOcupados, c.coches.length])).toEqual([["Feria", 2, 1], ["Relator", 1, 0]]);

    // the session is over and the name is free again
    expectRes(await call("get", "/api/auth/verify", auth), 401, EXPIRED);
    expectRes(await remove(auth), 401, EXPIRED);
    const signup = { username: "ana", email: "ana@test.com", password: VALID_PASSWORD };
    expect((await api().post("/api/auth/signup").send(signup)).status).toBe(201);
    expectRes(await call("get", "/api/car", auth), 401, EXPIRED);
  });

  it.each([
    ["no body", undefined, 400, "Debe llenar todos los campos"],
    ["an empty password", { password: "" }, 400, "Debe llenar todos los campos"],
    ["a password that is not text", { password: { $ne: null } }, 400, "Formato de datos no válido"],
    ["a wrong password", { password: "Wrong1234" }, 403, "La contraseña actual no es correcta"],
  ])("rejects %s and keeps everything", async (_case, body, status, errorMessage) => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await ownCar(user);
    await call("post", spot(calle, car), auth).expect(200);

    expectRes(await call("delete", "/api/auth/me", auth, body), status, { errorMessage });

    expect(await stored(user, [car._id])).toEqual({ users: 1, cars: 1, events: 1, parked: 1 });
    expect((await call("get", "/api/auth/verify", auth)).status).toBe(200);
  });

  it("requires a session", async () => {
    expectRes(await api().delete("/api/auth/me").send({ password: VALID_PASSWORD }), 401, EXPIRED);
  });

  it.each([
    ["cars", Cars, "deleteMany"],
    ["parked cars", Calles, "updateMany"],
    ["events", Eventos, "deleteMany"],
  ])("deletes nothing if deleting the %s fails", async (_case, model, method) => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await ownCar(user);
    await call("post", spot(calle, car), auth).expect(200);
    const failure = vi.spyOn(model, method).mockRejectedValue(new Error("write failed"));

    expect((await remove(auth)).status).toBe(500);

    expect(failure).toHaveBeenCalled();
    failure.mockRestore();
    expect(await stored(user, [car._id])).toEqual({ users: 1, cars: 1, events: 1, parked: 1 });
    expectRes(await remove(auth), 200, DELETED);
  });
});

describe("the last administrator", () => {
  it("cannot be deleted until there is another one", async () => {
    const { user, auth } = await loginAs({ username: "jefa", role: "admin" });
    const { user: neighbour } = await loginAs({ username: "luis" });
    // correct passwords do not count: more than 10 are possible
    for (let i = 0; i < 11; i++) expectRes(await remove(auth), 409, LAST_ADMIN);
    expect((await stored(user)).users).toBe(1);
    expect((await call("get", "/api/auth/verify", auth)).status).toBe(200);

    await User.updateOne({ _id: neighbour._id }, { role: "admin" });
    expectRes(await remove(auth), 200, DELETED);
    expect(await User.countDocuments({ role: "admin" })).toBe(1);
  });

  it.each([2, 3])("%i administrators deleting themselves at the same time leave one", async (count) => {
    for (let round = 0; round < 15; round++) {
      const admins = [];
      for (let i = 0; i < count; i++) admins.push(await loginAs({ username: `jefa${round}x${i}`, role: "admin" }));

      const responses = await Promise.all(admins.map(({ auth }) => remove(auth)));

      expect(responses.map((r) => r.status).sort()).toEqual([...Array(count - 1).fill(200), 409]);
      expect(responses.find((r) => r.status === 409).body).toEqual(LAST_ADMIN);
      expect(await User.countDocuments({ role: "admin" })).toBe(1);
      await User.deleteMany({});
    }
  });
});

describe("simultaneous operations of the same user", () => {
  const ROUNDS = 40;

  it("leave no cars, events or parked cars behind", { timeout: 60_000 }, async () => {
    const outcomes = new Set();
    for (let round = 0; round < ROUNDS; round++) {
      const { user, auth } = await loginAs({ username: `ana${round}` });
      const [a, b] = [await createCalle(`A${round}`), await createCalle(`B${round}`)];
      const [parked, free] = [await ownCar(user), await ownCar(user, "5678DEF")];
      await call("post", spot(a, parked), auth).expect(200);
      const operations = [
        ["park", 200, () => call("post", spot(b, free), auth)],
        ["unpark", 200, () => call("delete", spot(a, parked), auth)],
        ["create", 201, () => call("post", "/api/car", auth, { modelo: "Leon", matricula: "9999ZZZ" })],
        ["favourite", 200, () => call("post", `/api/calle/favoritos/${b._id}`, auth)],
        ["unfavourite", 200, () => call("delete", `/api/calle/favoritos/${b._id}`, auth)],
        ["favourites", 200, () => call("get", "/api/calle/favoritos", auth)],
        ["report", 201, () => call("post", `/api/calle/${a._id}/eventos`, auth, { tipo: "habia_sitio" })],
        ["report", 201, () => call("post", `/api/calle/${b._id}/eventos`, auth, { tipo: "no_habia_sitio" })],
      ];

      const [deletion, ...results] = await Promise.all([
        sleep(round % 8).then(() => remove(auth)),
        ...operations.map(([, , run], i) => sleep((round * 3 + i * 5) % 16).then(run)),
      ]);

      expectRes(deletion, 200, DELETED);
      results.forEach((res, i) => {
        const [name, ok] = operations[i];
        // done before the deletion, or the account or its car is already gone: never a 500
        expect([name, res.status, [ok, 401, 404].includes(res.status)]).toEqual([name, res.status, true]);
        outcomes.add(res.status === ok ? "before" : "after");
      });
      expect({ round, ...(await stored(user, [parked._id, free._id])) }).toEqual({ round, ...NOTHING });
      // no street keeps a car that does not exist
      expect((await Calles.find({ _id: { $in: [a._id, b._id] } }).lean()).flatMap((c) => c.coches)).toEqual([]);
    }
    expect([...outcomes].sort()).toEqual(["after", "before"]);
  });

  /** Runs the deletion just after the request has passed the session check and its own reads. */
  it.each([
    ["park", (a, b, parked, free) => ["post", spot(b, free)]],
    ["unpark", (a, b, parked) => ["delete", spot(a, parked)]],
    ["create a car", () => ["post", "/api/car", { modelo: "Leon", matricula: "9999ZZZ" }]],
    ["add a favourite", (a) => ["post", `/api/calle/favoritos/${a._id}`]],
    ["report", (a) => ["post", `/api/calle/${a._id}/eventos`, { tipo: "habia_sitio" }]],
  ])("a request to %s that was already in progress sees the account gone", async (_case, build) => {
    const { user, auth } = await loginAs();
    const [a, b] = [await createCalle(), await createCalle("Relator")];
    const [parked, free] = [await ownCar(user), await ownCar(user, "5678DEF")];
    await call("post", spot(a, parked), auth).expect(200);
    const [method, path, body] = build(a, b, parked, free);

    const connection = User.db;
    const transaction = connection.transaction.bind(connection);
    let deletion;
    vi.spyOn(connection, "transaction").mockImplementationOnce(async (fn) => {
      deletion = await remove(auth);
      return transaction(fn);
    });
    const res = await call(method, path, auth, body);

    expectRes(deletion, 200, DELETED);
    expectRes(res, 401, EXPIRED);
    expect(await stored(user, [parked._id, free._id])).toEqual(NOTHING);
  });

  it("two deletions at the same time: one 200, the other 401", async () => {
    const { user, auth } = await loginAs();
    const responses = await Promise.all([remove(auth), remove(auth)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(await stored(user)).toEqual(NOTHING);
  });

  it("a password change in progress stops a deletion checked with the old password", async () => {
    const { user, auth } = await loginAs();
    const compare = bcrypt.compare;
    vi.spyOn(bcrypt, "compare").mockImplementationOnce(async (...args) => {
      const ok = await compare(...args);
      const res = await call("patch", "/api/auth/password", auth, { passwordActual: VALID_PASSWORD, passwordNueva: "Password2" });
      expect(res.status).toBe(200);
      return ok;
    });
    expectRes(await remove(auth), 401, EXPIRED);
    expect((await stored(user)).users).toBe(1);
  });
});
