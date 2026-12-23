import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

// Loads server.js in a child process that fails if the app or database is required.
function startWithoutApp(env) {
  return spawnSync(process.execPath, ["-e", `
    const Module = require("node:module");
    const originalRequire = Module.prototype.require;
    Module.prototype.require = function (id) {
      if (id === "./app" || id === "./db") {
        throw new Error("Startup loaded " + id + " before checking the environment");
      }
      return originalRequire.call(this, id);
    };
    require("./server.js");
  `], {
    cwd: new URL("..", import.meta.url),
    env,
    encoding: "utf8",
    timeout: 5000,
  });
}

it.each(["true", "-1", "1.5", "uno"])("exits before loading the app when TRUST_PROXY is %j instead of a hop count", (value) => {
  const { error, status, stdout, stderr } = startWithoutApp({ TOKEN_SECRET: "x".repeat(32), TRUST_PROXY: value });
  expect(error).toBeUndefined();
  expect({ status, stdout, stderr }).toEqual({
    status: 1,
    stdout: "",
    stderr: "No se puede iniciar el servidor: TRUST_PROXY debe ser el número de proxies de confianza (0, 1, 2…).\n",
  });
});

it.each(["", "x".repeat(31), "ñ".repeat(15) + "x"])(
  "rechaza una clave de menos de 32 bytes UTF-8 antes de cargar la aplicación (%j)",
  (clave) => {
    const { error, status, stdout, stderr } = startWithoutApp({ TOKEN_SECRET: clave });
    expect(error).toBeUndefined();
    expect({ status, stdout, stderr }).toEqual({
      status: 1,
      stdout: "",
      stderr: clave === ""
        ? "No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.\n"
        : "No se puede iniciar el servidor: TOKEN_SECRET debe tener al menos 32 bytes en UTF-8.\n",
    });
  }
);

it("acepta 32 bytes UTF-8 aunque sean menos de 32 caracteres", () => {
  const { error, status, stdout, stderr } = startWithoutApp({
    TOKEN_SECRET: "ñ".repeat(16),
    TRUST_PROXY: "true",
  });
  expect(error).toBeUndefined();
  expect({ status, stdout, stderr }).toEqual({
    status: 1,
    stdout: "",
    stderr: "No se puede iniciar el servidor: TRUST_PROXY debe ser el número de proxies de confianza (0, 1, 2…).\n",
  });
});

it("exits before loading the app or database when TOKEN_SECRET is missing", () => {
  const { error, status, stdout, stderr } = startWithoutApp({});

  expect(error).toBeUndefined();
  expect({ status, stdout, stderr }).toEqual({
    status: 1,
    stdout: "",
    stderr: "No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.\n",
  });
});
