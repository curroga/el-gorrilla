// S2 (seguridad-abusos): límite de registros por IP y longitudes máximas al registrarse.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, bcrypt, connected, fromIp, User, VALID_PASSWORD } from "./helpers.mjs";

beforeAll(connected);

let testNumber = 0;
let agent;
beforeEach(() => { agent = fromIp(`127.0.3.${++testNumber}`); });
afterEach(() => vi.restoreAllMocks());

const HOUR = 60 * 60_000;
const BLOCKED = { errorMessage: "Demasiados registros desde esta conexión. Inténtalo de nuevo más tarde." };
const CONFLICT = { errorMessage: "El nombre de usuario o el email ya están en uso." };
const CREATED = "Usuario registrado correctamente";

const signup = (body, from = agent) => api().post("/api/auth/signup").agent(from).send(body);
const user = (i) => ({ username: `robot${i}`, email: `robot${i}@test.com`, password: VALID_PASSWORD });
const expectBlocked = (res) => {
  expect(res.status).toBe(429);
  expect(res.body).toEqual(BLOCKED);
};
// the cost of the hash does not matter here, only how many times it runs
const cheapHash = () => vi.spyOn(bcrypt, "genSalt").mockResolvedValue(bcrypt.genSaltSync(4));

describe("POST /api/auth/signup limit per IP", () => {
  it("accepts 10 attempts per hour (created and 409) and blocks the rest without touching the database", async () => {
    const genSalt = cheapHash();
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);

    // rejected by the format checks: they do not count
    for (let i = 0; i < 3; i++) expect((await signup({ ...user(0), password: "weak" })).status).toBe(400);
    expect((await signup({ ...user(0), username: "   " })).body).toEqual({ errorMessage: "El nombre de usuario es obligatorio" });

    for (let i = 0; i < 8; i++) {
      const res = await signup(user(i));
      expect(res.status).toBe(201);
      expect(res.body).toBe(CREATED);
    }
    for (let i = 0; i < 2; i++) {
      const res = await signup(user(0));
      expect(res.status).toBe(409);
      expect(res.body).toEqual(CONFLICT);
    }

    const lookup = vi.spyOn(User, "findOne");
    genSalt.mockClear();
    expectBlocked(await signup(user(20)));
    expectBlocked(await signup(user(0)));
    expectBlocked(await signup(user(20)).set("X-Forwarded-For", "192.0.2.11"));
    expect(lookup).not.toHaveBeenCalled();
    expect(genSalt).not.toHaveBeenCalled();
    expect(await User.countDocuments()).toBe(8);

    // another IP is not affected, and login of existing accounts neither
    expect((await signup(user(21), fromIp("127.0.4.1"))).status).toBe(201);
    expect((await api().post("/api/auth/login").agent(agent).send({ username: "robot0", password: VALID_PASSWORD })).status).toBe(200);

    // blocked attempts do not extend the wait
    clock.mockReturnValue(start + HOUR - 1);
    expectBlocked(await signup(user(22)));
    clock.mockReturnValue(start + HOUR);
    expect((await signup(user(22))).status).toBe(201);
  });

  it("simultaneous attempts never pass the limit", async () => {
    const genSalt = cheapHash();

    const responses = await Promise.all(Array.from({ length: 25 }, (_, i) => signup(user(i))));

    expect(responses.filter((r) => r.status === 201)).toHaveLength(10);
    responses.filter((r) => r.status !== 201).forEach(expectBlocked);
    expect(genSalt).toHaveBeenCalledTimes(10);
    expect(await User.countDocuments()).toBe(10);
  });
});

describe("POST /api/auth/signup errors that do not count (R4-001)", () => {
  const INTERNAL = { message: "Internal server error. Check the server console" };

  it.each([["findOne"], ["create"]])("an unexpected error (User.%s) frees the attempt", async (method) => {
    cheapHash();
    const failure = vi.spyOn(User, method).mockRejectedValue(new Error("database down"));
    for (let i = 0; i < 11; i++) {
      const res = await signup(user(0));
      expect(res.status).toBe(500);
      expect(res.body).toEqual(INTERNAL);
    }
    failure.mockRestore();

    for (let i = 0; i < 9; i++) expect((await signup(user(i))).status).toBe(201);
    const conflict = await signup(user(0));
    expect(conflict.status).toBe(409);
    expect(conflict.body).toEqual(CONFLICT);
    expectBlocked(await signup(user(20)));
  });

  it("a conflict found only by the unique index also counts", async () => {
    cheapHash();
    expect((await signup(user(0))).status).toBe(201);
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    for (let i = 0; i < 9; i++) {
      const res = await signup(user(0));
      expect(res.status).toBe(409);
      expect(res.body).toEqual(CONFLICT);
    }
    expectBlocked(await signup(user(20)));
  });
});

describe("POST /api/auth/signup maximum lengths", () => {
  const LONG_USERNAME = "El nombre de usuario no puede superar los 30 caracteres";
  const LONG_EMAIL = "El email no puede superar los 254 caracteres";
  const LONG_PASSWORD = "La contraseña es demasiado larga: máximo 72 caracteres (las tildes, la ñ y los emojis ocupan más de uno)";
  const email = (length) => `${"a".repeat(length - "@test.com".length)}@test.com`;

  it.each([
    ["username of 31", { username: "u".repeat(31) }, LONG_USERNAME],
    ["email of 255", { email: email(255) }, LONG_EMAIL],
    ["password of 73 bytes", { password: `Aa1${"x".repeat(70)}` }, LONG_PASSWORD],
    ["password of 72 characters and 73 bytes", { password: `Aa1ñ${"x".repeat(68)}` }, LONG_PASSWORD],
  ])("rejects a %s with 400 and stores nothing", async (_case, override, errorMessage) => {
    const res = await signup({ ...user(1), ...override });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage });
    expect(await User.countDocuments()).toBe(0);
  });

  it.each([
    ["username of 30", { username: "u".repeat(30) }],
    ["username of 30 with spaces around, which are not stored", { username: ` ${"u".repeat(30)} ` }],
    ["email of 254", { email: email(254) }],
    ["password of 72 bytes", { password: `Aa1ñ${"x".repeat(67)}` }],
  ])("accepts a %s and lets it log in", async (_case, override) => {
    const body = { ...user(1), ...override };
    expect((await signup(body)).status).toBe(201);
    const res = await api().post("/api/auth/login").send({ username: body.username, password: body.password });
    expect(res.status).toBe(200);
  });

  it("an existing account above the limits still logs in", async () => {
    const username = "u".repeat(40);
    const password = `Aa1${"x".repeat(90)}`;
    await User.create({ username, email: email(300), password: await bcrypt.hash(password, 4) });
    const res = await api().post("/api/auth/login").send({ username, password });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authToken: expect.any(String) });
  });
});
