// S1 (seguridad-abusos): el registro de errores nunca contiene el cuerpo de la
// petición ni valores enviados, y los errores del lector de cuerpo responden 4xx.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { inspect } from "node:util";
import { api, Calles, Cars, connected, loginAs, User } from "./helpers.mjs";

beforeAll(connected);

const SECRET = "Secreta123";
let logged;

beforeEach(() => {
  logged = [];
  for (const method of ["error", "warn", "log", "info"]) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      // every property is printed, also the hidden ones, to catch any copy of the body
      logged.push(args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: null, showHidden: true }))).join(" "));
    });
  }
});
afterEach(() => vi.restoreAllMocks());

const errorLog = () => logged.filter((line) => line.startsWith("ERROR"));

describe("body reader errors", () => {
  const login = () => api().post("/api/auth/login").set("Content-Type", "application/json");

  it.each([
    ["unquoted value", `{"username":"ana","password":${SECRET}}`],
    ["truncated body", `{"username":"ana","password":"${SECRET}"`],
    ["plain text", SECRET],
  ])("a malformed login (%s) answers 400 and never logs the password", async (_case, body) => {
    const res = await login().send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(errorLog()).toHaveLength(1);
    for (const useful of ["POST", "/api/auth/login", "SyntaxError", "entity.parse.failed"]) expect(errorLog()[0]).toContain(useful);
    expect(logged.join("\n")).not.toMatch(/Secret|ana/);
  });

  it("a too large body answers 413 without logging it", async () => {
    const res = await login().send(JSON.stringify({ username: "ana", password: SECRET.repeat(20_000) }));

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ errorMessage: "Los datos enviados son demasiado grandes" });
    expect(errorLog()[0]).toContain("entity.too.large");
    expect(logged.join("\n")).not.toContain("Secret");
  });

  it("an unsupported charset answers 415 without logging the header value", async () => {
    const res = await api().post("/api/auth/login").set("Content-Type", `application/json; charset=${SECRET}`).send("{}");

    expect(res.status).toBe(415);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(errorLog()[0]).toContain("charset.unsupported");
    expect(logged.join("\n")).not.toMatch(/secreta/i);
  });

  it("a body that cannot be decompressed answers 400", async () => {
    const res = await login().set("Content-Encoding", "gzip").send(`{"password":"${SECRET}"}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(errorLog()[0]).toContain("Z_DATA_ERROR");
    expect(logged.join("\n")).not.toContain("Secret");
  });
});

describe("model errors", () => {
  it("a ValidationError logs the affected fields, not the values", async () => {
    const { auth } = await loginAs({ role: "admin" });

    const res = await api().post("/api/calle").set("Authorization", auth).send({ numAparcamientos: SECRET, positionMarker: [SECRET] });

    expect(res.status).toBe(400);
    for (const useful of ["ValidationError", "numAparcamientos", "positionMarker", "name"]) expect(errorLog()[0]).toContain(useful);
    expect(logged.join("\n")).not.toContain("Secret");
  });

  it("a CastError logs the affected field, not the value", async () => {
    const { user, auth } = await loginAs();
    const car = await Cars.create({ modelo: "Ibiza", matricula: "1234ABC", owner: user._id });

    const res = await api().patch(`/api/car/${car._id}`).set("Authorization", auth).send({ color: { [SECRET]: SECRET } });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    for (const useful of ["PATCH", `/api/car/${car._id}`, "CastError", "color"]) expect(errorLog()[0]).toContain(useful);
    expect(logged.join("\n")).not.toContain("Secret");
  });

  it("a rejected token logs only the kind of error", async () => {
    const res = await api().get("/api/car").set("Authorization", `Bearer ${SECRET}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
    expect(errorLog()[0]).toContain("UnauthorizedError");
    expect(errorLog()[0]).toContain("invalid_token");
    expect(logged.join("\n")).not.toContain("Secret");
  });
});

describe("unexpected errors", () => {
  const INTERNAL = { message: "Internal server error. Check the server console" };

  it("an unhandled E11000 answers 500 and logs code, field and stack without the value", async () => {
    // a real duplicate key error from MongoDB, raised where no route expects it
    await User.create({ username: SECRET, email: `${SECRET}@test.com`, password: "x" });
    const duplicate = await User.create({ username: SECRET, email: "b@test.com", password: "x" }).catch((e) => e);
    expect(duplicate.message).toContain(SECRET);
    vi.spyOn(Calles, "find").mockImplementation(() => { throw duplicate; });

    const res = await api().get("/api/calle/publico");

    expect(res.status).toBe(500);
    expect(res.body).toEqual(INTERNAL);
    for (const useful of ["GET", "/api/calle/publico", "MongoServerError", "11000", "username", "    at "]) expect(errorLog()[0]).toContain(useful);
    expect(logged.join("\n")).not.toContain("Secret");
  });

  it.each([
    ["original", (e) => e],
    ["changed after creation", (e) => { e.message = "otro"; return e; }],
  ])("the stack is kept without the message, even if it imitates stack lines (%s message)", async (_case, change) => {
    const error = change(new TypeError(`bad value ${SECRET}\n    at ${SECRET} (a.js:1:1)\n${SECRET}`));
    vi.spyOn(Calles, "find").mockImplementation(() => { throw error; });

    const res = await api().get("/api/calle/publico");

    expect(res.status).toBe(500);
    expect(res.body).toEqual(INTERNAL);
    expect(errorLog()[0]).toContain("TypeError");
    expect(errorLog()[0]).toContain("registro-errores.test.mjs");
    expect(logged.join("\n")).not.toContain("Secret");
  });

  it("a thrown value that is not an Error is not logged", async () => {
    vi.spyOn(Calles, "find").mockImplementation(() => { throw SECRET; });

    const res = await api().get("/api/calle/publico");

    expect(res.status).toBe(500);
    expect(res.body).toEqual(INTERNAL);
    expect(errorLog()).toHaveLength(1);
    expect(logged.join("\n")).not.toContain("Secret");
  });
});

it("a malformed id still answers 404 (preserved)", async () => {
  const { auth } = await loginAs();
  const res = await api().get("/api/car/not-an-id").set("Authorization", auth);
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ errorMessage: "Recurso no encontrado" });
});
