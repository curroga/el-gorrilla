// Deployment readiness (odd/tasks/predespliegue-api.md): `npm start` without
// env/.env (S3), several CORS origins in ORIGIN (S4) and a health check that
// reports MongoDB (S5). The default single origin is covered by cambios.test.mjs.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

process.env.ORIGIN = " https://el-gorrilla.netlify.app/ ,https://deploy-preview-7--el-gorrilla.netlify.app";
const { api, connected, mongoose } = await import("./helpers.mjs");

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

describe("S3: npm start without env/.env", () => {
  // Runs the real start script from package.json against a stub server.js.
  function start(withEnvFile) {
    const dir = mkdtempSync(join(tmpdir(), "start-"));
    try {
      copyFileSync(new URL("../package.json", import.meta.url), join(dir, "package.json"));
      writeFileSync(join(dir, "server.js"),
        "console.log(JSON.stringify({ secret: process.env.TOKEN_SECRET, origin: process.env.ORIGIN ?? null }));\n");
      if (withEnvFile) {
        mkdirSync(join(dir, "env"));
        writeFileSync(join(dir, "env", ".env"), "ORIGIN=https://desde-el-archivo.example\n");
      }
      return spawnSync("npm", ["run", "--silent", "start"], {
        cwd: dir,
        env: { PATH: process.env.PATH, HOME: dir, TOKEN_SECRET: "del-hosting" },
        encoding: "utf8",
        timeout: 20000,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("starts with the host's environment variables when env/.env does not exist", () => {
    const { status, stdout, stderr } = start(false);
    expect({ status, stdout, stderr }).toEqual({
      status: 0,
      stdout: '{"secret":"del-hosting","origin":null}\n',
      // Node's own notice for --env-file-if-exists; it is not an error.
      stderr: "env/.env not found. Continuing without it.\n",
    });
  });

  it("still loads env/.env when it exists", () => {
    const { status, stdout, stderr } = start(true);
    expect({ status, stdout, stderr }).toEqual({
      status: 0,
      stdout: '{"secret":"del-hosting","origin":"https://desde-el-archivo.example"}\n',
      stderr: "",
    });
  });
});

describe("S4: CORS with several origins", () => {
  it.each([
    "https://el-gorrilla.netlify.app",
    "https://deploy-preview-7--el-gorrilla.netlify.app",
  ])("allows %s from the comma-separated ORIGIN list, ignoring spaces and a trailing slash", async (origin) => {
    const res = await api().get("/api/").set("Origin", origin);
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe(origin);
  });

  it("does not allow an origin outside the list", async () => {
    const res = await api().get("/api/").set("Origin", "https://otro.netlify.app");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("does not allow the default localhost origin once ORIGIN is set", async () => {
    const res = await api().get("/api/").set("Origin", "http://localhost:3000");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("S5: GET /api/salud", () => {
  it("answers 200 when MongoDB is connected", async () => {
    const res = await api().get("/api/salud");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ estado: "ok", mongo: "conectado" });
  });

  it("answers 503 when MongoDB is not connected", async () => {
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(0);
    const res = await api().get("/api/salud");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ estado: "error", mongo: "desconectado" });
  });

  it("keeps GET /api/ unchanged", async () => {
    const res = await api().get("/api/");
    expect(res.status).toBe(200);
    expect(res.body).toBe("All good in here");
  });
});
