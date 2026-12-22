// TRUST_PROXY parsing in the middleware config (odd/tasks/predespliegue-api.md,
// S2): the number of trusted hops decides which X-Forwarded-For entry is
// req.ip, and anything that is not a non-negative integer stops the start.
import { createRequire } from "node:module";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const express = require("express");
const aplicarConfig = require("../config");

const INVALIDO = "No se puede iniciar el servidor: TRUST_PROXY debe ser el número de proxies de confianza (0, 1, 2…).";
const original = process.env.TRUST_PROXY;

afterEach(() => {
  if (original === undefined) delete process.env.TRUST_PROXY;
  else process.env.TRUST_PROXY = original;
});

function appCon(valor) {
  if (valor === undefined) delete process.env.TRUST_PROXY;
  else process.env.TRUST_PROXY = valor;
  const app = express();
  aplicarConfig(app);
  app.get("/ip", (req, res) => res.json({ ip: req.ip }));
  return app;
}

async function ipCon(valor) {
  const res = await request(appCon(valor)).get("/ip").set("X-Forwarded-For", "1.1.1.1, 2.2.2.2");
  expect(res.status).toBe(200);
  return res.body.ip;
}

describe("req.ip with X-Forwarded-For: 1.1.1.1, 2.2.2.2", () => {
  it.each([["unset", undefined], ['"0"', "0"]])("%s ignores the header and uses the socket address", async (_, valor) => {
    expect(["127.0.0.1", "::ffff:127.0.0.1"]).toContain(await ipCon(valor));
  });

  it.each([["1", "2.2.2.2"], ["2", "1.1.1.1"], ["01", "2.2.2.2"]])("TRUST_PROXY=%s gives %s", async (valor, ip) => {
    expect(await ipCon(valor)).toBe(ip);
  });
});

describe("invalid TRUST_PROXY", () => {
  it.each(["true", "-1", "1.5", "uno", " 1", "1 "])("%j throws before the app is configured", (valor) => {
    let error;
    try {
      appCon(valor);
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe(INVALIDO);
  });
});
