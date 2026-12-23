import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, bcrypt, connected, fromIp, loginAs, User, VALID_PASSWORD } from "./helpers.mjs";

beforeAll(connected);

// signup accepts 10 attempts per IP and hour: each test uses its own IP
let testNumber = 0;
let agent;
beforeEach(() => { agent = fromIp(`127.0.1.${++testNumber}`); });

// In a signup race every response body is checked: the winner's and each conflict's.
const expectRaceBodies = (responses) => {
  for (const r of responses) {
    expect(r.body).toEqual(r.status === 201 ? "Usuario registrado correctamente" : { errorMessage: "El nombre de usuario o el email ya están en uso." });
  }
};

const signup = (body) => api().post("/api/auth/signup").agent(agent).send(body);
const validUser = {
  username: "maria",
  email: "maria@test.com",
  password: VALID_PASSWORD,
};

describe("GET /api", () => {
  it("answers the health check", async () => {
    const res = await api().get("/api");
    expect(res.status).toBe(200);
    expect(res.body).toBe("All good in here");
  });
});

describe("unknown routes", () => {
  it("return 404 with a message", async () => {
    const res = await api().get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "This route does not exist" });
  });
});

describe("POST /api/auth/signup", () => {
  it("creates the user with a hashed password", async () => {
    const res = await signup(validUser);

    expect(res.status).toBe(201);
    expect(res.body).toBe("Usuario registrado correctamente");
    const stored = await User.findOne({ email: "maria@test.com" });
    expect(stored.username).toBe("maria");
    expect(stored.password).not.toBe(VALID_PASSWORD);
    expect(stored.role).toBe("user");
  });

  it("ignores a role sent by the client", async () => {
    await signup({ ...validUser, role: "admin" });
    const stored = await User.findOne({ email: "maria@test.com" });
    expect(stored.role).toBe("user");
  });

  it.each(["username", "email", "password"])(
    "rejects a missing %s without storing anything",
    async (field) => {
      const res = await signup({ ...validUser, [field]: "" });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ errorMessage: "Debe llenar todos los campos" });
      expect(await User.countDocuments()).toBe(0);
    }
  );

  it.each(["short1A", "nouppercase1", "NoNumberHere"])(
    "rejects the weak password %s",
    async (password) => {
      const res = await signup({ ...validUser, password });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        errorMessage:
          "La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número",
      });
      expect(await User.countDocuments()).toBe(0);
    }
  );

  it.each(["ana@ejemplo.online", "ana@museo.museum"])(
    "accepts %s with a top-level domain longer than 4 letters (S2)",
    async (email) => {
      const res = await signup({ ...validUser, email });
      expect(res.status).toBe(201);
      expect(await User.countDocuments({ email })).toBe(1);
    }
  );

  it.each(["ana@ejemplo.c", "ana@ejemplo"])("still rejects %s (S2)", async (email) => {
    const res = await signup({ ...validUser, email });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Debe escribir el email correctamente" });
    expect(await User.countDocuments()).toBe(0);
  });

  it("rejects a malformed email", async () => {
    const res = await signup({ ...validUser, email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Debe escribir el email correctamente" });
    expect(await User.countDocuments()).toBe(0);
  });

  it.each([
    ["username", { email: "other@test.com" }],
    ["email", { username: "other" }],
  ])("rejects a duplicated %s with 409", async (_field, override) => {
    await signup(validUser);
    const res = await signup({ ...validUser, ...override });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      errorMessage: "El nombre de usuario o el email ya están en uso.",
    });
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    ["username", { username: { $gt: "" } }],
    ["email", { email: { $gt: "" } }],
    ["password", { password: ["Password1"] }],
  ])("rejects a non-string %s with 400 without storing anything", async (_field, override) => {
    await signup(validUser);
    const res = await signup({ ...validUser, username: "other", email: "other@test.com", ...override });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(await User.countDocuments()).toBe(1);
  });
});

describe("POST /api/auth/login", () => {
  it("returns a token for valid credentials", async () => {
    await signup(validUser);
    const res = await api()
      .post("/api/auth/login")
      .send({ username: "maria", password: VALID_PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.authToken).toBe("string");
  });

  it.each([" maria", "maria ", "  maria  "])(
    "trims the username %j like the model before looking it up (S1)",
    async (username) => {
      await signup(validUser);
      const res = await api().post("/api/auth/login").send({ username, password: VALID_PASSWORD });
      expect(res.status).toBe(200);
      expect(typeof res.body.authToken).toBe("string");
    }
  );

  it("still answers 401 for a blank username after trimming (S1)", async () => {
    await signup(validUser);
    const res = await api().post("/api/auth/login").send({ username: "   ", password: VALID_PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Credenciales no validas" });
  });

  it("requires username and password", async () => {
    const res = await api().post("/api/auth/login").send({ username: "maria" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Debe llenar todos los campos" });
  });

  // Cuentas ficticias creadas con bcryptjs 3.0.3 antes de cambiar de biblioteca.
  it.each([
    "$2b$10$zZCRKw7uxhGwoZf2ovoljO/OvZtm.IFCj6cfX2EAM8eIX35ZyLyM6",
    "$2b$12$r7lhvbJ5JbW9Y8w12f1kv.3HfBAQfw0hTRtI2lGqwMtpa.PLCj.x.",
  ])("mantiene el acceso de una cuenta anterior a bcrypt nativo (caso %#)", async (hash) => {
    await User.create({ ...validUser, password: hash });
    const login = (password) => api().post("/api/auth/login").agent(agent).send({ username: validUser.username, password });
    const incorrecta = await login("OtraClave123");
    expect(incorrecta.status).toBe(401);
    expect(incorrecta.body).toEqual({ errorMessage: "Credenciales no validas" });
    const correcta = await login("PruebaFicticia-ñ2026");
    expect(correcta.status).toBe(200);
    expect(correcta.body).toEqual({ authToken: expect.any(String) });
  });

  it.each([12, 10, 4])("rechaza las credenciales con el mismo trabajo bcrypt para un hash real de coste %i", async (coste) => {
    const hash = await bcrypt.hash(VALID_PASSWORD, coste);
    await User.create({ ...validUser, password: hash });
    const login = (username, password) =>
      api().post("/api/auth/login").agent(agent).send({ username, password });
    const comparar = vi.spyOn(bcrypt, "compare");
    try {
      const trabajo = async (username) => {
        comparar.mockClear();
        const res = await login(username, "Wrong1234");
        expect(res.status).toBe(401);
        expect(res.body).toEqual({ errorMessage: "Credenciales no validas" });
        return comparar.mock.calls.map(([, hashComparado]) => {
          expect(hashComparado).toHaveLength(60); // bcrypt omite el cálculo si el formato no es válido
          return hashComparado;
        });
      };
      const conocido = await trabajo("maria");
      const desconocido = await trabajo("ghost");
      expect(conocido).toContain(hash);
      expect(desconocido).not.toContain(hash);
      const costes = (hashes) => hashes.map((valor) => bcrypt.getRounds(valor));
      expect(costes(desconocido)).toEqual(costes(conocido));
      expect(costes(conocido)).toContain(coste);
    } finally {
      comparar.mockRestore();
    }

    const res = await login("maria", VALID_PASSWORD);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authToken: expect.any(String) });
  });

  it.each([
    ["an operator object as username", { username: { $gt: "" }, password: VALID_PASSWORD }],
    ["a regex object as username", { username: { $regex: "." }, password: VALID_PASSWORD }],
    ["an object as password", { username: "maria", password: { $gt: "" } }],
  ])("rejects %s with 400 and returns no token", async (_case, body) => {
    await signup(validUser);
    const res = await api().post("/api/auth/login").send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Formato de datos no válido" });
    expect(res.body.authToken).toBeUndefined();
  });
});

describe("GET /api/auth/verify", () => {
  it("returns the token payload", async () => {
    const { user, auth } = await loginAs({ username: "maria" });
    const res = await api().get("/api/auth/verify").set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      _id: user._id.toString(),
      username: "maria",
      email: "maria@test.com",
      role: "user",
    });
  });

  it("returns the current role on the next request with the same token", async () => {
    const { user, auth } = await loginAs({ role: "admin" });
    const verify = () => api().get("/api/auth/verify").set("Authorization", auth);
    const before = await verify();
    expect(before.status).toBe(200);
    expect(before.body.role).toBe("admin");

    await User.updateOne({ _id: user._id }, { role: "user" });

    const after = await verify();
    expect(after.status).toBe(200);
    expect(after.body).toEqual({ ...before.body, role: "user" });
  });

  it.each([
    ["no token", undefined],
    ["a non-Bearer token", "Basic abc"],
    ["an invalid token", "Bearer not.a.jwt"],
  ])("rejects %s with 401", async (_case, header) => {
    const req = api().get("/api/auth/verify");
    if (header) req.set("Authorization", header);
    const res = await req;
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Token no valido o no hay token" });
  });
});

// S7: username identifies the user at login, so it is required and unique.
describe("username is required and unique (S7)", () => {
  it("rejects a signup without the username field with 400 and stores nothing", async () => {
    const { username, ...withoutUsername } = validUser;
    const res = await signup(withoutUsername);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ errorMessage: "Debe llenar todos los campos" });
    expect(await User.countDocuments()).toBe(0);
  });

  it("two simultaneous signups with the same username: one 201, one 409, one stored user", async () => {
    const [a, b] = await Promise.all([
      signup({ ...validUser, email: "a@test.com" }),
      signup({ ...validUser, email: "b@test.com" }),
    ]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expectRaceBodies([a, b]);
    expect(await User.countDocuments({ username: "maria" })).toBe(1);
    expect(await User.countDocuments()).toBe(1);
  });

  it("the database rejects a second user with the same username", async () => {
    await User.create({ username: "maria", email: "a@test.com", password: "x" });
    await expect(User.create({ username: "maria", email: "b@test.com", password: "x" })).rejects.toMatchObject({ code: 11000 });
    expect(await User.countDocuments()).toBe(1);
  });

  it("the model requires a username", async () => {
    await expect(User.create({ email: "a@test.com", password: "x" })).rejects.toMatchObject({ name: "ValidationError" });
    expect(await User.countDocuments()).toBe(0);
  });
});

// Regression probes from the independent verification of T3.
describe("signup races (S7)", () => {
  const signup = (username, email) =>
    api().post("/api/auth/signup").agent(agent).send({ username, email, password: VALID_PASSWORD });

  it("parallel signups with the same email (any case) store one user, the rest 409", async () => {
    const res = await Promise.all([0, 1, 2, 3, 4].map((i) => signup(`em${i}`, i % 2 ? "Same@a.com" : "same@a.com")));

    expect(res.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expectRaceBodies(res);
    expect(await User.countDocuments({ email: "same@a.com" })).toBe(1);
  });

  it("parallel signups with usernames equal after trim store one user", async () => {
    const res = await Promise.all([signup(" pad", "p1@a.com"), signup("pad", "p2@a.com"), signup("pad ", "p3@a.com")]);

    expect(res.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expectRaceBodies(res);
    expect(await User.countDocuments({ username: "pad" })).toBe(1);
  });
});
