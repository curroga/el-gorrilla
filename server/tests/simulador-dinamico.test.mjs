// npm run simulate:dinamico: pasos sucesivos de aparcamiento y salida sobre un
// escenario creado antes por simulate:demo (odd/tasks/simulador-dinamico.md).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import mongoose from "mongoose";

const require = createRequire(import.meta.url);
// Sin modelos de Mongoose aquí: registrarlos en la conexión sin abrir haría
// esperar al afterEach de setup.mjs. La base se lee con un MongoClient aparte.
const cargarPaso = () => require("../scripts/lib/paso-dinamico");

const USO = "Uso: npm run simulate:dinamico -- [--zona utrera] [--semilla <entero>] [--pasos <entero>] [--cada <segundos>]\n";
const SIN_ESCENARIO = "La base demo no tiene un escenario del simulador para esta zona. Ejecuta antes npm run simulate:demo.\n";
const MACARENA = ["Feria", "Relator", "San Luis", "Parras", "Castellar", "Bustos Tavera"];
const UTRERA = ["Molares", "La Palma", "Juan Domínguez", "Coronil", "San Juan Bosco", "Daoiz"];
// --ahora antiguo: los avisos del escenario ya han caducado y no hay eventos de los últimos 10 min
const AHORA_DEMO = "2026-12-15T09:40:00.000Z";
const LARGO = 180000;
const PASO = /^Paso (\d+): (vecino\d{2}) (?:aparca en (.+)|sale de (.+) \(hueco libre\))\.$/;
const FINAL = /^Simulación dinámica terminada: (\d+) pasos \((\d+) aparcamientos y (\d+) salidas\)\.$/;

const uri = new URL(process.env.MONGODB_URI);
const base = (nombre) => {
  const target = new URL(uri);
  target.pathname = `/${nombre}`;
  return target.href;
};

// Asíncrono a propósito (ver simular() en simulador.test.mjs): con spawnSync la
// tubería del log de mongod se llena y la réplica se detiene.
// Con `directo`, el script se ejecuta con Node sin pasar por npm. Así las pruebas
// de señales comprueban la parada del simulador sin depender de /bin/sh: bash
// hace exec del comando y le llegan las señales de npm, pero dash (Ubuntu, CI)
// no las reenvía y muere con SIGTERM antes de que el simulador termine.
function ejecutar(script, target, args, { alEscribir, directo } = {}) {
  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    const [comando, argumentos] = directo
      ? [process.execPath, [`scripts/${script.replace(":", "-")}.js`, ...args]]
      : ["npm", ["run", "--silent", script, "--", ...args]];
    const child = spawn(comando, argumentos, {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, MONGODB_URI: target },
      timeout: 150000,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d) => {
      stdout += d;
      alEscribir?.(stdout, child);
    });
    child.stderr.setEncoding("utf8").on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr, ms: Date.now() - inicio }));
  });
}
const demo = (target, ...args) => ejecutar("simulate:demo", target, args);
const dinamico = (target, args, opciones) => ejecutar("simulate:dinamico", target, args, opciones)
  .then(({ ms, ...r }) => (opciones?.conTiempo ? { ...r, ms } : r));

async function crearEscenario(nombre, ...args) {
  const target = base(nombre);
  const r = await demo(target, "--semilla", "42", "--ahora", AHORA_DEMO, ...args);
  expect(r.status, r.stderr).toBe(0);
  return target;
}

async function conCliente(target, fn) {
  const client = await mongoose.mongo.MongoClient.connect(target);
  try {
    return await fn(client.db());
  } finally {
    await client.close();
  }
}

const leer = (target) => conCliente(target, async (db) => {
  const datos = { colecciones: (await db.listCollections().toArray()).map(c => c.name).sort() };
  for (const nombre of ["users", "cars", "calles", "eventos"]) {
    datos[nombre] = await db.collection(nombre).find({}, { sort: { _id: 1 } }).toArray();
  }
  return datos;
});

const lineasDe = (stdout) => stdout.trimEnd().split("\n");
function analizar(stdout) {
  const lineas = lineasDe(stdout);
  const final = lineas.pop().match(FINAL);
  expect(final, stdout).not.toBeNull();
  const pasos = lineas.map((l, i) => {
    const m = l.match(PASO);
    expect(m, l).not.toBeNull();
    expect(Number(m[1])).toBe(i + 1);
    return { vecino: m[2], tipo: m[3] ? "aparcado" : "hueco_libre", calle: m[3] ?? m[4] };
  });
  const [, n, a, s] = final.map(Number);
  expect(n).toBe(pasos.length);
  expect(a).toBe(pasos.filter(p => p.tipo === "aparcado").length);
  expect(s).toBe(pasos.filter(p => p.tipo === "hueco_libre").length);
  return pasos;
}

// Comprueba la base tras los pasos: un evento por paso (del dueño, en orden),
// cada coche en una sola calle con aparcadoDesde igual a su último aparcado,
// ninguna calle por encima de numAparcamientos y nada más modificado.
function comprobarCoherencia(antes, despues, pasos, { desde, hasta, calles }) {
  const id = (v) => String(v);
  expect(despues.users).toEqual(antes.users);
  expect(despues.calles.map(c => c.name)).toEqual(calles);
  expect(despues.eventos.slice(0, antes.eventos.length)).toEqual(antes.eventos);
  const nuevos = despues.eventos.slice(antes.eventos.length).sort((a, b) => a.fecha - b.fecha);
  expect(nuevos).toHaveLength(pasos.length);

  const nombre = new Map(despues.users.map(u => [id(u._id), u.username]));
  const calle = new Map(despues.calles.map(c => [id(c._id), c.name]));
  nuevos.forEach((e, i) => {
    expect(Object.keys(e).sort()).toEqual(["__v", "_id", "calle", "fecha", "fuente", "tipo", "usuario"]);
    expect({ vecino: nombre.get(id(e.usuario)), tipo: e.tipo, calle: calle.get(id(e.calle)), fuente: e.fuente })
      .toEqual({ ...pasos[i], fuente: "vecino" });
    expect(e.fecha.getTime()).toBeGreaterThanOrEqual(desde);
    expect(e.fecha.getTime()).toBeLessThanOrEqual(hasta);
  });

  const enCalle = new Map();
  for (const c of despues.calles) {
    expect(c.coches.length, c.name).toBeLessThanOrEqual(c.numAparcamientos);
    for (const coche of c.coches) {
      expect(enCalle.has(id(coche)), `coche ${coche} en dos calles`).toBe(false);
      enCalle.set(id(coche), c);
    }
  }
  for (const coche of despues.cars) {
    const c = enCalle.get(id(coche._id));
    if (!c) {
      expect(coche.aparcadoDesde).toBeUndefined();
      continue;
    }
    const ultimo = despues.eventos
      .filter(e => id(e.usuario) === id(coche.owner) && e.tipo === "aparcado")
      .sort((a, b) => b.fecha - a.fecha)[0];
    expect(id(ultimo.calle)).toBe(id(c._id));
    expect(coche.aparcadoDesde).toEqual(ultimo.fecha);
  }
  // los coches solo cambian en aparcadoDesde y parkVersion, y solo los que actuaron
  const actuaron = new Set(nuevos.map(e => id(e.usuario)));
  const sinCambios = ({ aparcadoDesde, parkVersion, ...resto }) => resto;
  expect(despues.cars.map(sinCambios)).toEqual(antes.cars.map(sinCambios));
  despues.cars.forEach((coche, i) => {
    if (!actuaron.has(id(coche.owner))) expect(coche).toEqual(antes.cars[i]);
  });
}

describe("elegirPaso (selector puro)", () => {
  const calles = [
    { id: "c1", name: "Uno", numAparcamientos: 2, coches: ["a", "b"] },
    { id: "c2", name: "Dos", numAparcamientos: 3, coches: [] },
  ];
  const coches = ["a", "b", "c", "d"].map(id => ({ id, owner: `u-${id}` }));

  it("con la misma semilla y el mismo estado elige la misma secuencia, y otra con otra semilla", () => {
    const { elegirPaso, generador } = cargarPaso();
    const secuencia = (semilla) => {
      const azar = generador(semilla);
      return Array.from({ length: 30 }, () => elegirPaso(azar, { calles, coches, recientes: new Set() }));
    };
    expect(secuencia(3)).toEqual(secuencia(3));
    expect(secuencia(3)).not.toEqual(secuencia(4));
    // el orden en que llegan las calles y los coches no cambia la elección
    const azarA = generador(9);
    const azarB = generador(9);
    for (let i = 0; i < 20; i++) {
      expect(elegirPaso(azarB, { calles: [...calles].reverse(), coches: [...coches].reverse(), recientes: new Set() }))
        .toEqual(elegirPaso(azarA, { calles, coches, recientes: new Set() }));
    }
  });

  it("aparca solo coches sin aparcar en calles con sitio y saca solo coches aparcados", () => {
    const { elegirPaso, generador } = cargarPaso();
    const azar = generador(1);
    const vistos = new Set();
    for (let i = 0; i < 200; i++) {
      const paso = elegirPaso(azar, { calles, coches, recientes: new Set() });
      vistos.add(paso.tipo);
      if (paso.tipo === "aparcar") {
        expect(["c", "d"]).toContain(paso.coche);
        expect(paso.calle).toBe("c2"); // Uno está llena
      } else {
        expect(paso.tipo).toBe("salir");
        expect(["a", "b"]).toContain(paso.coche);
        expect(paso.calle).toBe("c1");
      }
    }
    expect(vistos).toEqual(new Set(["aparcar", "salir"]));
  });

  it("no repite un coche reciente si hay otro candidato y lo repite si es el único", () => {
    const { elegirPaso, generador } = cargarPaso();
    const azar = generador(5);
    for (let i = 0; i < 50; i++) {
      expect(elegirPaso(azar, { calles, coches, recientes: new Set(["a", "b", "c"]) }))
        .toEqual({ tipo: "aparcar", coche: "d", calle: "c2" });
    }
    const unico = { calles: [{ id: "c1", name: "Uno", numAparcamientos: 1, coches: ["a"] }], coches: [coches[0]] };
    expect(elegirPaso(azar, { ...unico, recientes: new Set(["a"]) })).toEqual({ tipo: "salir", coche: "a", calle: "c1" });
    expect(elegirPaso(azar, { calles: [], coches: [], recientes: new Set() })).toBeNull();
  });
});

// Cada prueba lanza uno o varios comandos: no caben en los 5 s por defecto.
describe("npm run simulate:dinamico", { timeout: 60000 }, () => {
  it("rechaza una base sin sufijo -demo antes de crear colecciones o índices", async () => {
    const target = new URL(uri);
    target.searchParams.set("appName", "cartera-demo");
    const result = await dinamico(target.href, ["--cada", "0"]);
    await conCliente(target.href, async (db) => expect(await db.listCollections().toArray()).toEqual([]));
    expect(result).toEqual({ status: 1, stdout: "", stderr: "La base de datos de MONGODB_URI debe terminar en -demo.\n" });
  });

  it("rechaza argumentos inválidos o desconocidos sin escribir nada", async () => {
    const target = await crearEscenario("dinamico-argumentos-demo");
    const antes = await leer(target);
    const invalidos = [["--pasos", "0"], ["--pasos", "10001"], ["--pasos", "1.5"], ["--pasos"], ["--cada", "3601"],
      ["--cada", "-1"], ["--cada", "dos"], ["--semilla", "uno"], ["--semilla", "4294967296"], ["--zona", "sevilla"],
      ["--zona"], ["--otra", "1"], ["--ahora", AHORA_DEMO], ["extra"]];
    for (const args of invalidos) {
      expect(await dinamico(target, args), args.join(" ")).toEqual({ status: 1, stdout: "", stderr: USO });
    }
    expect(await leer(target)).toEqual(antes);
  }, LARGO);

  it("exige un escenario del simulador de esa zona y no escribe nada si falta", async () => {
    // base vacía: no crea colecciones
    const vacia = base("dinamico-vacia-demo");
    expect(await dinamico(vacia, ["--cada", "0"])).toEqual({ status: 1, stdout: "", stderr: SIN_ESCENARIO });
    expect((await leer(vacia)).colecciones).toEqual([]);

    // solo las calles de seed:demo, sin vecinos del simulador
    const seed = base("dinamico-seed-demo");
    expect((await ejecutar("seed:demo", seed, [])).status).toBe(0);
    const antesSeed = await leer(seed);
    expect(await dinamico(seed, ["--cada", "0"])).toEqual({ status: 1, stdout: "", stderr: SIN_ESCENARIO });
    expect(await leer(seed)).toEqual(antesSeed);

    // calles de seed:demo con usuarios y coches que no son del simulador
    await conCliente(seed, async (db) => {
      const { insertedId } = await db.collection("users").insertOne({ username: "ajeno", email: "ajeno@test.com", role: "user" });
      await db.collection("cars").insertOne({ modelo: "Seat Ibiza", matricula: "1234BCD", owner: insertedId });
    });
    const antesAjenos = await leer(seed);
    expect(await dinamico(seed, ["--cada", "0"])).toEqual({ status: 1, stdout: "", stderr: SIN_ESCENARIO });
    expect(await leer(seed)).toEqual(antesAjenos);
  }, LARGO);

  it("rechaza una zona que no es la del escenario (Macarena con --zona utrera y al revés) sin escribir nada", async () => {
    const macarena = await crearEscenario("dinamico-zona-macarena-demo");
    const utrera = await crearEscenario("dinamico-zona-utrera-demo", "--zona", "utrera");
    const [antesM, antesU] = [await leer(macarena), await leer(utrera)];
    expect(await dinamico(macarena, ["--zona", "utrera", "--cada", "0"])).toEqual({ status: 1, stdout: "", stderr: SIN_ESCENARIO });
    expect(await dinamico(utrera, ["--cada", "0"])).toEqual({ status: 1, stdout: "", stderr: SIN_ESCENARIO });
    expect(await leer(macarena)).toEqual(antesM);
    expect(await leer(utrera)).toEqual(antesU);
  }, LARGO);

  it("en la Macarena escribe un paso coherente por línea, con el dueño como usuario, y sin esperar con --cada 0", async () => {
    const target = await crearEscenario("dinamico-macarena-demo");
    const antes = await leer(target);
    const desde = Date.now();
    const result = await dinamico(target, ["--semilla", "5", "--pasos", "45", "--cada", "0"], { conTiempo: true });
    const hasta = Date.now();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.ms).toBeLessThan(60000);
    const pasos = analizar(result.stdout);
    expect(pasos).toHaveLength(45);
    for (const p of pasos) expect(MACARENA).toContain(p.calle);
    expect(new Set(pasos.map(p => p.tipo))).toEqual(new Set(["aparcado", "hueco_libre"]));
    // regla de los 10 min: hay 40 coches, así que los 40 primeros pasos son de coches distintos
    expect(new Set(pasos.slice(0, 40).map(p => p.vecino)).size).toBe(40);
    comprobarCoherencia(antes, await leer(target), pasos, { desde, hasta, calles: MACARENA });
  }, LARGO);

  it("en Utrera actúa sobre las calles de Utrera con los mismos invariantes", async () => {
    const target = await crearEscenario("dinamico-utrera-demo", "--zona", "utrera");
    const antes = await leer(target);
    const desde = Date.now();
    const result = await dinamico(target, ["--zona", "utrera", "--pasos", "25", "--cada", "0"]);
    const hasta = Date.now();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const pasos = analizar(result.stdout);
    expect(pasos).toHaveLength(25);
    for (const p of pasos) expect(UTRERA).toContain(p.calle);
    comprobarCoherencia(antes, await leer(target), pasos, { desde, hasta, calles: UTRERA });
  }, LARGO);

  it("repite la misma secuencia con la misma semilla y el mismo escenario en otra base; semilla 1 y 20 pasos por defecto", async () => {
    const [a, b, c] = await Promise.all(["dinamico-det-a-demo", "dinamico-det-b-demo", "dinamico-det-c-demo"]
      .map(n => crearEscenario(n)));
    const ra = await dinamico(a, ["--cada", "0"]);
    const rb = await dinamico(b, ["--semilla", "1", "--pasos", "20", "--cada", "0"]);
    const rc = await dinamico(c, ["--semilla", "2", "--cada", "0"]);
    expect(ra.status).toBe(0);
    expect(analizar(ra.stdout)).toHaveLength(20);
    expect(rb).toEqual(ra);
    expect(rc.status).toBe(0);
    expect(rc.stdout).not.toBe(ra.stdout);

    // mismas acciones en la base: coches, calles y tipos; solo cambian fechas e ids de evento
    const resumen = async (target) => {
      const d = await leer(target);
      const sinFechas = (e) => [String(e.calle), e.tipo, String(e.usuario)];
      return {
        eventos: d.eventos.map(sinFechas),
        calles: d.calles.map(cl => [cl.name, cl.coches.map(String).sort()]),
        aparcados: d.cars.map(car => [String(car._id), car.aparcadoDesde instanceof Date]),
      };
    };
    expect(await resumen(b)).toEqual(await resumen(a));
  }, LARGO);

  it("espera --cada segundos entre pasos, pero no tras el último", async () => {
    const target = await crearEscenario("dinamico-cada-demo");
    const result = await dinamico(target, ["--pasos", "2", "--cada", "1"], { conTiempo: true });
    expect(result.status).toBe(0);
    expect(analizar(result.stdout)).toHaveLength(2);
    expect(result.ms).toBeGreaterThanOrEqual(1000);
  }, LARGO);

  it("SIGTERM durante la espera para entre pasos, imprime la línea final y sale con 0", async () => {
    const target = await crearEscenario("dinamico-sigterm-demo");
    const antes = await leer(target);
    const desde = Date.now();
    let enviado = false;
    const result = await dinamico(target, ["--pasos", "3", "--cada", "3600"], {
      conTiempo: true,
      directo: true,
      alEscribir: (stdout, child) => {
        if (!enviado && /^Paso 1: /.test(stdout)) {
          enviado = true;
          child.kill("SIGTERM");
        }
      },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.ms).toBeLessThan(60000);
    const pasos = analizar(result.stdout);
    expect(pasos).toHaveLength(1);
    expect(lineasDe(result.stdout)[1]).toMatch(/^Simulación dinámica terminada: 1 pasos \(\d aparcamientos y \d salidas\)\.$/);
    comprobarCoherencia(antes, await leer(target), pasos, { desde, hasta: Date.now(), calles: MACARENA });
  }, LARGO);

  it("SIGINT en plena ejecución sin espera no deja pasos a medias", async () => {
    const target = await crearEscenario("dinamico-sigint-demo");
    const antes = await leer(target);
    const desde = Date.now();
    let enviado = false;
    const result = await dinamico(target, ["--pasos", "10000", "--cada", "0"], {
      directo: true,
      alEscribir: (stdout, child) => {
        if (!enviado && /^Paso 3: /m.test(stdout)) {
          enviado = true;
          child.kill("SIGINT");
        }
      },
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const pasos = analizar(result.stdout);
    expect(pasos.length).toBeGreaterThanOrEqual(3);
    expect(pasos.length).toBeLessThan(10000);
    comprobarCoherencia(antes, await leer(target), pasos, { desde, hasta: Date.now(), calles: MACARENA });
  }, LARGO);

  it("tras una salida, GET /api/calle/publico muestra esa calle con un hueco avisado", async () => {
    const target = await crearEscenario("dinamico-mapa-demo");
    process.env.MONGODB_URI = target;
    const { api, connected } = await import("./helpers.mjs");
    await connected();
    const mapa = async () => Object.fromEntries((await api().get("/api/calle/publico").expect(200)).body
      .map(c => [c.name, c.disponibilidad]));
    // con el --ahora antiguo, los avisos del escenario ya han caducado
    for (const d of Object.values(await mapa())) expect(d.nivel).not.toBe("1");

    // un paso cada vez (semillas distintas) hasta que uno sea una salida
    let salida;
    for (let semilla = 1; !salida && semilla <= 20; semilla++) {
      const result = await dinamico(target, ["--semilla", String(semilla), "--pasos", "1", "--cada", "0"]);
      expect(result.status).toBe(0);
      [salida] = analizar(result.stdout).filter(p => p.tipo === "hueco_libre");
    }
    expect(salida).toBeDefined();
    expect((await mapa())[salida.calle]).toMatchObject({ nivel: "1", tipo: "hueco_avisado" });
  }, LARGO);
});
