// Trazado opcional de una calle (odd/tasks/mapa-calles-pintadas.md, S1): lista
// ordenada de 2 a 100 puntos [lat, lng]. Todo se comprueba por HTTP; la calle
// guardada se lee en crudo para ver que un rechazo no cambia nada.
import http from "node:http";
import { createRequire } from "node:module";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { api, app, Calles, Cars, connected, loginAs } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const cambios = require("../services/cambiosPublicos");

beforeAll(connected);
afterEach(() => cambios.cerrarTodo());

const TRAZADO_MSG = "El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos";
const CREADA = "todo bien, creada la calle en la DB";
const EDITADA = "todo bien, documento actualizado";
const TRAZADO = [[37.4, -5.98], [37.401, -5.981], [37.4005, -5.983]];
const OTRO = [[37.2, -5.7], [37.21, -5.71]];
const BASE = { name: "Feria", numAparcamientos: 10, positionMarker: [37.4, -5.98] };

const puntos = (n) => Array.from({ length: n }, (_, i) => [37 + i / 1000, -5 - i / 1000]);
const guardada = (id) => Calles.collection.findOne(id ? { _id: id } : {});
const admin = async () => (await loginAs({ username: "admin1", role: "admin" })).auth;
// JSON.stringify convierte Infinity en null: el cuerpo se envía ya escrito
const enviar = (metodo, ruta, auth, cuerpo) =>
  api()[metodo](ruta).set("Authorization", auth).set("Content-Type", "application/json")
    .send(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo));

const VALIDOS = [
  ["2 puntos", puntos(2)],
  ["100 puntos", puntos(100)],
  ["los límites de latitud y longitud", [[90, 180], [-90, -180]]],
];

const NO_VALIDOS = [
  ["1 punto", puntos(1)],
  ["101 puntos", puntos(101)],
  ["latitud mayor que 90", [[90.01, 0], [0, 0]]],
  ["latitud menor que -90", [[0, 0], [-90.01, 0]]],
  ["longitud mayor que 180", [[0, 180.01], [0, 0]]],
  ["longitud menor que -180", [[0, 0], [0, -180.01]]],
  ["números como texto", [["37.4", "-5.98"], [37.4, -5.98]]],
  ["null dentro de un punto", [[null, 0], [0, 0]]],
  ["un punto con tres valores", [[37.4, -5.98, 1], [37.4, -5.98]]],
  ["un punto con un valor", [[37.4], [37.4, -5.98]]],
  ["puntos que no son listas", [{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }]],
  ["una lista plana", [37.4, -5.98]],
  ["un objeto", { 0: [1, 1], 1: [2, 2] }],
  ["un texto", "37.4,-5.98"],
  ["un texto vacío", ""],
  ["false", false],
];
const INFINITO = '[[1e999,0],[0,0]]';

describe("POST /api/calle con trazado (S1)", () => {
  it.each(VALIDOS)("guarda en orden %s", async (_caso, trazado) => {
    const res = await enviar("post", "/api/calle", await admin(), { ...BASE, trazado });

    expect([res.status, res.body]).toEqual([201, CREADA]);
    expect(await guardada()).toMatchObject({ ...BASE, trazado });
  });

  it.each([["omitido", {}], ["null", { trazado: null }], ["[]", { trazado: [] }]])(
    "%s crea la calle sin trazado, como siempre", async (_caso, extra) => {
      const res = await enviar("post", "/api/calle", await admin(), { ...BASE, ...extra });

      expect([res.status, res.body]).toEqual([201, CREADA]);
      expect(await guardada()).toEqual({ _id: expect.anything(), ...BASE, coches: [], __v: 0 });
    });

  it.each([...NO_VALIDOS.map(([caso, trazado]) => [caso, JSON.stringify(trazado)]), ["un número infinito", INFINITO]])(
    "rechaza %s y no crea nada", async (_caso, json) => {
      const cuerpo = `${JSON.stringify(BASE).slice(0, -1)},"trazado":${json}}`;
      const res = await enviar("post", "/api/calle", await admin(), cuerpo);

      expect([res.status, res.body]).toEqual([400, { errorMessage: TRAZADO_MSG }]);
      expect(await Calles.countDocuments()).toBe(0);
    });
});

describe("PATCH /api/calle/:calleId con trazado (S1)", () => {
  it.each(VALIDOS)("sustituye el trazado por %s y no toca lo demás", async (_caso, trazado) => {
    const calle = await Calles.create({ ...BASE, trazado: TRAZADO });
    const antes = await guardada(calle._id);
    const res = await enviar("patch", `/api/calle/${calle._id}`, await admin(), { trazado });

    expect([res.status, res.body]).toEqual([200, EDITADA]);
    expect(await guardada(calle._id)).toEqual({ ...antes, trazado });
  });

  it("sin trazado conserva el guardado y edita los demás campos", async () => {
    const calle = await Calles.create({ ...BASE, trazado: TRAZADO });
    const antes = await guardada(calle._id);
    const cambiosCalle = { name: "Relator", numAparcamientos: 4, ocupadosExternos: 1, positionMarker: [37.5, -5.9] };
    const res = await enviar("patch", `/api/calle/${calle._id}`, await admin(), cambiosCalle);

    expect([res.status, res.body]).toEqual([200, EDITADA]);
    expect(await guardada(calle._id)).toEqual({ ...antes, ...cambiosCalle, trazado: TRAZADO });
  });

  it.each([["null", null], ["[]", []]])("%s lo borra y aplica los demás campos", async (_caso, trazado) => {
    const calle = await Calles.create({ ...BASE, trazado: TRAZADO });
    const { trazado: _borrado, ...resto } = await guardada(calle._id);
    const auth = await admin();
    const ruta = `/api/calle/${calle._id}`;

    const res = await enviar("patch", ruta, auth, { name: "Relator", trazado });
    expect([res.status, res.body]).toEqual([200, EDITADA]);
    expect(await guardada(calle._id)).toEqual({ ...resto, name: "Relator" });

    // borrar lo que ya no está no es un error
    const otra = await enviar("patch", ruta, auth, { trazado });
    expect([otra.status, otra.body]).toEqual([200, EDITADA]);
    expect(await guardada(calle._id)).toEqual({ ...resto, name: "Relator" });
  });

  it.each([...NO_VALIDOS.map(([caso, trazado]) => [caso, JSON.stringify(trazado)]), ["un número infinito", INFINITO]])(
    "rechaza %s y no cambia nada, tampoco los demás campos", async (_caso, json) => {
      const calle = await Calles.create({ ...BASE, trazado: TRAZADO });
      const antes = await guardada(calle._id);
      const res = await enviar("patch", `/api/calle/${calle._id}`, await admin(), `{"name":"Otra","trazado":${json}}`);

      expect([res.status, res.body]).toEqual([400, { errorMessage: TRAZADO_MSG }]);
      expect(await guardada(calle._id)).toEqual(antes);
    });
});

describe("solo un admin pone el trazado (S1)", () => {
  it("un vecino recibe 403 al crear y al editar, y no cambia nada", async () => {
    const calle = await Calles.create({ ...BASE, trazado: TRAZADO });
    const antes = await guardada(calle._id);
    const { auth } = await loginAs();

    const crear = await enviar("post", "/api/calle", auth, { ...BASE, trazado: OTRO });
    const editar = await enviar("patch", `/api/calle/${calle._id}`, auth, { trazado: OTRO });
    const borrar = await enviar("patch", `/api/calle/${calle._id}`, auth, { trazado: null });

    for (const res of [crear, editar, borrar]) {
      expect([res.status, res.body]).toEqual([403, { errorMessage: "No eres Admin" }]);
    }
    expect(await Calles.countDocuments()).toBe(1);
    expect(await guardada(calle._id)).toEqual(antes);
  });
});

describe("lectura del trazado (S1)", () => {
  it("GET /publico lo devuelve solo en las calles que lo tienen; las demás no cambian ni un byte", async () => {
    const con = await Calles.create({ ...BASE, trazado: TRAZADO });
    const sin = await Calles.create({ ...BASE, name: "Relator" });

    const res = await api().get("/api/calle/publico");

    expect(res.status).toBe(200);
    const comun = (id, name) =>
      `{"_id":"${id}","name":"${name}","positionMarker":[37.4,-5.98],"disponibilidad":{"nivel":"3","tipo":"sin_datos"},"historico":null`;
    expect(res.text).toBe(
      `[${comun(con._id, "Feria")},"trazado":${JSON.stringify(TRAZADO)}},${comun(sin._id, "Relator")}}]`);
  });

  it("lista, ficha y favoritos lo devuelven a un vecino; sin trazado la clave no está", async () => {
    const con = await Calles.create({ ...BASE, trazado: TRAZADO });
    const sin = await Calles.create({ ...BASE, name: "Relator" });
    const { auth } = await loginAs();
    const leer = async (ruta) => (await api().get(ruta).set("Authorization", auth).expect(200)).body;
    for (const { _id } of [con, sin]) await api().post(`/api/calle/favoritos/${_id}`).set("Authorization", auth).expect(200);

    const comun = { ...BASE, coches: [], numOcupados: 0, numLibres: 10, __v: 0 };
    const esperadas = [
      { ...comun, _id: String(con._id), trazado: TRAZADO },
      { ...comun, _id: String(sin._id), name: "Relator" },
    ];
    expect(await leer("/api/calle")).toEqual(esperadas);
    expect(await leer("/api/calle/favoritos")).toEqual(esperadas);
    expect([await leer(`/api/calle/${con._id}`), await leer(`/api/calle/${sin._id}`)]).toEqual(esperadas);
  });
});

describe("calles guardadas antes del trazado (S1)", () => {
  it("se leen, se aparca, se sale, se avisa y se marcan favoritas sin migrar", async () => {
    const { insertedId } = await Calles.collection.insertOne({ ...BASE, coches: [] });
    const { user, auth } = await loginAs();
    const coche = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });
    const ruta = `/api/calle/${insertedId}`;
    const pedir = (metodo, url, cuerpo) => api()[metodo](url).set("Authorization", auth).send(cuerpo);

    await pedir("post", `${ruta}/coches/${coche._id}`).expect(200, { message: "Coche añadido a la calle" });
    await pedir("delete", `${ruta}/coches/${coche._id}`).expect(200, { message: "Coche quitado de la calle" });
    await pedir("post", `${ruta}/eventos`, { tipo: "habia_sitio" }).expect(201);
    await pedir("post", `/api/calle/favoritos/${insertedId}`).expect(200, { message: "Calle añadida a favoritos" });
    const { body } = await pedir("get", ruta).expect(200);

    expect(body).not.toHaveProperty("trazado");
    expect(await guardada(insertedId)).toEqual({ _id: insertedId, ...BASE, coches: [] });
  });
});

describe("aviso en tiempo real al cambiar el trazado (S1)", () => {
  it("poner y borrar el trazado avisan al mapa público como cualquier otra edición", async () => {
    const CAMBIO = "event: cambio\ndata: {}\n\n";
    const calle = await Calles.create(BASE);
    const auth = await admin();
    const servidor = http.createServer(app);
    await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
    try {
      let texto = "";
      await new Promise((resolve, reject) => {
        http.get({ host: "127.0.0.1", port: servidor.address().port, path: "/api/calle/publico/cambios" }, (res) => {
          res.setEncoding("utf8").on("data", (d) => { texto += d; });
          resolve();
        }).on("error", reject);
      });
      await cambios.listo();
      const recibidos = (n) => vi.waitFor(() => expect(texto).toBe("retry: 5000\n\n" + CAMBIO.repeat(n)), 5000);
      await recibidos(0);

      await enviar("patch", `/api/calle/${calle._id}`, auth, { trazado: TRAZADO }).expect(200);
      await recibidos(1);
      await enviar("patch", `/api/calle/${calle._id}`, auth, { trazado: null }).expect(200);
      await recibidos(2);
    } finally {
      cambios.cerrarTodo();
      servidor.closeAllConnections();
      await new Promise((r) => servidor.close(r));
    }
  });
});
