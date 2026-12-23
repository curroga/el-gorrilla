import { beforeAll, describe, expect, it } from "vitest";
import { api, Calles, Cars, connected, loginAs, mongoose, User } from "./helpers.mjs";

beforeAll(connected);

const carBody = { modelo: "Ibiza", matricula: "1234ABC", color: "rojo" };

describe("authentication on /api/car", () => {
  it("rejects requests without a token", async () => {
    const res = await api().get("/api/car");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
  });
});

describe("POST /api/car", () => {
  it("rejects a deleted account with a valid token without creating a car", async () => {
    const { user, auth } = await loginAs();
    await User.deleteOne({ _id: user._id });

    const res = await api().post("/api/car").set("Authorization", auth).send(carBody);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
    // Once restored, the fixture account can check its car list through the API.
    await User.create(user.toObject());
    const cars = await api().get("/api/car").set("Authorization", auth);
    expect(cars.status).toBe(200);
    expect(cars.body).toEqual([]);
  });

  it("creates a car owned by the logged-in user", async () => {
    const { user, auth } = await loginAs();
    const res = await api().post("/api/car").set("Authorization", auth).send(carBody);

    expect(res.status).toBe(201);
    expect(res.body).toBe("Coche creado en la BD");
    const stored = await Cars.findOne();
    expect(stored).toMatchObject(carBody);
    expect(stored.owner.toString()).toBe(user._id.toString());
  });
});

describe("GET /api/car", () => {
  it("lists only the logged-in user's cars", async () => {
    const { user, auth } = await loginAs({ username: "ana" });
    const { user: other } = await loginAs({ username: "luis" });
    await Cars.create({ ...carBody, owner: user._id });
    await Cars.create({ ...carBody, matricula: "9999ZZZ", owner: other._id });

    const res = await api().get("/api/car").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.map((c) => c.matricula)).toEqual(["1234ABC"]);
  });
});

describe("GET /api/car/:carId", () => {
  it("returns the car details", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });
    const res = await api().get(`/api/car/${car._id}`).set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ _id: car._id.toString(), ...carBody });
  });

  it("answers 404 for an unknown id", async () => {
    const { auth } = await loginAs();
    const id = new mongoose.Types.ObjectId();
    const res = await api().get(`/api/car/${id}`).set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
  });

  it("answers 404 for a malformed id", async () => {
    const { auth } = await loginAs();
    const res = await api().get("/api/car/not-an-id").set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Recurso no encontrado" });
  });
});

describe("unknown car on PATCH and DELETE", () => {
  it.each([
    ["valid data", carBody],
    ["invalid data", { ...carBody, matricula: "" }],
  ])("PATCH answers 404 and creates nothing for an unknown id with %s", async (_case, body) => {
    const { auth } = await loginAs();
    const id = new mongoose.Types.ObjectId();
    const res = await api().patch(`/api/car/${id}`).set("Authorization", auth).send(body);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    const cars = await api().get("/api/car").set("Authorization", auth).expect(200);
    expect(cars.body).toEqual([]);
  });

  it("PATCH answers 404 and creates nothing for a malformed id", async () => {
    const { auth } = await loginAs();
    const res = await api().patch("/api/car/not-an-id").set("Authorization", auth).send({ matricula: "" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Recurso no encontrado" });
    const cars = await api().get("/api/car").set("Authorization", auth).expect(200);
    expect(cars.body).toEqual([]);
  });

  it("DELETE answers 404 and keeps the user's cars", async () => {
    const { user, auth } = await loginAs();
    await Cars.create({ ...carBody, owner: user._id });
    const id = new mongoose.Types.ObjectId();
    const res = await api().delete(`/api/car/${id}`).set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await Cars.countDocuments()).toBe(1);
  });
});

describe("PATCH /api/car/:carId", () => {
  it("updates only the allowed fields and keeps the owner", async () => {
    const { user, auth } = await loginAs();
    const { user: other } = await loginAs({ username: "luis" });
    const car = await Cars.create({ ...carBody, owner: user._id });
    const path = `/api/car/${car._id}`;
    const updated = { modelo: "Polo", matricula: "9999ZZZ", color: "azul" };
    const res = await api().patch(path).set("Authorization", auth).send({ ...updated, owner: other._id });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    const read = await api().get(path).set("Authorization", auth).expect(200);
    expect(read.body).toMatchObject({ ...updated, owner: user._id.toString() });
  });
});

describe("DELETE /api/car/:carId", () => {
  it("deletes the car", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });
    const res = await api().delete(`/api/car/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche borrado");
    expect(await Cars.countDocuments()).toBe(0);
  });

  // A deleted car used to stay in calle.coches, so its space never became free.
  it("frees the space of a parked car", async () => {
    const { user, auth } = await loginAs();
    const calle = await Calles.create({ name: "Gran Vía", numAparcamientos: 10 });
    const car = await Cars.create({ ...carBody, owner: user._id });
    await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth).expect(200);

    const res = await api().delete(`/api/car/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect((await Calles.findById(calle._id)).coches).toHaveLength(0);
    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ numOcupados: 0, numLibres: 10, coches: [] });
  });

  it("leaves the other cars parked on the street", async () => {
    const { user, auth } = await loginAs();
    const calle = await Calles.create({ name: "Gran Vía", numAparcamientos: 10 });
    const deleted = await Cars.create({ ...carBody, owner: user._id });
    const kept = await Cars.create({ ...carBody, matricula: "9999ZZZ", owner: user._id });
    for (const car of [deleted, kept]) {
      await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth).expect(200);
    }

    await api().delete(`/api/car/${deleted._id}`).set("Authorization", auth).expect(200);

    const coches = (await Calles.findById(calle._id)).coches.map(String);
    expect(coches).toEqual([kept._id.toString()]);
  });

  it("unparks the car from every street, including duplicates", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });
    const other = new mongoose.Types.ObjectId();
    const a = await Calles.create({ name: "A", numAparcamientos: 10, coches: [car._id, other, car._id] });
    const b = await Calles.create({ name: "B", numAparcamientos: 10, coches: [car._id] });

    await api().delete(`/api/car/${car._id}`).set("Authorization", auth).expect(200);

    expect((await Calles.findById(a._id)).coches.map(String)).toEqual([other.toString()]);
    expect((await Calles.findById(b._id)).coches).toHaveLength(0);
  });

  it("leaves streets unchanged for an unknown car id", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });
    const unknown = new mongoose.Types.ObjectId();
    const calle = await Calles.create({ name: "A", numAparcamientos: 10, coches: [car._id, unknown] });

    const res = await api().delete(`/api/car/${unknown}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect((await Calles.findById(calle._id)).coches.map(String)).toEqual([car._id.toString(), unknown.toString()]);
  });
});

// Only the owner may read, edit or delete a car by id. Operating on a car
// owned by someone else answers 404 and changes nothing (issue #3).
describe("ownership on /api/car/:carId", () => {
  it("does not let another user read a car they do not own", async () => {
    const { user: owner } = await loginAs({ username: "ana" });
    const { auth: intruder } = await loginAs({ username: "luis" });
    const car = await Cars.create({ ...carBody, owner: owner._id });

    const read = await api().get(`/api/car/${car._id}`).set("Authorization", intruder);
    expect(read.status).toBe(404);
    expect(read.body).toEqual({ errorMessage: "Coche no encontrado" });
  });

  it.each([
    ["valid data", { color: "negro" }],
    ["invalid data", { modelo: "Polo", color: { a: 1 } }],
  ])("does not let another user edit a car they do not own with %s", async (_case, body) => {
    const { user: owner, auth: ownerAuth } = await loginAs({ username: "ana" });
    const { auth: intruder } = await loginAs({ username: "luis" });
    const car = await Cars.create({ ...carBody, owner: owner._id });
    const path = `/api/car/${car._id}`;
    const before = await api().get(path).set("Authorization", ownerAuth).expect(200);

    const edit = await api().patch(path).set("Authorization", intruder).send(body);
    expect(edit.status).toBe(404);
    expect(edit.body).toEqual({ errorMessage: "Coche no encontrado" });
    const after = await api().get(path).set("Authorization", ownerAuth).expect(200);
    expect(after.body).toEqual(before.body);
  });

  it("does not let another user delete a car they do not own", async () => {
    const { user: owner } = await loginAs({ username: "ana" });
    const { auth: intruder } = await loginAs({ username: "luis" });
    const car = await Cars.create({ ...carBody, owner: owner._id });

    const del = await api().delete(`/api/car/${car._id}`).set("Authorization", intruder);
    expect(del.status).toBe(404);
    expect(await Cars.countDocuments()).toBe(1);
  });

  it("does not unpark a car when another user tries to delete it", async () => {
    const { user: owner, auth: ownerAuth } = await loginAs({ username: "ana" });
    const { auth: intruder } = await loginAs({ username: "luis" });
    const calle = await Calles.create({ name: "Gran Vía", numAparcamientos: 10 });
    const car = await Cars.create({ ...carBody, owner: owner._id });
    await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", ownerAuth).expect(200);

    const del = await api().delete(`/api/car/${car._id}`).set("Authorization", intruder);

    expect(del.status).toBe(404);
    expect((await Calles.findById(calle._id)).coches.map(String)).toEqual([car._id.toString()]);
  });
});

// S7: invalid car data answers 400 (not 500) and stores nothing.
describe("car validation (S7)", () => {
  it.each([
    ["a missing modelo", { modelo: undefined }, "El modelo es obligatorio"],
    ["an empty modelo", { modelo: "" }, "El modelo es obligatorio"],
    ["a missing matricula", { matricula: undefined }, "La matrícula es obligatoria"],
    ["an empty matricula", { matricula: "" }, "La matrícula es obligatoria"],
  ])("POST rejects %s with 400 and stores nothing", async (_case, override, errorMessage) => {
    const { auth } = await loginAs();
    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, ...override });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage });
    expect(await Cars.countDocuments()).toBe(0);
  });

  it.each([
    ["an empty matricula", { matricula: "" }, "La matrícula es obligatoria"],
    ["a null modelo", { modelo: null }, "El modelo es obligatorio"],
  ])("PATCH rejects %s with 400 and leaves the car unchanged", async (_case, body, errorMessage) => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });
    const before = await Cars.collection.findOne({ _id: car._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage });
    expect(await Cars.collection.findOne({ _id: car._id })).toEqual(before);
  });

  it("PATCH leaves the omitted fields unchanged", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ color: "azul" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    expect(await Cars.findById(car._id)).toMatchObject({ modelo: "Ibiza", matricula: "1234ABC", color: "azul" });
  });
});

describe("invalid car data (S7)", () => {
  it("POST with an object as color answers a generic 400 and stores nothing", async () => {
    const { auth } = await loginAs();

    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, color: { a: 1 } });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(await Cars.countDocuments()).toBe(0);
  });

  // On edit a wrongly typed field is a bare CastError: same generic 400 as on create.
  it("PATCH with an object as color answers a generic 400 and changes nothing", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, owner: user._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ color: { a: 1 } });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect((await Cars.findById(car._id)).color).toBe("rojo");
  });
});

// S3 #21: a car stored without owner (created outside the API) answers 404, not 500.
describe("car without owner (S3)", () => {
  it.each([
    ["GET", (path, auth) => api().get(path).set("Authorization", auth)],
    ["PATCH", (path, auth) => api().patch(path).set("Authorization", auth).send({ color: "azul" })],
  ])("%s answers 404 and leaves the car unchanged", async (_method, call) => {
    const { auth } = await loginAs();
    const { insertedId } = await Cars.collection.insertOne({ modelo: "Ibiza", matricula: "1234ABC", color: "rojo" });
    const before = await Cars.collection.findOne({ _id: insertedId });

    const res = await call(`/api/car/${insertedId}`, auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await Cars.collection.findOne({ _id: insertedId })).toEqual(before);
  });
});

// S4/S5 #23: the plate is stored uppercase without spaces or hyphens, has 4-10
// letters and digits with at least one digit, and is unique per owner.
const MATRICULA_MSG = "La matrícula debe tener de 4 a 10 letras y números, con al menos un número.";
const DUPLICADA_MSG = "Ya tienes un coche con esa matrícula.";
const legacyPlates = ["1234 ABC", "1234-ABC", "1234abc"];
const listCars = async (auth) => (await api().get("/api/car").set("Authorization", auth).expect(200)).body;
const listPlates = async (auth) => (await listCars(auth)).map((c) => c.matricula).sort();

describe("plate format on POST /api/car (S4)", () => {
  it.each([
    ["1234 bcd", "1234BCD"],
    ["1234-bcd", "1234BCD"],
    [" m-1234-ab ", "M1234AB"],
    ["1abc", "1ABC"],
    ["1234567890", "1234567890"],
  ])("normalizes %j to %j", async (matricula, stored) => {
    const { auth } = await loginAs();
    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, matricula });

    expect(res.status).toBe(201);
    expect(res.body).toBe("Coche creado en la BD");
    expect(await listPlates(auth)).toEqual([stored]);
  });

  it.each([
    ["a single letter", "x"],
    ["no digit", "ABCDEF"],
    ["3 characters", "1AB"],
    ["11 characters", "12345678901"],
    ["other symbols", "1234.ABC"],
    ["a number too short", 12],
  ])("rejects %s with 400 and stores nothing", async (_case, matricula) => {
    const { auth } = await loginAs();
    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, matricula });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: MATRICULA_MSG });
    expect(await Cars.countDocuments()).toBe(0);
  });
});

describe("plate uniqueness on POST /api/car (S5)", () => {
  it.each([
    ["the same plate", "1234ABC"],
    ["the same plate after normalizing", "1234 abc"],
  ])("rejects %s for the same owner with 409 and stores nothing new", async (_case, matricula) => {
    const { auth } = await loginAs();
    await api().post("/api/car").set("Authorization", auth).send(carBody).expect(201);

    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, modelo: "Polo", matricula });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await Cars.countDocuments()).toBe(1);
    expect((await Cars.findOne()).modelo).toBe("Ibiza");
  });

  it("rejects a plate already stored for the same owner before this rule", async () => {
    const { user, auth } = await loginAs();
    await Cars.create({ ...carBody, owner: user._id });

    const res = await api().post("/api/car").set("Authorization", auth).send(carBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await Cars.countDocuments()).toBe(1);
  });

  it("lets another owner register the same plate", async () => {
    const { auth: ana } = await loginAs({ username: "ana" });
    const { auth: luis } = await loginAs({ username: "luis" });
    await api().post("/api/car").set("Authorization", ana).send(carBody).expect(201);

    const res = await api().post("/api/car").set("Authorization", luis).send({ ...carBody, matricula: "1234 abc" });

    expect(res.status).toBe(201);
    expect(res.body).toBe("Coche creado en la BD");
    expect(await listPlates(ana)).toEqual(["1234ABC"]);
    expect(await listPlates(luis)).toEqual(["1234ABC"]);
  });

  it.each(legacyPlates)("rejects a same-owner legacy equivalent %j without changing the car list", async (matricula) => {
    const { user, auth } = await loginAs();
    await Cars.create({ ...carBody, matricula, owner: user._id });
    const before = await listCars(auth);

    const res = await api().post("/api/car").set("Authorization", auth).send({ ...carBody, modelo: "Polo" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await listCars(auth)).toEqual(before);
  });

  it("lets another owner register a legacy equivalent", async () => {
    const { user, auth: ana } = await loginAs({ username: "ana" });
    const { auth: luis } = await loginAs({ username: "luis" });
    await Cars.create({ ...carBody, matricula: "1234-abc", owner: user._id });
    const before = await listCars(ana);

    const res = await api().post("/api/car").set("Authorization", luis).send(carBody);

    expect(res.status).toBe(201);
    expect(res.body).toBe("Coche creado en la BD");
    expect(await listPlates(luis)).toEqual(["1234ABC"]);
    expect(await listCars(ana)).toEqual(before);
  });

  it("creates exactly one car when the same plate is sent concurrently", async () => {
    const { auth } = await loginAs();
    const plates = ["1234ABC", "1234 abc", "1234-ABC", "1234abc", " 1234ABC"];

    const responses = await Promise.all(
      plates.map((matricula) => api().post("/api/car").set("Authorization", auth).send({ ...carBody, matricula })),
    );

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    for (const r of responses.filter((r) => r.status === 409)) {
      expect(r.body).toEqual({ errorMessage: DUPLICADA_MSG });
    }
    expect(await listPlates(auth)).toEqual(["1234ABC"]);
  });
});

describe("plate rules on PATCH /api/car/:carId (S4, S5)", () => {
  const createOwn = async (auth, body = carBody) => {
    await api().post("/api/car").set("Authorization", auth).send(body).expect(201);
    const cars = (await api().get("/api/car").set("Authorization", auth).expect(200)).body;
    return cars.find((c) => c.matricula === body.matricula.toUpperCase().replace(/[\s-]/g, ""));
  };

  it("normalizes the edited plate", async () => {
    const { auth } = await loginAs();
    const car = await createOwn(auth);

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ matricula: "9999 zzz" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    expect(await listPlates(auth)).toEqual(["9999ZZZ"]);
    // the internal uniqueness marker is never sent to the client
    const read = await api().get(`/api/car/${car._id}`).set("Authorization", auth).expect(200);
    expect(read.body).not.toHaveProperty("matriculaNormalizada");
    expect((await api().get("/api/car").set("Authorization", auth)).body[0]).not.toHaveProperty("matriculaNormalizada");
  });

  it.each([
    ["a single letter", "x"],
    ["no digit", "ABCDEF"],
    ["11 characters", "12345678901"],
  ])("rejects %s with 400 and leaves the car unchanged", async (_case, matricula) => {
    const { auth } = await loginAs();
    const car = await createOwn(auth);
    const before = await Cars.collection.findOne({ _id: new mongoose.Types.ObjectId(car._id) });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ color: "azul", matricula });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: MATRICULA_MSG });
    expect(await Cars.collection.findOne({ _id: before._id })).toEqual(before);
  });

  it.each([["1234ABC"], ["1234 abc"]])("accepts the car's own current plate %j", async (matricula) => {
    const { auth } = await loginAs();
    const car = await createOwn(auth);

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ matricula, color: "azul" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    const read = await api().get(`/api/car/${car._id}`).set("Authorization", auth).expect(200);
    expect(read.body).toMatchObject({ matricula: "1234ABC", color: "azul" });
  });

  it.each([["9999ZZZ"], ["9999-zzz"]])("rejects another own car's plate %j with 409 and leaves both unchanged", async (matricula) => {
    const { auth } = await loginAs();
    const car = await createOwn(auth);
    await createOwn(auth, { ...carBody, matricula: "9999ZZZ" });
    const before = await Cars.collection.find().sort({ _id: 1 }).toArray();

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ matricula, color: "azul" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await Cars.collection.find().sort({ _id: 1 }).toArray()).toEqual(before);
  });

  it("rejects a plate another own car has stored before this rule", async () => {
    const { user, auth } = await loginAs();
    const car = await createOwn(auth);
    await Cars.create({ ...carBody, matricula: "9999ZZZ", owner: user._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ matricula: "9999zzz" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await listPlates(auth)).toEqual(["1234ABC", "9999ZZZ"]);
  });

  it.each(legacyPlates)("rejects another own car's legacy equivalent %j without changing either car", async (matricula) => {
    const { user, auth } = await loginAs();
    const car = await createOwn(auth, { ...carBody, matricula: "5555BBB" });
    await Cars.create({ ...carBody, matricula, owner: user._id });
    const before = await listCars(auth);

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ ...carBody, color: "azul" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ errorMessage: DUPLICADA_MSG });
    expect(await listCars(auth)).toEqual(before);
  });

  it("lets a car normalize its own legacy plate", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, matricula: "1234-abc", owner: user._id });
    const path = `/api/car/${car._id}`;

    const res = await api().patch(path).set("Authorization", auth).send({ matricula: "1234ABC", color: "azul" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    const read = await api().get(path).set("Authorization", auth).expect(200);
    expect(read.body).toMatchObject({ matricula: "1234ABC", color: "azul" });
  });

  it("lets the owner edit to another user's legacy equivalent", async () => {
    const { auth: ana } = await loginAs({ username: "ana" });
    const { user, auth: luis } = await loginAs({ username: "luis" });
    const car = await createOwn(ana, { ...carBody, matricula: "5555BBB" });
    await Cars.create({ ...carBody, matricula: "1234-abc", owner: user._id });
    const before = await listCars(luis);

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", ana).send({ matricula: "1234ABC" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    expect(await listPlates(ana)).toEqual(["1234ABC"]);
    expect(await listCars(luis)).toEqual(before);
  });

  it("lets only one of two concurrent edits take the same plate", async () => {
    const { auth } = await loginAs();
    const a = await createOwn(auth);
    const b = await createOwn(auth, { ...carBody, matricula: "5555BBB" });

    const responses = await Promise.all(
      [a, b].map((car) => api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ matricula: "7777CCC" })),
    );

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    const plates = await listPlates(auth);
    expect(plates.filter((p) => p === "7777CCC")).toHaveLength(1);
  });

  it("lets the owner edit to a plate another user has", async () => {
    const { auth: ana } = await loginAs({ username: "ana" });
    const { auth: luis } = await loginAs({ username: "luis" });
    await createOwn(luis, { ...carBody, matricula: "9999ZZZ" });
    const car = await createOwn(ana);

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", ana).send({ matricula: "9999ZZZ" });

    expect(res.status).toBe(200);
    expect(await listPlates(ana)).toEqual(["9999ZZZ"]);
  });

  it.each([
    ["an invalid plate", "x"],
    ["a plate the intruder already has", "5555BBB"],
  ])("answers 404 before 400/409 on another user's car with %s", async (_case, matricula) => {
    const { auth: ana } = await loginAs({ username: "ana" });
    const { auth: luis } = await loginAs({ username: "luis" });
    const car = await createOwn(ana);
    await createOwn(luis, { ...carBody, matricula: "5555BBB" });
    const before = await Cars.collection.find().sort({ _id: 1 }).toArray();

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", luis).send({ matricula });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await Cars.collection.find().sort({ _id: 1 }).toArray()).toEqual(before);
  });

  it("answers 404 for an unknown id with an invalid plate", async () => {
    const { auth } = await loginAs();
    const res = await api().patch(`/api/car/${new mongoose.Types.ObjectId()}`).set("Authorization", auth).send({ matricula: "x" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await Cars.countDocuments()).toBe(0);
  });

  // Stored data is not migrated: an old car with a plate that no longer passes
  // the rule can still change its other fields while matricula is not sent.
  it("edits other fields of an old car whose stored plate is invalid", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ ...carBody, matricula: "zx", owner: user._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ color: "azul", modelo: "Polo" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("Coche actualizado");
    expect(await Cars.findById(car._id)).toMatchObject({ modelo: "Polo", matricula: "zx", color: "azul" });
  });
});

// S2 (seguridad-abusos): máximo 10 coches por usuario y longitudes máximas.
describe("car limits", () => {
  const FULL = { errorMessage: "Ya tienes 10 coches, el máximo por usuario. Borra uno para añadir otro." };
  const LONG_MODEL = "El modelo no puede superar los 50 caracteres";
  const LONG_COLOR = "El color no puede superar los 30 caracteres";
  const plate = (i) => `${1000 + i}ABC`;
  const create = (auth, body) => api().post("/api/car").set("Authorization", auth).send(body);
  const list = async (auth) => (await api().get("/api/car").set("Authorization", auth)).body;
  const storeCars = (user, n) => Cars.create(Array.from({ length: n }, (_, i) => ({ ...carBody, matricula: plate(i), owner: user._id })));

  it("accepts the 10th car, rejects the 11th and accepts another after deleting one", async () => {
    const { user, auth } = await loginAs({ username: "ana" });
    const { auth: other } = await loginAs({ username: "luis" });
    await storeCars(user, 9);

    expect((await create(auth, { ...carBody, matricula: plate(10) })).status).toBe(201);
    const before = await list(auth);
    const rejected = await create(auth, { ...carBody, matricula: plate(11) });
    expect(rejected.status).toBe(409);
    expect(rejected.body).toEqual(FULL);
    expect(await list(auth)).toEqual(before);
    expect((await create(other, { ...carBody, matricula: plate(11) })).status).toBe(201);

    await api().delete(`/api/car/${before[0]._id}`).set("Authorization", auth).expect(200);
    expect((await create(auth, { ...carBody, matricula: plate(11) })).status).toBe(201);
    expect(await list(auth)).toHaveLength(10);
  });

  it("simultaneous creations never pass the limit", async () => {
    const { user, auth } = await loginAs();
    await storeCars(user, 5);

    const responses = await Promise.all(Array.from({ length: 12 }, (_, i) => create(auth, { ...carBody, matricula: plate(20 + i) })));

    expect(responses.map((r) => r.status).sort()).toEqual([...Array(5).fill(201), ...Array(7).fill(409)]);
    for (const r of responses.filter((r) => r.status === 409)) expect(r.body).toEqual(FULL);
    expect(await list(auth)).toHaveLength(10);
  });

  it("a user already above the limit keeps and edits their cars but cannot add more", async () => {
    const { user, auth } = await loginAs();
    const [first] = await storeCars(user, 12);

    expect((await create(auth, { ...carBody, matricula: plate(20) })).body).toEqual(FULL);
    const res = await api().patch(`/api/car/${first._id}`).set("Authorization", auth).send({ color: "azul" });

    expect(res.status).toBe(200);
    const cars = await list(auth);
    expect(cars).toHaveLength(12);
    expect(cars.find((c) => c._id === String(first._id)).color).toBe("azul");
  });

  it("an invalid car still answers 400 and a repeated plate its own 409 with the limit reached", async () => {
    const { user, auth } = await loginAs();
    await storeCars(user, 10);

    const invalid = await create(auth, { matricula: plate(20) });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ errorMessage: "El modelo es obligatorio" });
    const repeated = await create(auth, { ...carBody, matricula: plate(1) });
    expect(repeated.status).toBe(409);
    expect(repeated.body).toEqual({ errorMessage: DUPLICADA_MSG });
  });

  it.each([
    ["modelo", { modelo: "m".repeat(51) }, LONG_MODEL],
    ["color", { color: "c".repeat(31) }, LONG_COLOR],
    // Mongoose stores the _id text of an object as the string
    ["modelo sent as an object", { modelo: { _id: "m".repeat(51) } }, LONG_MODEL],
  ])("rejects a too long %s when creating and editing, without changes", async (_case, long, errorMessage) => {
    const { auth } = await loginAs();
    const created = await create(auth, { ...carBody, ...long });
    expect(created.status).toBe(400);
    expect(created.body).toEqual({ errorMessage });
    expect(await list(auth)).toEqual([]);

    await create(auth, carBody).expect(201);
    const before = await list(auth);
    const edited = await api().patch(`/api/car/${before[0]._id}`).set("Authorization", auth).send({ matricula: "9999ZZZ", ...long });
    expect(edited.status).toBe(400);
    expect(edited.body).toEqual({ errorMessage });
    expect(await list(auth)).toEqual(before);
  });

  it("accepts modelo of 50 and color of 30 when creating and editing", async () => {
    const { auth } = await loginAs();
    await create(auth, { ...carBody, modelo: "m".repeat(50), color: "c".repeat(30) }).expect(201);
    const [car] = await list(auth);
    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ modelo: "n".repeat(50), color: "d".repeat(30) });
    expect(res.status).toBe(200);
    expect((await list(auth))[0]).toMatchObject({ modelo: "n".repeat(50), color: "d".repeat(30) });
  });

  it("an old car above the lengths can change its other fields, also when the form sends it all back", async () => {
    const { user, auth } = await loginAs();
    const old = { modelo: "m".repeat(80), matricula: "1234ABC", color: "c".repeat(60) };
    // stored before the rule: written with the driver, without the model
    const { insertedId } = await Cars.collection.insertOne({ ...old, owner: user._id });
    const edit = (body) => api().patch(`/api/car/${insertedId}`).set("Authorization", auth).send(body);

    expect((await edit({ matricula: "5678DEF" })).status).toBe(200);
    expect((await edit({ ...old, matricula: "9999ZZZ" })).status).toBe(200);
    expect((await list(auth))[0]).toMatchObject({ ...old, matricula: "9999ZZZ" });

    const longer = await edit({ ...old, modelo: "x".repeat(80) });
    expect(longer.status).toBe(400);
    expect(longer.body).toEqual({ errorMessage: LONG_MODEL });
    expect((await list(auth))[0]).toMatchObject({ ...old, matricula: "9999ZZZ" });

    expect((await edit({ ...old, color: "rojo" })).status).toBe(200);
    expect((await list(auth))[0]).toMatchObject({ modelo: old.modelo, color: "rojo" });
  });

  it("a too long modelo on another user's car answers 404", async () => {
    const { user } = await loginAs({ username: "ana" });
    const { auth: other } = await loginAs({ username: "luis" });
    const [car] = await storeCars(user, 1);
    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", other).send({ modelo: "m".repeat(51) });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
  });
});
