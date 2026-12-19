import { createRequire } from "node:module";
import { beforeAll, expect, it, vi } from "vitest";
import request from "supertest";
import { api, bcrypt, connected, User, VALID_PASSWORD } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const express = require("express");
const authRoutes = require("../routes/auth.routes.js");

beforeAll(connected);

it("limits completed credential failures per socket IP for 15 minutes without extending the window", async () => {
  const valid = { username: "local-fixture", password: VALID_PASSWORD };
  const badPassword = { ...valid, password: "WrongFixture1" };
  const unknown = { ...valid, username: "missing-fixture" };
  await User.create({
    username: valid.username,
    email: "login-fixture@example.test",
    password: await bcrypt.hash(valid.password, 4),
  });

  const login = (body, forwarded) => {
    const req = api().post("/api/auth/login").send(body);
    if (forwarded) req.set("X-Forwarded-For", forwarded);
    return req;
  };
  const expectFailure = (res) => {
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Credenciales no validas" });
  };
  const expectSuccess = (res) => {
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authToken: expect.any(String) });
  };
  const expectBlocked = (res) => {
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ errorMessage: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde." });
  };

  const start = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  try {
    for (let i = 0; i < 9; i++) {
      expectFailure(await login(i % 2 === 0 ? badPassword : unknown));
    }

    // With nine failures, one pending validation reserves the last slot.
    let release, started;
    const gate = new Promise((resolve) => { release = resolve; });
    const pending = new Promise((resolve) => { started = resolve; });
    const original = User.findOne.bind(User);
    const lookup = vi.spyOn(User, "findOne").mockImplementationOnce(async (...args) => {
      started();
      await gate;
      return original(...args);
    });
    const first = login(valid).then(expectSuccess);
    try {
      await pending;
      expectBlocked(await login(valid));
      expect(lookup).toHaveBeenCalledTimes(1);
    } finally {
      release();
      lookup.mockRestore();
      await first;
    }

    clock.mockReturnValue(start + 14 * 60_000);
    expectSuccess(await login(valid));
    const malformed = await login({ username: valid.username });
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ errorMessage: "Debe llenar todos los campos" });
    expectFailure(await login(unknown));

    expectBlocked(await login(badPassword));
    clock.mockReturnValue(start + 15 * 60_000 - 1);
    expectBlocked(await login(valid, "192.0.2.11"));

    const otherIp = express();
    otherIp.use((req, _res, next) => {
      Object.defineProperty(req.socket, "remoteAddress", { value: "192.0.2.22" });
      next();
    });
    otherIp.use(express.json(), authRoutes);
    expectSuccess(await request(otherIp).post("/login").send(valid));

    clock.mockReturnValue(start + 15 * 60_000);
    expectFailure(await login(unknown));
    expectSuccess(await login(valid));
  } finally {
    clock.mockRestore();
  }
});
