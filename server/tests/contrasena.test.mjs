// S1 (cuenta-y-cabeceras): cambiar la contraseña cierra las demás sesiones.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { api, bcrypt, connected, loginAs, VALID_PASSWORD } from "./helpers.mjs";

const jwt = createRequire(import.meta.url)("jsonwebtoken");

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

const NEW_PASSWORD = "Password2";
const WRONG = { errorMessage: "La contraseña actual no es correcta" };
const EXPIRED = { errorMessage: "Token no valido o no hay token" };

const change = (auth, body) => api().patch("/api/auth/password").set("Authorization", auth).send(body);
const verify = (auth) => api().get("/api/auth/verify").set("Authorization", auth);
const login = (password, username = "user1") => api().post("/api/auth/login").send({ username, password });
const valid = { passwordActual: VALID_PASSWORD, passwordNueva: NEW_PASSWORD };
const expectRes = (res, status, body) => {
  expect(res.status).toBe(status);
  expect(res.body).toEqual(body);
};
// the cost of the hash does not matter here
const cheapHash = () => vi.spyOn(bcrypt, "genSalt").mockResolvedValue(bcrypt.genSaltSync(4));

describe("PATCH /api/auth/password", () => {
  it("changes the password, returns a new token and closes every other session", async () => {
    const { user, auth } = await loginAs();
    const { auth: neighbour } = await loginAs({ username: "luis" });
    const other = `Bearer ${(await login(VALID_PASSWORD)).body.authToken}`;
    const before = (await verify(auth)).body;

    const res = await change(auth, valid);

    expectRes(res, 200, { authToken: expect.any(String) });
    const fresh = `Bearer ${res.body.authToken}`;
    for (const old of [auth, other]) {
      expectRes(await verify(old), 401, EXPIRED);
      expectRes(await api().get("/api/car").set("Authorization", old), 401, EXPIRED);
    }
    // the answer has the same fields as before: the session version stays in the token
    expectRes(await verify(fresh), 200, { ...before, iat: expect.any(Number), exp: expect.any(Number) });
    expect(before).toEqual({ _id: String(user._id), username: "user1", email: "user1@test.com", role: "user", iat: expect.any(Number), exp: expect.any(Number) });
    expect((await verify(neighbour)).status).toBe(200);

    expectRes(await login(VALID_PASSWORD), 401, { errorMessage: "Credenciales no validas" });
    const again = await login(NEW_PASSWORD);
    expect(again.status).toBe(200);
    expect((await verify(`Bearer ${again.body.authToken}`)).status).toBe(200);

    // a second change also closes the session opened by the first one
    expect((await change(fresh, { passwordActual: NEW_PASSWORD, passwordNueva: "Password3" })).status).toBe(200);
    expectRes(await verify(fresh), 401, EXPIRED);
  });

  it("a token issued before this version is valid until the password changes", async () => {
    const { user } = await loginAs();
    const old = `Bearer ${jwt.sign({ _id: user._id, username: "user1", email: "user1@test.com", role: "user" }, process.env.TOKEN_SECRET, { algorithm: "HS256", expiresIn: "3h" })}`;
    expect((await verify(old)).status).toBe(200);
    expect((await change(old, valid)).status).toBe(200);
    expectRes(await verify(old), 401, EXPIRED);
  });

  const WEAK = "La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número";
  const LONG = "La contraseña es demasiado larga: máximo 72 caracteres (las tildes, la ñ y los emojis ocupan más de uno)";
  it.each([
    ["no body", undefined, "Debe llenar todos los campos"],
    ["a missing current password", { passwordNueva: NEW_PASSWORD }, "Debe llenar todos los campos"],
    ["a missing new password", { passwordActual: VALID_PASSWORD }, "Debe llenar todos los campos"],
    ["a current password that is not text", { ...valid, passwordActual: { $gt: "" } }, "Formato de datos no válido"],
    ["a new password that is not text", { ...valid, passwordNueva: ["Password2"] }, "Formato de datos no válido"],
    ["7 characters", { ...valid, passwordNueva: "Passwo1" }, WEAK],
    ["no upper case", { ...valid, passwordNueva: "password2" }, WEAK],
    ["no lower case", { ...valid, passwordNueva: "PASSWORD2" }, WEAK],
    ["no number", { ...valid, passwordNueva: "Passwords" }, WEAK],
    ["73 bytes", { ...valid, passwordNueva: `Aa1ñ${"x".repeat(68)}` }, LONG],
    ["the same password", { ...valid, passwordNueva: VALID_PASSWORD }, "La contraseña nueva debe ser distinta de la actual"],
  ])("rejects %s with 400, changes nothing and does not count as a failure", async (_case, body, errorMessage) => {
    const { auth } = await loginAs();
    for (let i = 0; i < 11; i++) expectRes(await change(auth, body), 400, { errorMessage });
    expect((await verify(auth)).status).toBe(200);
    expect((await login(VALID_PASSWORD)).status).toBe(200);
  });

  it("accepts a new password of 72 bytes, but not one that bcrypt cannot tell from a longer current one", async () => {
    const { auth } = await loginAs();
    const long = `Aa1ñ${"x".repeat(67)}`;
    const res = await change(auth, { ...valid, passwordNueva: long });
    expect(res.status).toBe(200);
    expectRes(await change(`Bearer ${res.body.authToken}`, { passwordActual: `${long}extra`, passwordNueva: long }), 400, {
      errorMessage: "La contraseña nueva debe ser distinta de la actual",
    });
  });

  it("a wrong current password answers 403 and changes nothing", async () => {
    const { auth } = await loginAs();
    expectRes(await change(auth, { ...valid, passwordActual: "Wrong1234" }), 403, WRONG);
    expect((await verify(auth)).status).toBe(200);
    expect((await login(VALID_PASSWORD)).status).toBe(200);
  });

  it("requires a session", async () => {
    expectRes(await api().patch("/api/auth/password").send(valid), 401, EXPIRED);
  });

  it("a login in progress during the change does not leave a valid token", async () => {
    const { auth } = await loginAs();
    const compare = bcrypt.compare;
    let release;
    let started;
    const waiting = new Promise((resolve) => { started = resolve; });
    vi.spyOn(bcrypt, "compare").mockImplementationOnce(async (...args) => {
      const ok = await compare(...args);
      started();
      await new Promise((resolve) => { release = resolve; });
      return ok;
    });
    const pending = login(VALID_PASSWORD).then((res) => res);
    await waiting;
    expect((await change(auth, valid)).status).toBe(200);
    release();

    const res = await pending;
    expect(res.status).toBe(200);
    expectRes(await verify(`Bearer ${res.body.authToken}`), 401, EXPIRED);
  });

  it("only one of several simultaneous changes wins", async () => {
    cheapHash();
    for (let round = 0; round < 5; round++) {
      const username = `user${round}x`;
      const { auth } = await loginAs({ username });
      const passwords = [0, 1, 2, 3].map((i) => `Nueva1234${i}`);
      const responses = await Promise.all(passwords.map((passwordNueva) => change(auth, { ...valid, passwordNueva })));

      expect(responses.map((r) => r.status).sort()).toEqual([200, 401, 401, 401]);
      const winner = responses.findIndex((r) => r.status === 200);
      expect((await verify(`Bearer ${responses[winner].body.authToken}`)).status).toBe(200);
      expect((await login(passwords[winner], username)).status).toBe(200);
    }
  });
});
