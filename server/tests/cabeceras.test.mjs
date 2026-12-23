// S4 (cuenta-y-cabeceras): cabeceras de seguridad de la API.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { get } from "node:http";
import { api, app, Calles, connected, loginAs, VALID_PASSWORD } from "./helpers.mjs";

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

const ORIGIN = "http://localhost:3000";
const expectSecure = ({ headers }) => {
  expect(headers).not.toHaveProperty("x-powered-by");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
  expect(headers["referrer-policy"]).toBe("no-referrer");
};

describe("security headers of the API", () => {
  it("are in every kind of response, which keeps its status and CORS headers", async () => {
    vi.spyOn(Calles, "find").mockImplementationOnce(() => { throw new Error("down"); });
    const responses = [
      [500, await api().get("/api/calle/publico").set("Origin", ORIGIN)],
      [200, await api().get("/api/calle/publico").set("Origin", ORIGIN)],
      [401, await api().get("/api/car").set("Origin", ORIGIN)],
      [404, await api().get("/no-existe").set("Origin", ORIGIN)],
      [400, await api().post("/api/auth/login").set("Origin", ORIGIN).set("Content-Type", "application/json").send("{")],
    ];
    for (const [status, res] of responses) {
      expect(res.status).toBe(status);
      expectSecure(res);
      expect(res.headers["access-control-allow-origin"]).toBe(ORIGIN);
      expect(res.headers["content-type"]).toBe("application/json; charset=utf-8");
    }
  });

  it("are in the preflight, which still allows PATCH and DELETE with a token", async () => {
    const res = await api().options("/api/auth/me").set("Origin", ORIGIN)
      .set("Access-Control-Request-Method", "DELETE").set("Access-Control-Request-Headers", "authorization,content-type");
    expect(res.status).toBe(204);
    expectSecure(res);
    expect(res.headers["access-control-allow-origin"]).toBe(ORIGIN);
    expect(res.headers["access-control-allow-methods"]).toBe("GET,HEAD,PUT,PATCH,POST,DELETE");
    expect(res.headers["access-control-allow-headers"]).toBe("authorization,content-type");
  });

  it("/api/auth is never cached, also on errors, and the other routes keep their behaviour", async () => {
    const { auth } = await loginAs();
    for (const res of [
      await api().post("/api/auth/login").send({ username: "user1", password: VALID_PASSWORD }).expect(200),
      await api().get("/api/auth/verify").set("Authorization", auth).expect(200),
      await api().get("/API/Auth/verify").expect(401),
      await api().post("/api/auth/signup").send({}).expect(400),
    ]) expect(res.headers["cache-control"]).toBe("no-store");
    expect((await api().get("/api/calle/publico")).headers).not.toHaveProperty("cache-control");
  });

  it("the live updates (SSE) add them and keep their own headers", async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      const { res, chunk } = await new Promise((resolve, reject) => {
        get({ port: server.address().port, path: "/api/calle/publico/cambios", headers: { Origin: ORIGIN } }, (res) => {
          res.once("data", (data) => resolve({ res, chunk: String(data) }));
        }).on("error", reject);
      });
      expect(res.statusCode).toBe(200);
      expectSecure(res);
      expect(res.headers).toMatchObject({
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
        "access-control-allow-origin": ORIGIN,
      });
      expect(chunk).toBe("retry: 5000\n\n");
      res.destroy();
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
