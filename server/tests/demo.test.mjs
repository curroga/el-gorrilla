import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import mongoose from "mongoose";

// setup.mjs siempre apunta a la réplica temporal de este archivo.
const uri = new URL(process.env.MONGODB_URI);
function seed(target) {
  const { status, stdout, stderr } = spawnSync("npm", ["run", "--silent", "seed:demo"], {
    env: { ...process.env, MONGODB_URI: target },
    encoding: "utf8",
  });
  return { status, stdout, stderr };
}

it("rechaza una base sin sufijo -demo antes de crear colecciones o índices", async () => {
  const target = new URL(uri);
  target.searchParams.set("appName", "cartera-demo");
  const client = await mongoose.mongo.MongoClient.connect(target.href);
  try {
    const result = seed(target.href);
    expect(await client.db().listCollections().toArray()).toEqual([]);
    expect(result).toEqual({
      status: 1, stdout: "", stderr: "La base de datos de MONGODB_URI debe terminar en -demo.\n",
    });
  } finally {
    await client.close();
  }
});

it("publica las seis calles con marcadores y avisos sintéticos en la base demo", async () => {
  const target = new URL(uri);
  target.pathname = "/macarena-demo";
  expect(seed(target.href)).toEqual({
    status: 0, stdout: "Demo creada: 6 calles y 2 avisos.\n", stderr: "",
  });

  process.env.MONGODB_URI = target.href;
  const { api, connected, Calles } = await import("./helpers.mjs");
  await connected();
  const { body } = await api().get("/api/calle/publico").expect(200);
  expect(body.map(c => c.name).sort()).toEqual(["Bustos Tavera", "Castellar", "Feria", "Parras", "Relator", "San Luis"]);
  for (const calle of body) expect(calle.positionMarker).toEqual([expect.any(Number), expect.any(Number)]);
  // las seis llevan su trazado (S14), el mismo que usa el simulador
  const { generarEscenario } = createRequire(import.meta.url)("../scripts/lib/escenario-demo");
  const trazados = Object.fromEntries(generarEscenario({ semilla: 1, ahora: new Date() }).calles.map(c => [c.name, c.trazado]));
  const comun = { _id: expect.anything(), coches: [], __v: 0 };
  expect(await Calles.find().sort({ _id: 1 }).lean()).toEqual([
    ["Feria", [37.3998, -5.9915], 20],
    ["Relator", [37.400426, -5.990247], 12],
    ["San Luis", [37.400366, -5.988586], 18],
    ["Parras", [37.402169, -5.990407], 10],
    ["Castellar", [37.396259, -5.989481], 14],
    ["Bustos Tavera", [37.395293, -5.987952], 8],
  ].map(([name, positionMarker, numAparcamientos]) => (
    { ...comun, name, positionMarker, numAparcamientos, trazado: trazados[name] ?? expect.any(Array) })));
  for (const calle of body) expect(calle.trazado).toEqual(trazados[calle.name]);
  const avisos = Object.fromEntries(body.map(c => [c.name, c.disponibilidad]));
  expect(avisos.Feria).toMatchObject({ nivel: "1", tipo: "hueco_avisado" });
  expect(avisos.Relator).toMatchObject({ nivel: "1b", tipo: "huecos_vistos", valor: "varios" });
});
