import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("exits before loading the app or database when TOKEN_SECRET is missing", () => {
  const { error, status, stdout, stderr } = spawnSync(process.execPath, ["-e", `
    const Module = require("node:module");
    const originalRequire = Module.prototype.require;
    Module.prototype.require = function (id) {
      if (id === "./app" || id === "./db") {
        throw new Error("Startup loaded " + id + " before checking TOKEN_SECRET");
      }
      return originalRequire.call(this, id);
    };
    require("./server.js");
  `], {
    cwd: new URL("..", import.meta.url),
    env: {},
    encoding: "utf8",
    timeout: 5000,
  });

  expect(error).toBeUndefined();
  expect({ status, stdout, stderr }).toEqual({
    status: 1,
    stdout: "",
    stderr: "No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.\n",
  });
});
