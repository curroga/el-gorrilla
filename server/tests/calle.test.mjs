import { beforeAll, describe, expect, it, vi } from "vitest";
import { api, Calles, Cars, connected, loginAs, mongoose, User } from "./helpers.mjs";

beforeAll(connected);

const newCalleBody = { name: "Gran Vía", numAparcamientos: 10, positionMarker: [40.42, -3.7] };
const createCalle = (overrides = {}) => Calles.create({ ...newCalleBody, ...overrides });
const unknownId = () => new mongoose.Types.ObjectId().toString();

describe("authentication on /api/calle", () => {
  it("rejects requests without a token", async () => {
    const res = await api().get("/api/calle");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
  });
});

describe("GET /api/calle", () => {
  it("lists every street with the viewer’s own cars populated", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", color: "rojo", owner: user._id });
    await createCalle({ coches: [car._id] });

    const res = await api().get("/api/calle").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ name: "Gran Vía", numAparcamientos: 10, numOcupados: 1, numLibres: 9 });
    expect(res.body[0].coches[0]).toMatchObject({ modelo: "Ibiza", matricula: "1234ABC" });
  });
});

describe("parked-car privacy on private streets (S2)", () => {
  it.each(["list", "detail", "favorites"])("projects parked cars for the current viewer on %s", async (route) => {
    const { user, auth } = await loginAs();
    const { user: adminUser, auth: admin } = await loginAs({ username: "admin1", role: "admin" });
    const cars = await Cars.create([
      { owner: user._id, modelo: "Ibiza", color: "Rojo", matricula: "1234ABC", aparcadoDesde: new Date(), parkVersion: 1 },
      { owner: user._id, modelo: "León", color: "Azul", matricula: "ZX" },
      { owner: user._id, modelo: "Polo", color: "Verde", matricula: "Q" },
      { owner: adminUser._id, modelo: "Clio", color: "Blanco", matricula: "5678DEF" },
    ]);
    const calle = await createCalle({ coches: [...cars.map(c => c._id), unknownId()], ocupadosExternos: 2 });
    const streetPath = `/api/calle/${calle._id}`;
    const path = route === "detail" ? streetPath : route === "favorites" ? "/api/calle/favoritos" : "/api/calle";
    if (route === "favorites") {
      for (const viewer of [auth, admin]) {
        await api().post(`/api/calle/favoritos/${calle._id}`).set("Authorization", viewer)
          .expect(200, { message: "Calle añadida a favoritos" });
      }
    }
    const read = async (viewer) => {
      const { body } = await api().get(path).set("Authorization", viewer).expect(200);
      if (route === "detail") return body;
      expect(body).toHaveLength(1);
      return body[0];
    };
    const full = ({ _id, owner, modelo, color, matricula, createdAt, updatedAt, __v }) => ({
      _id: String(_id), owner: String(owner), modelo, color, matricula,
      createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(), __v,
    });
    const occupied = route === "favorites" ? 7 : 6;
    const counts = { _id: String(calle._id), ocupadosExternos: 2, numOcupados: occupied, numLibres: 10 - occupied };
    const ownStreet = await read(auth);
    const adminStreet = await read(admin);

    expect(ownStreet).toMatchObject(counts);
    expect(ownStreet.coches).toEqual(cars.slice(0, 3).map(full));
    expect(adminStreet).toMatchObject(counts);
    expect(adminStreet.coches).toEqual([
      { _id: String(cars[0]._id), modelo: "Ibiza", color: "Rojo", matriculaParcial: "•••BC" },
      { _id: String(cars[1]._id), modelo: "León", color: "Azul", matriculaParcial: "•••" },
      { _id: String(cars[2]._id), modelo: "Polo", color: "Verde", matriculaParcial: "•••" },
      full(cars[3]),
    ]);

    await User.updateOne({ _id: adminUser._id }, { role: "user" });
    const demotedStreet = await read(admin);
    expect(demotedStreet).toMatchObject(counts);
    expect(demotedStreet.coches).toEqual([full(cars[3])]);
    await User.deleteOne({ _id: adminUser._id });
    await api().get(path).set("Authorization", admin)
      .expect(401, { errorMessage: "Token no valido o no hay token" });
    expect(await read(auth)).toEqual(ownStreet);
  });
});

describe("POST /api/calle", () => {
  it("lets an admin create a street", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const res = await api().post("/api/calle").set("Authorization", auth).send(newCalleBody);

    expect(res.status).toBe(201);
    expect(res.body).toBe("todo bien, creada la calle en la DB");
    const stored = await Calles.findOne();
    expect(stored).toMatchObject({ name: "Gran Vía", numAparcamientos: 10 });
    expect([...stored.positionMarker]).toEqual([40.42, -3.7]);
  });

  it("rejects street creation on the next request after the admin role is removed", async () => {
    const { user, auth } = await loginAs({ role: "admin" });
    await User.updateOne({ _id: user._id }, { role: "user" });

    const res = await api().post("/api/calle").set("Authorization", auth).send(newCalleBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ errorMessage: "No eres Admin" });
    const streets = await api().get("/api/calle").set("Authorization", auth);
    expect(streets.status).toBe(200);
    expect(streets.body).toEqual([]);
  });

  it("rejects a regular user with 403 and stores nothing", async () => {
    const { auth } = await loginAs();
    const res = await api().post("/api/calle").set("Authorization", auth).send(newCalleBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ errorMessage: "No eres Admin" });
    expect(await Calles.countDocuments()).toBe(0);
  });
});

describe("GET /api/calle/:calleId", () => {
  it("returns the street details", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();
    const res = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ _id: calle._id.toString(), name: "Gran Vía" });
  });

  it("answers 404 for an unknown id", async () => {
    const { auth } = await loginAs();
    const res = await api().get(`/api/calle/${unknownId()}`).set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
  });

  it("answers 404 for a malformed id", async () => {
    const { auth } = await loginAs();
    const res = await api().get("/api/calle/not-an-id").set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Recurso no encontrado" });
  });
});

describe("unknown street on admin routes", () => {
  it("PATCH answers 404 and creates nothing", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const res = await api().patch(`/api/calle/${unknownId()}`).set("Authorization", auth).send({ name: "Alcalá" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("DELETE answers 404 and keeps the other streets", async () => {
    const { auth } = await loginAs({ role: "admin" });
    await createCalle();
    const res = await api().delete(`/api/calle/${unknownId()}`).set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
    expect(await Calles.countDocuments()).toBe(1);
  });

  it("a non-ObjectId value in the body is not turned into a 404", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();
    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ numAparcamientos: "muchos" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "El número de aparcamientos debe ser un número entero mayor o igual que 0" });
    expect((await Calles.findById(calle._id)).numAparcamientos).toBe(10);
  });
});

describe("PATCH /api/calle/:calleId", () => {
  it("lets an admin update a street", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();
    const res = await api()
      .patch(`/api/calle/${calle._id}`)
      .set("Authorization", auth)
      .send({ name: "Alcalá", numAparcamientos: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toBe("todo bien, documento actualizado");
    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ name: "Alcalá", numAparcamientos: 5, numOcupados: 0, numLibres: 5 });
  });

  it("ignores numOcupados and numLibres sent by the client", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();
    await api()
      .patch(`/api/calle/${calle._id}`)
      .set("Authorization", auth)
      .send({ name: "Alcalá", numAparcamientos: 5, numOcupados: 2, numLibres: 3 });

    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ numAparcamientos: 5, numOcupados: 0, numLibres: 5 });
  });

  it("rejects a regular user and leaves the street unchanged", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();
    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ name: "Alcalá" });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ errorMessage: "No eres Admin" });
    expect((await Calles.findById(calle._id)).name).toBe("Gran Vía");
  });
});

describe("DELETE /api/calle/:calleId", () => {
  it("deletes a street and removes only its favorites from every user (S2)", async () => {
    const { user: admin, auth } = await loginAs({ role: "admin" });
    const { user, auth: viewer } = await loginAs({ username: "viewer" });
    const calle = await createCalle({ ocupadosExternos: 2 });
    const other = await createCalle({ name: "Otra" });
    for (const token of [auth, viewer]) {
      await api().post(`/api/calle/favoritos/${calle._id}`).set("Authorization", token).expect(200);
      await api().post(`/api/calle/favoritos/${other._id}`).set("Authorization", token).expect(200);
    }

    const path = `/api/calle/${calle._id}`;
    await api().delete(path).set("Authorization", auth).expect(200, '"todo bien, documento borrado"');
    await api().get(path).set("Authorization", auth).expect(404, { errorMessage: "Calle no encontrada" });
    for (const [account, token] of [[admin, auth], [user, viewer]]) {
      const { body } = await api().get("/api/calle/favoritos").set("Authorization", token).expect(200);
      expect(body.map(street => street._id)).toEqual([String(other._id)]);
      // GET filters orphan references, so check the stored IDs too.
      expect((await User.findById(account._id)).favoritos.map(String)).toEqual([String(other._id)]);
    }
  });

  it("lets an admin delete a street with only orphaned car references (S4)", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle({ coches: [unknownId()] });
    const path = `/api/calle/${calle._id}`;
    await api().get(path).set("Authorization", auth).expect(200);

    await api().delete(path).set("Authorization", auth).expect(200, '"todo bien, documento borrado"');

    await api().get(path).set("Authorization", auth).expect(404, { errorMessage: "Calle no encontrada" });
  });

  it("rejects deletion with both orphaned and existing car references without changing state (S4)", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const { user, auth: owner } = await loginAs({ username: "owner" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle({ coches: [unknownId(), car._id] });
    const path = `/api/calle/${calle._id}`;
    const favorites = "/api/calle/favoritos";
    const carPath = `/api/car/${car._id}`;
    await api().post(`${favorites}/${calle._id}`).set("Authorization", owner).expect(200);
    const { body: streetBefore } = await api().get(path).set("Authorization", owner).expect(200);
    const { body: favoritesBefore } = await api().get(favorites).set("Authorization", owner).expect(200);
    const { body: carBefore } = await api().get(carPath).set("Authorization", owner).expect(200);
    expect(favoritesBefore).toEqual([{ ...streetBefore, numOcupados: 2, numLibres: 8 }]);

    await api().delete(path).set("Authorization", auth)
      .expect(409, { errorMessage: "Retira los coches aparcados antes de borrar la calle." });

    await api().get(path).set("Authorization", owner).expect(200, streetBefore);
    await api().get(favorites).set("Authorization", owner).expect(200, favoritesBefore);
    await api().get(carPath).set("Authorization", owner).expect(200, carBefore);
  });

  it("rolls back street deletion if removing its favorites fails (S2)", async () => {
    const { user, auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();
    const path = `/api/calle/${calle._id}`;
    const favorites = "/api/calle/favoritos";
    await api().post(`${favorites}/${calle._id}`).set("Authorization", auth).expect(200);
    const { body: before } = await api().get(path).set("Authorization", auth).expect(200);
    const spy = vi.spyOn(User, "updateMany").mockRejectedValueOnce(new Error("simulated favorites cleanup failure"));
    try {
      await api().delete(path).set("Authorization", auth)
        .expect(500, { message: "Internal server error. Check the server console" });
    } finally {
      spy.mockRestore();
    }
    await api().get(path).set("Authorization", auth).expect(200, before);
    await api().get(favorites).set("Authorization", auth).expect(200, [before]);
    expect((await User.findById(user._id)).favoritos.map(String)).toEqual([String(calle._id)]);
  });

  it("rejects a regular user and keeps the street", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();
    const res = await api().delete(`/api/calle/${calle._id}`).set("Authorization", auth);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ errorMessage: "No eres Admin" });
    expect(await Calles.countDocuments()).toBe(1);
  });
});

describe("favoritos", () => {
  it("keeps street details unchanged when adding or repeating a favorite", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();
    const detail = `/api/calle/${calle._id}`;
    const read = () => api().get(detail).set("Authorization", auth).expect(200);
    const { body: before } = await read();
    for (let i = 0; i < 2; i++) {
      await api().post(`/api/calle/favoritos/${calle._id}`).set("Authorization", auth)
        .expect(200, { message: "Calle añadida a favoritos" });
      expect((await read()).body).toEqual(before);
    }
  });

  it("rejects a missing street without adding a favorite (S2)", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const path = "/api/calle/favoritos";
    await api().post(`${path}/${calle._id}`).set("Authorization", auth).expect(200);
    const { body: before } = await api().get(path).set("Authorization", auth).expect(200);

    await api().post(`${path}/${unknownId()}`).set("Authorization", auth).expect(404, { errorMessage: "Calle no encontrada" });

    await api().get(path).set("Authorization", auth).expect(200, before);
    expect((await User.findById(user._id)).favoritos.map(String)).toEqual([String(calle._id)]);
  });

  it("a concurrent add and street deletion leave no dangling favorite (S2)", async () => {
    const { user, auth } = await loginAs();
    const { auth: admin } = await loginAs({ username: "admin", role: "admin" });
    const calle = await createCalle();
    const path = "/api/calle/favoritos";

    const [add] = await Promise.all([
      api().post(`${path}/${calle._id}`).set("Authorization", auth),
      api().delete(`/api/calle/${calle._id}`).set("Authorization", admin)
        .expect(200, '"todo bien, documento borrado"'),
    ]);

    expect([200, 404]).toContain(add.status);
    expect(add.body).toEqual(add.status === 200 ? { message: "Calle añadida a favoritos" } : { errorMessage: "Calle no encontrada" });
    await api().get(path).set("Authorization", auth).expect(200, []);
    expect((await User.findById(user._id)).favoritos).toEqual([]);
  });

  it("adds a favorite once, lists it and removes it", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    await createCalle({ name: "Otra" });

    const add = await api().post(`/api/calle/favoritos/${calle._id}`).set("Authorization", auth);
    await api().post(`/api/calle/favoritos/${calle._id}`).set("Authorization", auth);
    expect(add.status).toBe(200);
    expect(add.body).toEqual({ message: "Calle añadida a favoritos" });
    expect((await User.findById(user._id)).favoritos).toHaveLength(1);

    const list = await api().get("/api/calle/favoritos").set("Authorization", auth);
    expect(list.status).toBe(200);
    expect(list.body.map((c) => c.name)).toEqual(["Gran Vía"]);

    const del = await api().delete(`/api/calle/favoritos/${calle._id}`).set("Authorization", auth);
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ message: "Calle eliminada de favoritos" });
    expect((await User.findById(user._id)).favoritos).toHaveLength(0);
  });
});

describe("parking cars on a street", () => {
  it("parks a car once and unparks it", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const path = `/api/calle/${calle._id}/coches/${car._id}`;

    const park = await api().post(path).set("Authorization", auth);
    await api().post(path).set("Authorization", auth);
    expect(park.status).toBe(200);
    expect(park.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(calle._id)).coches).toHaveLength(1);

    const unpark = await api().delete(path).set("Authorization", auth);
    expect(unpark.status).toBe(200);
    expect(unpark.body).toEqual({ message: "Coche quitado de la calle" });
    expect((await Calles.findById(calle._id)).coches).toHaveLength(0);
  });

  it("computes numOcupados and numLibres from the parked cars", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const path = `/api/calle/${calle._id}/coches/${car._id}`;
    const details = () => api().get(`/api/calle/${calle._id}`).set("Authorization", auth);

    await api().post(path).set("Authorization", auth);
    expect((await details()).body).toMatchObject({ numAparcamientos: 10, numOcupados: 1, numLibres: 9 });

    await api().delete(path).set("Authorization", auth);
    expect((await details()).body).toMatchObject({ numAparcamientos: 10, numOcupados: 0, numLibres: 10 });
  });

  it("uses a legacy stored numOcupados as the admin adjustment and ignores stored numLibres", async () => {
    const { auth } = await loginAs();
    const { insertedId } = await Calles.collection.insertOne({
      name: "Legacy", numAparcamientos: 4, numOcupados: 3, numLibres: 7, coches: [],
    });

    const res = await api().get(`/api/calle/${insertedId}`).set("Authorization", auth);
    expect(res.body).toMatchObject({ numAparcamientos: 4, ocupadosExternos: 3, numOcupados: 3, numLibres: 1 });
  });

  it("counts the admin adjustment as occupied spaces", async () => {
    const { user, auth } = await loginAs({ role: "admin" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle({ numAparcamientos: 10, coches: [car._id] });

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ ocupadosExternos: "3" });
    expect(res.status).toBe(200);

    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ numAparcamientos: 10, ocupadosExternos: 3, numOcupados: 4, numLibres: 6 });
  });

  it("an explicit adjustment of 0 overrides a legacy stored numOcupados", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const { insertedId } = await Calles.collection.insertOne({
      name: "Legacy", numAparcamientos: 4, numOcupados: 3, coches: [],
    });

    await api().patch(`/api/calle/${insertedId}`).set("Authorization", auth).send({ ocupadosExternos: 0 });

    const details = await api().get(`/api/calle/${insertedId}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ ocupadosExternos: 0, numOcupados: 0, numLibres: 4 });
  });

  it.each([[-1], ["abc"], [1.5], [""], [null], [" "], [true], [[3]], ["1e1"]])("rejects the adjustment %j with 400 and changes nothing", async (value) => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle({ ocupadosExternos: 2 });

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ name: "Alcalá", ocupadosExternos: value });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "ocupadosExternos debe ser un número entero mayor o igual que 0" });
    expect(await Calles.findById(calle._id)).toMatchObject({ name: "Gran Vía", ocupadosExternos: 2 });
  });

  it.each([[-1], [1.5], ["2"]])("counts an invalid legacy numOcupados %j as 0 when reading and parking", async (legacy) => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "León", matricula: "1234ABC", owner: user._id });
    const { insertedId } = await Calles.collection.insertOne({
      name: "Legacy", numAparcamientos: 1, numOcupados: legacy, coches: [],
    });

    const details = await api().get(`/api/calle/${insertedId}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ numOcupados: 0, numLibres: 1 });

    const park = await api().post(`/api/calle/${insertedId}/coches/${car._id}`).set("Authorization", auth);
    expect(park.status).toBe(200);
    const after = await api().get(`/api/calle/${insertedId}`).set("Authorization", auth);
    expect(after.body).toMatchObject({ numOcupados: 1, numLibres: 0 });
  });

  // S4 (fase 1): el total es solo la capacidad de la calle; aparcar ya no se bloquea
  it("parks even when the admin adjustment fills the street", async () => {
    const { user, auth } = await loginAs();
    const parked = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const car = await Cars.create({ modelo: "León", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle({ numAparcamientos: 2, ocupadosExternos: 1, coches: [parked._id] });

    const res = await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(calle._id)).coches.map(String)).toEqual([parked._id.toString(), car._id.toString()]);
  });

  it("parks even when a legacy stored numOcupados fills the street", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "León", matricula: "1234ABC", owner: user._id });
    const { insertedId } = await Calles.collection.insertOne({
      name: "Legacy", numAparcamientos: 2, numOcupados: 2, coches: [],
    });

    const res = await api().post(`/api/calle/${insertedId}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect((await Calles.collection.findOne({ _id: insertedId })).coches.map(String)).toEqual([car._id.toString()]);
  });

  it("parks on a full street and the count shows it over capacity", async () => {
    const { user, auth } = await loginAs();
    const parked = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const car = await Cars.create({ modelo: "León", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle({ numAparcamientos: 1, coches: [parked._id] });

    const res = await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(calle._id)).coches.map(String)).toEqual([parked._id.toString(), car._id.toString()]);
    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(details.body).toMatchObject({ numAparcamientos: 1, numOcupados: 2, numLibres: 0 });
  });

  it("parks on a legacy street stored without a coches field", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const { insertedId } = await Calles.collection.insertOne({ name: "Legacy", numAparcamientos: 2 });

    const res = await api().post(`/api/calle/${insertedId}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(insertedId)).coches.map(String)).toEqual([car._id.toString()]);
  });

  it("parking a car already on a full street is a no-op, not a 409", async () => {
    const { user, auth } = await loginAs();
    const parked = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle({ numAparcamientos: 1, coches: [parked._id] });

    const res = await api().post(`/api/calle/${calle._id}/coches/${parked._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(calle._id)).coches).toHaveLength(1);
  });
});

describe("parking ownership and moving (S3, S4)", () => {
  const cochesOf = async (calle) => (await Calles.findById(calle._id)).coches.map(String);

  it("rejects parking someone else's car with 404 and changes no street", async () => {
    const { user: owner } = await loginAs({ username: "owner" });
    const { auth } = await loginAs({ username: "other" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: owner._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });
    const calleB = await createCalle({ name: "B" });

    const res = await api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await cochesOf(calleA)).toEqual([car._id.toString()]);
    expect(await cochesOf(calleB)).toEqual([]);
  });

  it("rejects parking an unknown car id with 404 and changes nothing", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();

    const res = await api().post(`/api/calle/${calle._id}/coches/${unknownId()}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await cochesOf(calle)).toEqual([]);
  });

  it("rejects parking on an unknown street with 404 and leaves the car where it was", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });

    const res = await api().post(`/api/calle/${unknownId()}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
    expect(await cochesOf(calleA)).toEqual([car._id.toString()]);
  });

  it("moves a car parked on A to B: it ends on B only and A frees its space", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });
    const calleB = await createCalle({ name: "B" });

    const res = await api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect(await cochesOf(calleA)).toEqual([]);
    expect(await cochesOf(calleB)).toEqual([car._id.toString()]);
    const detailsA = await api().get(`/api/calle/${calleA._id}`).set("Authorization", auth);
    expect(detailsA.status).toBe(200);
    expect(detailsA.body).toMatchObject({ numOcupados: 0, numLibres: 10 });
  });

  it("moves onto a full street (S4 fase 1): the car ends on B only", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const other = await Cars.create({ modelo: "León", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });
    const calleB = await createCalle({ name: "B", numAparcamientos: 1, coches: [other._id] });

    const res = await api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche añadido a la calle" });
    expect(await cochesOf(calleA)).toEqual([]);
    expect(await cochesOf(calleB)).toEqual([other._id.toString(), car._id.toString()]);
  });
});

describe("unparking ownership (S5, S6)", () => {
  const cochesOf = async (calle) => (await Calles.findById(calle._id)).coches.map(String);

  it("rejects a user who does not own the car with 404 and leaves the street unchanged", async () => {
    const { user: owner } = await loginAs({ username: "owner" });
    const { auth } = await loginAs({ username: "other" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: owner._id });
    const calle = await createCalle({ coches: [car._id] });

    const res = await api().delete(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(await cochesOf(calle)).toEqual([car._id.toString()]);
  });

  it("lets an admin unpark another user's car", async () => {
    const { user: owner } = await loginAs({ username: "owner" });
    const { auth } = await loginAs({ username: "admin", role: "admin" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: owner._id });
    const calle = await createCalle({ coches: [car._id] });

    const res = await api().delete(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche quitado de la calle" });
    expect(await cochesOf(calle)).toEqual([]);
  });

  it("does not unpark another user's car after the admin role is removed", async () => {
    const { user: owner, auth: ownerAuth } = await loginAs({ username: "owner" });
    const { user: admin, auth } = await loginAs({ username: "admin", role: "admin" });
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: owner._id });
    const calle = await createCalle({ coches: [car._id] });
    const street = () => api().get(`/api/calle/${calle._id}`).set("Authorization", ownerAuth);
    const before = await street();
    expect(before.status).toBe(200);

    await User.updateOne({ _id: admin._id }, { role: "user" });
    const res = await api().delete(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    const after = await street();
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
  });

  it("lets an admin remove a phantom car id whose car no longer exists", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const phantom = unknownId();
    const calle = await createCalle({ coches: [phantom] });

    const res = await api().delete(`/api/calle/${calle._id}/coches/${phantom}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Coche quitado de la calle" });
    expect(await cochesOf(calle)).toEqual([]);
  });

  it("answers 404 when unparking from an unknown street and changes no street", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });

    const res = await api().delete(`/api/calle/${unknownId()}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
    expect(await cochesOf(calleA)).toEqual([car._id.toString()]);
  });
});

// Regression probes from the independent verification of T2.
describe("park/unpark guards: malformed ids, admin and forged tokens", () => {
  const snapshot = async () => JSON.stringify(await Calles.find().sort({ _id: 1 }).lean());
  const ownCar = (owner, matricula = "1234ABC") => Cars.create({ modelo: "Ibiza", matricula, owner });

  it("answers 404 for a malformed car id on park and changes nothing", async () => {
    const { auth } = await loginAs();
    const calle = await createCalle();
    const before = await snapshot();

    const res = await api().post(`/api/calle/${calle._id}/coches/not-an-id`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Recurso no encontrado" });
    expect(await snapshot()).toBe(before);
  });

  it("does not let an admin park another user's car", async () => {
    const { user } = await loginAs();
    const { auth } = await loginAs({ username: "admin1", role: "admin" });
    const car = await ownCar(user._id);
    const calle = await createCalle();

    const res = await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect((await Calles.findById(calle._id)).coches).toHaveLength(0);
  });

  it("ignores a role sent in the query or body and rejects a token signed with another secret", async () => {
    const { user } = await loginAs({ username: "ana" });
    const { auth: intruder } = await loginAs({ username: "luis" });
    const car = await ownCar(user._id);
    const calle = await createCalle({ coches: [car._id] });
    const before = await snapshot();
    const path = `/api/calle/${calle._id}/coches/${car._id}`;

    const viaBody = await api().delete(`${path}?role=admin`).set("Authorization", intruder).send({ role: "admin" });
    const forged = await api().delete(path).set("Authorization", `Bearer ${await forgedAdminToken()}`);

    expect(viaBody.status).toBe(404);
    expect(viaBody.body).toEqual({ errorMessage: "Coche no encontrado" });
    expect(forged.status).toBe(401);
    expect(forged.body).toEqual({ errorMessage: "Token no valido o no hay token" });
    expect(await snapshot()).toBe(before);
  });

  it("answers 404 when an admin unparks from an unknown street", async () => {
    const { auth } = await loginAs({ username: "admin1", role: "admin" });

    const res = await api().delete(`/api/calle/${unknownId()}/coches/${unknownId()}`).set("Authorization", auth);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
  });

  it("answers 404 for malformed ids on unpark, for users and admins, and changes nothing", async () => {
    const { user, auth } = await loginAs();
    const { auth: admin } = await loginAs({ username: "admin1", role: "admin" });
    const car = await ownCar(user._id);
    const calle = await createCalle({ coches: [car._id] });
    const before = await snapshot();

    for (const who of [auth, admin]) {
      const badCar = await api().delete(`/api/calle/${calle._id}/coches/bad`).set("Authorization", who);
      const badStreet = await api().delete(`/api/calle/bad/coches/${car._id}`).set("Authorization", who);
      expect([badCar.status, badStreet.status]).toEqual([404, 404]);
      expect(badCar.body).toEqual({ errorMessage: "Coche no encontrado" });
      expect(badStreet.body).toEqual({ errorMessage: "Recurso no encontrado" });
    }
    expect(await snapshot()).toBe(before);
  });
});

// Races between parks, moves and car deletes (S10). Each case repeats the race
// several times so the interleaving that used to break it is likely to happen.
describe("park/move/delete races (S10)", () => {
  const ITERATIONS = 20;
  const streetsWith = async (carId) => (await Calles.find({ coches: carId })).map((c) => c.name);

  // even iterations start with the car on A (a move), odd ones with it unparked
  it("two simultaneous parks or moves of the same car leave it on exactly one street", async () => {
    const calleA = await createCalle({ name: "A" });
    const calleB = await createCalle({ name: "B" });
    const calleC = await createCalle({ name: "C" });

    for (let i = 0; i < ITERATIONS; i++) {
      // two movements each time: a new user, below the limit of 20 per user
      const { user, auth } = await loginAs({ username: `user${i}` });
      const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
      await Calles.updateMany({}, { $set: { coches: [] } });
      if (i % 2 === 0) await Calles.updateOne({ _id: calleA._id }, { $set: { coches: [car._id] } });

      const [toB, toC] = await Promise.all([
        api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth),
        api().post(`/api/calle/${calleC._id}/coches/${car._id}`).set("Authorization", auth),
      ]);

      expect([toB.status, toC.status]).toEqual([200, 200]);
      expect([toB.body, toC.body]).toEqual([{ message: "Coche añadido a la calle" }, { message: "Coche añadido a la calle" }]);
      const where = await streetsWith(car._id);
      expect(where).toHaveLength(1);
      expect(["B", "C"]).toContain(where[0]);
    }
  }, 30000);

  it("a failed write while moving rolls the whole move back", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });
    const calleB = await createCalle({ name: "B" });
    const spy = vi.spyOn(Calles, "updateMany").mockRejectedValueOnce(new Error("simulated write failure"));

    try {
      const res = await api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth);

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ message: "Internal server error. Check the server console" });
    } finally {
      spy.mockRestore();
    }
    expect((await Calles.findById(calleA._id)).coches.map(String)).toEqual([car._id.toString()]);
    expect((await Calles.findById(calleB._id)).coches).toEqual([]);
  });

  it("deleting a car while it is being parked never leaves its id on a street", async () => {
    const { user, auth } = await loginAs();
    const calle = await createCalle();

    for (let i = 0; i < ITERATIONS; i++) {
      const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });

      // start the park a little later each time (0-3 ms) to walk it across the delete's steps
      const del = api().delete(`/api/car/${car._id}`).set("Authorization", auth).then((r) => r);
      await new Promise((resolve) => setTimeout(resolve, i % 4));
      const [park, delRes] = await Promise.all([
        api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth),
        del,
      ]);

      expect(delRes.status).toBe(200);
      expect(delRes.body).toBe("Coche borrado");
      expect([200, 404]).toContain(park.status);
      if (park.status === 404) expect(park.body).toEqual({ errorMessage: "Coche no encontrado" });
      expect(await Cars.exists({ _id: car._id })).toBeNull();
      expect(await streetsWith(car._id)).toEqual([]);
    }
  }, 30000);

  it("the internal lock written by parking is not sent to clients and does not touch updatedAt", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calle = await createCalle();
    const before = await api().get(`/api/car/${car._id}`).set("Authorization", auth);

    await api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth).expect(200);

    const after = await api().get(`/api/car/${car._id}`).set("Authorization", auth);
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
    const list = await api().get("/api/car").set("Authorization", auth);
    expect(list.status).toBe(200);
    const { aparcadoDesde } = list.body[0];
    expect(aparcadoDesde).toEqual(expect.any(String));
    expect(new Date(aparcadoDesde).toISOString()).toBe(aparcadoDesde);
    expect(list.body).toEqual([{ ...before.body, aparcadoDesde }]);
    const street = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth);
    expect(street.body.coches).toEqual([before.body]);
  });

  it("four parallel parks on the last free space all succeed (S4 fase 1)", async () => {
    const { user, auth } = await loginAs();
    const parked = await Promise.all([1, 2, 3].map((n) => Cars.create({ modelo: `P${n}`, matricula: "1234ABC", owner: user._id })));
    const calle = await createCalle({ numAparcamientos: 4, coches: parked.map((c) => c._id) });
    const cars = await Promise.all([1, 2, 3, 4].map((n) => Cars.create({ modelo: `N${n}`, matricula: "1234ABC", owner: user._id })));

    const responses = await Promise.all(
      cars.map((car) => api().post(`/api/calle/${calle._id}/coches/${car._id}`).set("Authorization", auth))
    );

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    for (const r of responses) expect(r.body).toEqual({ message: "Coche añadido a la calle" });
    expect((await Calles.findById(calle._id)).coches).toHaveLength(7);
  }, 30000);

  // Regression probes from the independent verification of T6.
  it("a server-rejected pull while moving rolls the whole move back", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [car._id] });
    const calleB = await createCalle({ name: "B" });
    const db = mongoose.connection.db;
    // the database itself rejects any write to street A, so the pull fails
    await db.command({ collMod: "calles", validator: { $expr: { $ne: ["$name", "A"] } }, validationLevel: "strict", validationAction: "error" });
    let res;
    try {
      res = await api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth);
    } finally {
      await db.command({ collMod: "calles", validator: {}, validationLevel: "off" });
    }

    expect(res.status).toBe(500);
    expect((await Calles.collection.findOne({ _id: calleA._id })).coches.map(String)).toEqual([car._id.toString()]);
    expect((await Calles.collection.findOne({ _id: calleB._id })).coches).toEqual([]);
    expect((await Cars.collection.findOne({ _id: car._id })).parkVersion).toBeUndefined();
  });

  it("deleting a car while it is being moved never leaves its id on a street", async () => {
    const { user, auth } = await loginAs();
    const calleA = await createCalle({ name: "A" });
    const calleB = await createCalle({ name: "B" });
    for (let i = 0; i < ITERATIONS; i++) {
      const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
      await Calles.updateOne({ _id: calleA._id }, { $set: { coches: [car._id] } });
      const [move, del] = await Promise.all([
        api().post(`/api/calle/${calleB._id}/coches/${car._id}`).set("Authorization", auth),
        api().delete(`/api/car/${car._id}`).set("Authorization", auth),
      ]);
      expect(del.status).toBe(200);
      expect([200, 404]).toContain(move.status);
      expect(await streetsWith(car._id)).toEqual([]);
    }
  }, 30000);

  it("a move and a new park racing for the last space both succeed (S4 fase 1)", async () => {
    const { user, auth } = await loginAs();
    const moving = await Cars.create({ modelo: "M", matricula: "1234ABC", owner: user._id });
    const fresh = await Cars.create({ modelo: "F", matricula: "1234ABC", owner: user._id });
    const calleA = await createCalle({ name: "A", coches: [moving._id] });
    const calleB = await createCalle({ name: "B", numAparcamientos: 1 });

    const res = await Promise.all(
      [moving, fresh].map((c) => api().post(`/api/calle/${calleB._id}/coches/${c._id}`).set("Authorization", auth))
    );

    expect(res.map((r) => r.status)).toEqual([200, 200]);
    const onB = (await Calles.findById(calleB._id)).coches.map(String);
    expect(onB.sort()).toEqual([moving._id.toString(), fresh._id.toString()].sort());
    expect((await Calles.findById(calleA._id)).coches).toEqual([]);
  });
});

async function forgedAdminToken() {
  const { createRequire } = await import("node:module");
  const jwt = createRequire(import.meta.url)("jsonwebtoken");
  return jwt.sign({ _id: unknownId(), role: "admin" }, "not-the-secret", { algorithm: "HS256" });
}

// S7: invalid street data answers 400 (not 500) and stores nothing.
describe("street validation (S7)", () => {
  const NUM_MSG = "El número de aparcamientos debe ser un número entero mayor o igual que 0";

  it.each([
    ["a missing name", { name: undefined }, "El nombre de la calle es obligatorio"],
    ["an empty name", { name: "" }, "El nombre de la calle es obligatorio"],
    ["a missing numAparcamientos", { numAparcamientos: undefined }, "El número de aparcamientos es obligatorio"],
    ["a negative numAparcamientos", { numAparcamientos: -1 }, NUM_MSG],
    ["a non-integer numAparcamientos", { numAparcamientos: 1.5 }, NUM_MSG],
    ["a non-numeric numAparcamientos", { numAparcamientos: "muchos" }, NUM_MSG],
  ])("POST rejects %s with 400 and stores nothing", async (_case, override, errorMessage) => {
    const { auth } = await loginAs({ role: "admin" });
    const res = await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, ...override });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("POST accepts 0 spaces and a numeric string from a form", async () => {
    const { auth } = await loginAs({ role: "admin" });
    await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, numAparcamientos: 0 }).expect(201);
    await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, name: "Alcalá", numAparcamientos: "7" }).expect(201);
    expect((await Calles.find().sort({ name: 1 })).map((c) => c.numAparcamientos)).toEqual([7, 0]);
  });

  it.each([
    ["a negative numAparcamientos", { numAparcamientos: -1 }, NUM_MSG],
    ["a non-integer numAparcamientos", { numAparcamientos: 2.5 }, NUM_MSG],
    ["an empty name", { name: "" }, "El nombre de la calle es obligatorio"],
    ["a null numAparcamientos", { numAparcamientos: null }, "El número de aparcamientos es obligatorio"],
  ])("PATCH rejects %s with 400 and leaves the street unchanged", async (_case, body, errorMessage) => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();
    const before = await Calles.collection.findOne({ _id: calle._id });

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage });
    expect(await Calles.collection.findOne({ _id: calle._id })).toEqual(before);
  });

  it("PATCH leaves the omitted fields unchanged", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ name: "Alcalá" });

    expect(res.status).toBe(200);
    expect(res.body).toBe("todo bien, documento actualizado");
    const stored = await Calles.findById(calle._id);
    expect(stored).toMatchObject({ name: "Alcalá", numAparcamientos: 10 });
    expect([...stored.positionMarker]).toEqual([40.42, -3.7]);
  });
});

describe("street validation with several invalid fields (S7)", () => {
  it("POST joins every message in field order", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const res = await api().post("/api/calle").set("Authorization", auth).send({ positionMarker: [1, 2] });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      errorMessage: "El nombre de la calle es obligatorio. El número de aparcamientos es obligatorio",
    });
    expect(await Calles.countDocuments()).toBe(0);
  });
});

describe("invalid street data (S7)", () => {
  it("PATCH with a valid name and an invalid numAparcamientos changes nothing", async () => {
    const { auth } = await loginAs({ username: "adm", role: "admin" });
    const calle = await Calles.create({ name: "C", numAparcamientos: 3, positionMarker: [1, 2] });

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ name: "NEW", numAparcamientos: -3 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "El número de aparcamientos debe ser un número entero mayor o igual que 0" });
    const after = await Calles.collection.findOne({ _id: calle._id });
    expect([after.name, after.numAparcamientos, after.positionMarker]).toEqual(["C", 3, [1, 2]]);
  });

  // a value of the wrong type in a field without its own message must not echo
  // Mongoose's English "Cast to ..." text (which repeats the client's input)
  it("POST with a wrongly typed positionMarker answers a generic 400 and stores nothing", async () => {
    const { auth } = await loginAs({ username: "adm", role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ name: "P", numAparcamientos: 1, positionMarker: ["abc"] });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("POST with a wrong type and a missing field reports the field and the generic format error", async () => {
    const { auth } = await loginAs({ username: "adm", role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ numAparcamientos: 1, positionMarker: ["abc"] });

    expect(res.status).toBe(400);
    expect(res.body.errorMessage.split(". ").sort()).toEqual(["El nombre de la calle es obligatorio", "Formato de datos no válido"]);
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("PATCH with a wrongly typed positionMarker answers a generic 400 and changes nothing", async () => {
    const { auth } = await loginAs({ username: "adm", role: "admin" });
    const calle = await Calles.create({ name: "C", numAparcamientos: 3, positionMarker: [1, 2] });

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ positionMarker: ["x"] });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect((await Calles.collection.findOne({ _id: calle._id })).positionMarker).toEqual([1, 2]);
  });

  it.each(["post", "delete"])("%s favoritos with a malformed street id answers a generic 400 and changes nothing", async (method) => {
    const { user, auth } = await loginAs();

    const res = await api()[method]("/api/calle/favoritos/not-an-id").set("Authorization", auth);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect((await User.collection.findOne({ _id: user._id })).favoritos).toEqual([]);
  });
});

// A deleted account is rejected by authentication before favoritos can read it.
describe("authentication after account deletion", () => {
  it("GET favoritos with a valid token for a deleted user answers 401", async () => {
    const { user, auth } = await loginAs();
    await User.deleteOne({ _id: user._id });

    const res = await api().get("/api/calle/favoritos").set("Authorization", auth);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
  });
});

// S6 #16 y S7 #18: los ocupados por coches de fuera de la app no superan las plazas.
describe("ocupadosExternos no puede superar las plazas (S6, S7)", () => {
  const EXCESO_MSG = "Los ocupados por coches de fuera de la app no pueden superar las plazas totales.";
  const FORMATO_MSG = "ocupadosExternos debe ser un número entero mayor o igual que 0";
  const raw = (id) => Calles.collection.findOne({ _id: id });

  it.each([[10], ["10"]])("PATCH accepts ocupadosExternos %j equal to the spaces", async (value) => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle();

    await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ ocupadosExternos: value })
      .expect(200, '"todo bien, documento actualizado"');

    expect(await raw(calle._id)).toMatchObject({ numAparcamientos: 10, ocupadosExternos: 10 });
  });

  it.each([
    ["raising ocupadosExternos to spaces + 1", {}, { ocupadosExternos: 11 }],
    ["raising ocupadosExternos above the stored spaces as text", { ocupadosExternos: 2 }, { name: "Alcalá", ocupadosExternos: "11" }],
    ["reducing numAparcamientos below the stored ocupadosExternos", { ocupadosExternos: 5 }, { name: "Alcalá", numAparcamientos: 4 }],
    ["reducing numAparcamientos as text below the stored ocupadosExternos", { ocupadosExternos: 5 }, { numAparcamientos: "4" }],
    ["sending both with ocupadosExternos above numAparcamientos", {}, { numAparcamientos: 3, ocupadosExternos: 4 }],
  ])("PATCH rejects %s with 400 and leaves the street unchanged", async (_case, stored, body) => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle(stored);
    const before = await raw(calle._id);

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: EXCESO_MSG });
    expect(await raw(calle._id)).toEqual(before);
  });

  it("PATCH compares the resulting values: lowering both together is accepted", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle({ ocupadosExternos: 5 });

    await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ numAparcamientos: 3, ocupadosExternos: 3 })
      .expect(200, '"todo bien, documento actualizado"');

    expect(await raw(calle._id)).toMatchObject({ numAparcamientos: 3, ocupadosExternos: 3 });
  });

  it("PATCH applies the rule to a legacy street that only stores numOcupados", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const { insertedId } = await Calles.collection.insertOne({ name: "Legacy", numAparcamientos: 4, numOcupados: 3, coches: [] });
    const before = await raw(insertedId);

    const res = await api().patch(`/api/calle/${insertedId}`).set("Authorization", auth).send({ numAparcamientos: 2 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: EXCESO_MSG });
    expect(await raw(insertedId)).toEqual(before);

    await api().patch(`/api/calle/${insertedId}`).set("Authorization", auth).send({ numAparcamientos: 3 })
      .expect(200, '"todo bien, documento actualizado"');
    const details = await api().get(`/api/calle/${insertedId}`).set("Authorization", auth).expect(200);
    expect(details.body).toMatchObject({ numAparcamientos: 3, ocupadosExternos: 3, numOcupados: 3, numLibres: 0 });
  });

  it("PATCH never counts app cars: a street over capacity with app cars can still be edited", async () => {
    const { user, auth } = await loginAs({ role: "admin" });
    const cars = await Cars.create([
      { modelo: "Ibiza", matricula: "1234ABC", owner: user._id },
      { modelo: "León", matricula: "5678DEF", owner: user._id },
    ]);
    const calle = await createCalle({ numAparcamientos: 2, coches: cars.map((c) => c._id) });

    await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ numAparcamientos: 1, ocupadosExternos: 1 })
      .expect(200, '"todo bien, documento actualizado"');

    const details = await api().get(`/api/calle/${calle._id}`).set("Authorization", auth).expect(200);
    expect(details.body).toMatchObject({ numAparcamientos: 1, ocupadosExternos: 1, numOcupados: 3, numLibres: 0 });
  });

  it("two concurrent PATCHes that are valid alone never leave ocupadosExternos above the spaces", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle({ ocupadosExternos: 0 });
    const path = `/api/calle/${calle._id}`;

    const results = await Promise.all([
      api().patch(path).set("Authorization", auth).send({ ocupadosExternos: 8 }),
      api().patch(path).set("Authorization", auth).send({ numAparcamientos: 5 }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(results.find((r) => r.status === 400).body).toEqual({ errorMessage: EXCESO_MSG });
    const stored = await raw(calle._id);
    expect(stored.ocupadosExternos).toBeLessThanOrEqual(stored.numAparcamientos);
  });

  it("PATCH still answers 404 for an unknown street when ocupadosExternos is above the spaces it would have", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const res = await api().patch(`/api/calle/${unknownId()}`).set("Authorization", auth).send({ numAparcamientos: 1, ocupadosExternos: 2 });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ errorMessage: "Calle no encontrada" });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("PATCH with an invalid numAparcamientos still answers the model message", async () => {
    const { auth } = await loginAs({ role: "admin" });
    const calle = await createCalle({ ocupadosExternos: 2 });
    const before = await raw(calle._id);

    const res = await api().patch(`/api/calle/${calle._id}`).set("Authorization", auth).send({ numAparcamientos: -1 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "El número de aparcamientos debe ser un número entero mayor o igual que 0" });
    expect(await raw(calle._id)).toEqual(before);
  });

  it.each([[3, 3], ["3", 3], [0, 0], [10, 10], ["10", 10]])("POST accepts ocupadosExternos %j and stores %j", async (value, expected) => {
    const { auth } = await loginAs({ role: "admin" });

    await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, ocupadosExternos: value })
      .expect(201, '"todo bien, creada la calle en la DB"');

    const stored = await Calles.collection.findOne({});
    expect(stored).toMatchObject({ name: "Gran Vía", numAparcamientos: 10, ocupadosExternos: expected });
    const details = await api().get(`/api/calle/${stored._id}`).set("Authorization", auth).expect(200);
    expect(details.body).toMatchObject({ ocupadosExternos: expected, numOcupados: expected, numLibres: 10 - expected });
  });

  it("POST compares with a numAparcamientos sent as text", async () => {
    const { auth } = await loginAs({ role: "admin" });
    await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, numAparcamientos: "7", ocupadosExternos: "7" })
      .expect(201);
    const res = await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, name: "Alcalá", numAparcamientos: "7", ocupadosExternos: "8" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: EXCESO_MSG });
    expect((await Calles.find()).map((c) => c.name)).toEqual(["Gran Vía"]);
  });

  it.each([[-1], ["abc"], [1.5], [""], [null], [" "], [true], [[3]], ["1e1"]])("POST rejects ocupadosExternos %j with 400 and stores nothing", async (value) => {
    const { auth } = await loginAs({ role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, ocupadosExternos: value });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: FORMATO_MSG });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it.each([[11], ["11"]])("POST rejects ocupadosExternos %j above the spaces with 400 and stores nothing", async (value) => {
    const { auth } = await loginAs({ role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, ocupadosExternos: value });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: EXCESO_MSG });
    expect(await Calles.countDocuments()).toBe(0);
  });

  it("POST without ocupadosExternos stores the street without the field", async () => {
    const { auth } = await loginAs({ role: "admin" });

    await api().post("/api/calle").set("Authorization", auth).send(newCalleBody).expect(201, '"todo bien, creada la calle en la DB"');

    const stored = await Calles.collection.findOne({});
    expect(stored).not.toHaveProperty("ocupadosExternos");
    expect(stored).toMatchObject({ name: "Gran Vía", numAparcamientos: 10, coches: [], positionMarker: [40.42, -3.7] });
  });

  it("POST with an invalid numAparcamientos and a valid ocupadosExternos answers the model message", async () => {
    const { auth } = await loginAs({ role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ ...newCalleBody, numAparcamientos: -1, ocupadosExternos: 2 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "El número de aparcamientos debe ser un número entero mayor o igual que 0" });
    expect(await Calles.countDocuments()).toBe(0);
  });
});

// S8 #19: la respuesta de GET /favoritos no cambia al quitar el populate sin uso.
describe("GET /api/calle/favoritos response (S8)", () => {
  it("returns exactly the favorite streets, ignoring dangling ids and other streets", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", color: "Rojo", owner: user._id });
    const fav = await createCalle({ ocupadosExternos: 2, coches: [car._id] });
    await createCalle({ name: "Otra" });
    await User.updateOne({ _id: user._id }, { $set: { favoritos: [fav._id, new mongoose.Types.ObjectId()] } });

    const res = await api().get("/api/calle/favoritos").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([{
      _id: String(fav._id),
      name: "Gran Vía",
      numAparcamientos: 10,
      ocupadosExternos: 2,
      positionMarker: [40.42, -3.7],
      coches: [{
        _id: String(car._id), owner: String(user._id), modelo: "Ibiza", color: "Rojo", matricula: "1234ABC",
        createdAt: car.createdAt.toISOString(), updatedAt: car.updatedAt.toISOString(), __v: 0,
      }],
      __v: 0,
      numOcupados: 3,
      numLibres: 7,
    }]);
  });

  it("returns an empty list when the user has no favorites", async () => {
    const { auth } = await loginAs();
    await createCalle();
    await api().get("/api/calle/favoritos").set("Authorization", auth).expect(200, []);
  });
});
