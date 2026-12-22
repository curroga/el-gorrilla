// Without TRUST_PROXY the app trusts no proxy: X-Forwarded-For is ignored, so
// rotating the header from one socket cannot dodge the per-IP limits
// (odd/tasks/predespliegue-api.md, S2). proxy.test.mjs covers TRUST_PROXY=1.
import http from "node:http";
import { createRequire } from "node:module";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

delete process.env.TRUST_PROXY;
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
  expect(cambios.estado().suscriptores).toBe(0);
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

it("trusts no proxy by default", () => {
  expect(app.get("trust proxy")).toBe(0);
});

it("throttles failed logins per socket even when X-Forwarded-For changes", async () => {
  await User.create({
    username: "default-proxy-fixture",
    email: "default-proxy-fixture@example.test",
    password: await bcrypt.hash(VALID_PASSWORD, 4),
  });
  const login = (password, ip) => api().post("/api/auth/login")
    .set("X-Forwarded-For", ip)
    .send({ username: "default-proxy-fixture", password });

  for (let i = 0; i < 10; i++) {
    const res = await login("WrongFixture1", `10.0.0.${i}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorMessage: "Credenciales no validas" });
  }

  const blocked = await login(VALID_PASSWORD, "10.9.9.9");
  expect(blocked.status).toBe(429);
  expect(blocked.body).toEqual(BLOQUEADO);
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

it("caps live map connections per socket even when X-Forwarded-For changes", async () => {
  const respuestas = [];
  for (let i = 0; i < 6; i++) respuestas.push(await abrir(`10.0.1.${i}`));
  expect(respuestas.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 429]);
  expect(respuestas[5].body).toEqual(DEMASIADAS);
  expect(cambios.estado().suscriptores).toBe(5);
});
