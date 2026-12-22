// Behind a hosting proxy every request arrives from the proxy's socket address.
// With TRUST_PROXY=<hops> the per-IP limits (login throttle and live map
// connections) must key on the real client IP from X-Forwarded-For
// (odd/tasks/predespliegue-api.md, S2). Without TRUST_PROXY the header stays
// ignored: login-throttle.test.mjs covers that default.
import http from "node:http";
import { createRequire } from "node:module";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

process.env.TRUST_PROXY = "1";
const { app, api, bcrypt, connected, User, VALID_PASSWORD } = await import("./helpers.mjs");
const require = createRequire(import.meta.url);
const cambios = require("../services/cambiosPublicos");

const BLOQUEADO = { errorMessage: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde." };
const DEMASIADAS = { errorMessage: "Demasiadas conexiones de actualización. Inténtalo más tarde." };

let server;
let puerto;
const abiertos = new Set();

beforeAll(async () => {
  await connected();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  puerto = server.address().port;
});

afterEach(async () => {
  for (const req of abiertos) req.destroy();
  abiertos.clear();
  const fin = Date.now() + 5000;
  while (cambios.estado().suscriptores > 0 && Date.now() < fin) await new Promise((r) => setTimeout(r, 10));
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

it("throttles failed logins per forwarded client IP, not per proxy socket", async () => {
  await User.create({
    username: "proxy-fixture",
    email: "proxy-fixture@example.test",
    password: await bcrypt.hash(VALID_PASSWORD, 4),
  });
  const login = (password, ip) => api().post("/api/auth/login")
    .set("X-Forwarded-For", ip)
    .send({ username: "proxy-fixture", password });

  for (let i = 0; i < 10; i++) {
    const res = await login("WrongFixture1", "203.0.113.10");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Credenciales no validas" });
  }

  const blocked = await login(VALID_PASSWORD, "203.0.113.10");
  expect(blocked.status).toBe(429);
  expect(blocked.body).toEqual(BLOQUEADO);

  // Another user behind the same proxy socket is not locked out.
  const other = await login(VALID_PASSWORD, "203.0.113.20");
  expect(other.status).toBe(200);
  expect(other.body).toEqual({ authToken: expect.any(String) });
});

function abrir(ip) {
  return new Promise((resolve, reject) => {
    const req = http.get({
      host: "127.0.0.1",
      port: puerto,
      path: "/api/calle/publico/cambios",
      headers: { "X-Forwarded-For": ip },
    }, (res) => {
      if (res.statusCode === 200) {
        res.resume();
        resolve({ status: 200 });
        return;
      }
      let texto = "";
      res.setEncoding("utf8").on("data", (d) => { texto += d; }).on("end", () => {
        resolve({ status: res.statusCode, body: JSON.parse(texto) });
      });
    });
    abiertos.add(req);
    req.on("error", reject);
  });
}

it("caps live map connections per forwarded client IP, not per proxy socket", async () => {
  const cinco = [];
  for (let i = 0; i < 5; i++) cinco.push(await abrir("198.51.100.1"));
  expect(cinco.map((c) => c.status)).toEqual([200, 200, 200, 200, 200]);

  expect(await abrir("198.51.100.1")).toEqual({ status: 429, body: DEMASIADAS });

  // Same proxy socket address, different client: still allowed.
  expect(await abrir("198.51.100.2")).toEqual({ status: 200 });
  expect(cambios.estado().suscriptores).toBe(6);
});
