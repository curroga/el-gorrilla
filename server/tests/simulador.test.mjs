import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import mongoose from "mongoose";

const require = createRequire(import.meta.url);
const { generarEscenario, resumirEscenario } = require("../scripts/lib/escenario-demo");
const { calcularDisponibilidad, inicioVentanaEventos } = require("../services/disponibilidad");
// Listas de models/Eventos.model.js. Sin importar el modelo: registrarlo en la
// conexión sin abrir haría esperar al afterEach de setup.mjs.
const TIPOS = ["aparcado", "hueco_libre", "huecos_vistos", "habia_sitio", "no_habia_sitio"];
const VALORES_HUECOS = ["ninguno", "pocos", "varios"];

const MATRICULA = /^(?=.*[0-9])[A-Z0-9]{4,10}$/;
const CALLES = ["Feria", "Relator", "San Luis", "Parras", "Castellar", "Bustos Tavera"];
// martes laborable por la mañana, sábado por la noche y domingo de madrugada (Europe/Madrid)
const MOMENTOS = ["2026-12-15T09:40:00.000Z", "2026-12-19T22:30:00.000Z", "2026-03-29T02:10:00.000Z"];
const ESPERADO = {
  Feria: { nivel: "1", tipo: "hueco_avisado" },
  Relator: { nivel: "1b", tipo: "huecos_vistos", valor: "varios" },
  "San Luis": { nivel: "2", tipo: "historico", categoria: "normalmente" },
  Parras: { nivel: "2", tipo: "historico", categoria: "dificil" },
  Castellar: { nivel: "2", tipo: "historico", categoria: "a_veces" },
  "Bustos Tavera": { nivel: "3", tipo: "sin_datos" },
};

describe("generarEscenario", () => {
  it("genera el mismo escenario con la misma semilla y el mismo instante, y otro con otra semilla", () => {
    const ahora = new Date(MOMENTOS[0]);
    const a = generarEscenario({ semilla: 7, ahora });
    expect(generarEscenario({ semilla: 7, ahora })).toEqual(a);
    expect(generarEscenario({ semilla: 8, ahora })).not.toEqual(a);
  });

  it.each(MOMENTOS)("crea datos coherentes entre vecinos, coches, calles y eventos (%s)", (momento) => {
    const ahora = new Date(momento);
    const { usuarios, coches, calles, eventos } = generarEscenario({ semilla: 1, ahora });

    expect(calles.map(c => c.name)).toEqual(CALLES);
    expect(new Set(usuarios.map(u => u.username)).size).toBe(usuarios.length);
    expect(new Set(usuarios.map(u => u.email)).size).toBe(usuarios.length);
    for (const u of usuarios) expect(u.email).toMatch(/@demo\.invalid$/);

    const idsUsuarios = new Set(usuarios.map(u => u._id));
    const porCoche = new Map(coches.map(c => [c._id, c]));
    for (const c of coches) {
      expect(idsUsuarios.has(c.owner)).toBe(true);
      expect(c.matricula).toMatch(MATRICULA);
      expect(c.matriculaNormalizada).toBe(true);
    }
    expect(new Set(coches.map(c => c.matricula)).size).toBe(coches.length);

    // cada coche aparcado está en una sola calle, con su evento aparcado a la misma hora
    const aparcados = calles.flatMap(calle => calle.coches.map(id => ({ calle, coche: porCoche.get(id) })));
    expect(new Set(aparcados.map(a => a.coche._id)).size).toBe(aparcados.length);
    for (const { calle, coche } of aparcados) {
      expect(coche.aparcadoDesde).toBeInstanceOf(Date);
      expect(eventos).toContainEqual(expect.objectContaining({
        calle: calle._id, tipo: "aparcado", usuario: coche.owner, fecha: coche.aparcadoDesde,
      }));
    }
    for (const calle of calles) expect(calle.coches.length).toBeLessThanOrEqual(calle.numAparcamientos);
    const libres = coches.filter(c => !aparcados.some(a => a.coche === c));
    for (const c of libres) expect(c.aparcadoDesde).toBeUndefined();

    const desde = inicioVentanaEventos(ahora).getTime();
    const idsCalles = new Set(calles.map(c => c._id));
    for (const e of eventos) {
      expect(idsCalles.has(e.calle)).toBe(true);
      expect(idsUsuarios.has(e.usuario)).toBe(true);
      expect(TIPOS).toContain(e.tipo);
      expect(e.fecha.getTime()).toBeGreaterThan(desde);
      expect(e.fecha.getTime()).toBeLessThanOrEqual(ahora.getTime());
      if (e.tipo === "huecos_vistos") expect(VALORES_HUECOS).toContain(e.valor);
      else expect(e.valor).toBeUndefined();
    }
  });

  it.each(MOMENTOS)("cubre los niveles 1, 1b, 2 (tres categorías) y 3 con el cálculo real (%s)", (momento) => {
    const ahora = new Date(momento);
    for (const semilla of [1, 2, 3, 42]) {
      const { calles, eventos } = generarEscenario({ semilla, ahora });
      for (const calle of calles) {
        const { disponibilidad } = calcularDisponibilidad(eventos.filter(e => e.calle === calle._id), ahora);
        expect(disponibilidad, `${calle.name}, semilla ${semilla}`).toMatchObject(ESPERADO[calle.name]);
      }
    }
  });

  it("resume cada calle con su disponibilidad y sus coches aparcados", () => {
    const ahora = new Date(MOMENTOS[0]);
    const escenario = generarEscenario({ semilla: 1, ahora });
    const resumen = resumirEscenario(escenario, ahora);
    expect(resumen.map(r => r.name)).toEqual(CALLES);
    for (const r of resumen) {
      const calle = escenario.calles.find(c => c.name === r.name);
      expect(r.aparcados).toBe(calle.coches.length);
      expect(r.disponibilidad).toMatchObject(ESPERADO[r.name]);
    }
  });
});

// Trazados reales de las calles de la demo (odd/tasks/mapa-calles-pintadas.md, S14).
const CALLES_ZONA = {
  macarena: CALLES,
  utrera: ["Molares", "La Palma", "Juan Domínguez", "Coronil", "San Juan Bosco", "Daoiz"],
};
const ZONAS = Object.keys(CALLES_ZONA);
const callesDe = (zona) => generarEscenario({ semilla: 1, ahora: new Date(MOMENTOS[0]), zona }).calles;

// Metros [este, norte] de un punto respecto a otro; sobra precisión para una calle.
const metros = (origen, [lat, lng]) => [
  (lng - origen[1]) * 111195 * Math.cos((origen[0] * Math.PI) / 180), (lat - origen[0]) * 111195,
];
const tramos = (trazado) => trazado.slice(1).map((punto, i) => [trazado[i], punto]);
const largo = (trazado) => tramos(trazado).reduce((suma, [a, b]) => suma + Math.hypot(...metros(a, b)), 0);
const distancia = (punto, trazado) => Math.min(...tramos(trazado).map(([a, b]) => {
  const [[ax, ay], [bx, by]] = [metros(punto, a), metros(punto, b)];
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
  return Math.hypot(ax + t * dx, ay + t * dy);
}));
// un punto cada metro, más o menos
const muestras = (trazado) => tramos(trazado).flatMap(([a, b]) => {
  const n = Math.ceil(Math.hypot(...metros(a, b)));
  return Array.from({ length: n }, (_, i) => [0, 1].map(k => a[k] + ((b[k] - a[k]) * i) / n));
});

describe("trazados de la demo (S14)", () => {
  it.each(ZONAS)("%s: cada trazado sigue la calle junto a su marcador", (zona) => {
    const calles = callesDe(zona);
    // todas las calles de la zona tienen trazado
    expect(calles.filter(c => c.trazado).map(c => c.name)).toEqual(CALLES_ZONA[zona]);
    for (const { name, positionMarker, trazado } of calles) {
      expect(trazado.length, name).toBeGreaterThanOrEqual(2);
      expect(trazado.length, name).toBeLessThanOrEqual(25);
      for (const n of trazado.flat()) expect(n, name).toBe(Number(n.toFixed(6)));
      expect(largo(trazado), name).toBeGreaterThanOrEqual(80);
      expect(largo(trazado), name).toBeLessThanOrEqual(300);
      expect(distancia(positionMarker, trazado), name).toBeLessThanOrEqual(25);
    }
  });

  it("dos calles pueden cruzarse, pero no comparten un tramo", () => {
    const calles = ZONAS.flatMap(callesDe).filter(c => c.trazado);
    expect(calles).toHaveLength(12);
    for (const a of calles) {
      for (const b of calles.filter(c => c !== a)) {
        const juntos = muestras(a.trazado).filter(p => distancia(p, b.trazado) < 5);
        expect(juntos.length, `${a.name} y ${b.name}`).toBeLessThan(20);
      }
    }
  });
});

// setup.mjs siempre apunta a la réplica temporal de este archivo.
const uri = new URL(process.env.MONGODB_URI);
const AHORA_CLI = "2026-12-15T09:40:00.000Z";
// Asíncrono a propósito: mongodb-memory-server lee el log de mongod por una
// tubería de este proceso. Con spawnSync el bucle de eventos queda bloqueado,
// la tubería se llena y mongod se detiene a mitad de la segunda ejecución.
function simular(target, ...args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "--silent", "simulate:demo", "--", ...args], {
      env: { ...process.env, MONGODB_URI: target },
      timeout: 30000,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d) => { stdout += d; });
    child.stderr.setEncoding("utf8").on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

// Cada prueba lanza el comando una o varias veces: no caben en los 5 s por defecto.
describe("npm run simulate:demo", { timeout: 60000 }, () => {
  it("rechaza una base sin sufijo -demo antes de crear colecciones o índices", async () => {
    const target = new URL(uri);
    target.searchParams.set("appName", "cartera-demo");
    const client = await mongoose.mongo.MongoClient.connect(target.href);
    try {
      const result = await simular(target.href);
      expect(await client.db().listCollections().toArray()).toEqual([]);
      expect(result).toEqual({
        status: 1, stdout: "", stderr: "La base de datos de MONGODB_URI debe terminar en -demo.\n",
      });
    } finally {
      await client.close();
    }
  });

  it.each([["--semilla", "uno"], ["--semilla", "1.5"], ["--ahora", "ayer"], ["--otra"], ["--semilla"],
    ["--zona"], ["--zona", "desconocida"], ["--sin-acceso", "si"]])(
    "rechaza argumentos inválidos sin escribir nada (%s %s)",
    async (...args) => {
      const target = new URL(uri);
      target.pathname = "/argumentos-demo";
      const client = await mongoose.mongo.MongoClient.connect(target.href);
      try {
        expect(await simular(target.href, ...args.filter(a => a !== undefined))).toEqual({
          status: 1, stdout: "",
          stderr: "Uso: npm run simulate:demo -- [--semilla <entero>] [--ahora <fecha ISO>] [--zona utrera] [--sin-acceso]\n",
        });
        expect(await client.db().listCollections().toArray()).toEqual([]);
      } finally {
        await client.close();
      }
    },
  );

  it("--zona utrera cambia solo los nombres y marcadores y conserva los perfiles de la Macarena", async () => {
    const target = new URL(uri);
    target.pathname = "/utrera-sim-demo";
    const marcadores = [
      ["Molares", [37.179351, -5.776439]],
      ["La Palma", [37.179058, -5.777256]],
      ["Juan Domínguez", [37.178831, -5.776091]],
      ["Coronil", [37.179449, -5.775287]],
      ["San Juan Bosco", [37.179391, -5.777920]],
      ["Daoiz", [37.178217, -5.778425]],
    ];
    const args = ["--semilla", "42", "--ahora", AHORA_CLI];
    const macarena = new URL(uri);
    macarena.pathname = "/macarena-perfiles-demo";
    const referencia = await simular(macarena.href, ...args);
    expect(referencia.status).toBe(0);
    const stdout = CALLES.reduce((texto, nombre, i) => texto.replace(nombre, marcadores[i][0]), referencia.stdout);
    expect(await simular(target.href, "--zona", "utrera", ...args)).toEqual({ status: 0, stdout, stderr: "" });
    const client = await mongoose.mongo.MongoClient.connect(target.href);
    try {
      const calles = await client.db().collection("calles").find({}, { sort: { _id: 1 } }).toArray();
      expect(calles.map(c => [c.name, c.positionMarker])).toEqual(marcadores);
    } finally {
      await client.close();
    }
  });

  it("crea el escenario, lo repite igual en otra base y se niega a mezclarlo con datos previos", async () => {
    const primera = new URL(uri);
    primera.pathname = "/simulador-a-demo";
    const segunda = new URL(uri);
    segunda.pathname = "/simulador-b-demo";

    const result = await simular(primera.href, "--semilla", "42", "--ahora", AHORA_CLI);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const lineas = result.stdout.trimEnd().split("\n");
    expect(lineas[0]).toMatch(
      /^Simulación creada con semilla 42 para 2026-12-15T09:40:00\.000Z: 40 vecinos, 40 coches, 6 calles y \d+ eventos\.$/,
    );
    expect(lineas[1]).toBe("Contraseña de los vecinos ficticios: Demo1234");
    expect(lineas.slice(2).map(l => l.replace(/ hace \d+ min/, "").replace(/\(\d+ llegadas\)/, "(N llegadas)"))).toEqual([
      "Feria: nivel 1, hueco avisado · 7 coches aparcados",
      "Relator: nivel 1b, huecos vistos (varios) · 4 coches aparcados",
      "San Luis: nivel 2, normalmente hay sitio (N llegadas) · 5 coches aparcados",
      "Parras: nivel 2, difícil (N llegadas) · 2 coches aparcados",
      "Castellar: nivel 2, a veces (N llegadas) · 3 coches aparcados",
      "Bustos Tavera: nivel 3, sin datos · 0 coches aparcados",
    ]);

    expect(await simular(segunda.href, "--semilla", "42", "--ahora", AHORA_CLI)).toEqual(result);
    const leer = async (target) => {
      const client = await mongoose.mongo.MongoClient.connect(target.href);
      try {
        const db = client.db();
        const datos = {};
        for (const nombre of ["users", "cars", "calles", "eventos"]) {
          datos[nombre] = await db.collection(nombre).find({}, { sort: { _id: 1 } }).toArray();
        }
        return datos;
      } finally {
        await client.close();
      }
    };
    const datosA = await leer(primera);
    expect(datosA.users).toHaveLength(40);
    expect(datosA.calles).toHaveLength(6);
    expect(await leer(segunda)).toEqual(datosA);

    // repetir sobre una base con datos no añade nada
    expect(await simular(primera.href, "--semilla", "42", "--ahora", AHORA_CLI)).toEqual({
      status: 1, stdout: "",
      stderr: "La base demo ya tiene datos. Usa una base -demo vacía para no mezclar escenarios.\n",
    });
    expect(await leer(primera)).toEqual(datosA);
  });

  it("publica en GET /api/calle/publico la disponibilidad que resume el script y permite entrar como vecino", async () => {
    const target = new URL(uri);
    target.pathname = "/macarena-sim-demo";
    const result = await simular(target.href, "--semilla", "3");
    expect(result.status).toBe(0);
    const resumen = Object.fromEntries(result.stdout.trimEnd().split("\n").slice(2).map(l => l.split(": ")));

    process.env.MONGODB_URI = target.href;
    const { api, connected } = await import("./helpers.mjs");
    await connected();
    const { body } = await api().get("/api/calle/publico").expect(200);
    expect(body.map(c => c.name).sort()).toEqual([...CALLES].sort());
    for (const calle of body) {
      expect(calle.disponibilidad).toMatchObject(ESPERADO[calle.name]);
      expect(resumen[calle.name]).toMatch(new RegExp(`^nivel ${calle.disponibilidad.nivel},`));
    }

    const login = await api().post("/api/auth/login").send({ username: "vecino01", password: "Demo1234" });
    expect(login.status).toBe(200);
    expect(login.body.authToken).toEqual(expect.any(String));
  });

  // La API ya importada sigue en la base de la prueba anterior, vacía tras cada prueba.
  it.each(ZONAS)("publica en GET /api/calle/publico los trazados de %s (S14)", async (zona) => {
    const target = new URL(uri);
    target.pathname = "/macarena-sim-demo";
    const result = await simular(target.href, "--semilla", "3", ...(zona === "utrera" ? ["--zona", zona] : []));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    process.env.MONGODB_URI = target.href;
    const { api, connected } = await import("./helpers.mjs");
    await connected();
    const { body } = await api().get("/api/calle/publico").expect(200);
    const esperadas = callesDe(zona);
    const porNombre = (calles) => Object.fromEntries(calles.map(c => [c.name, [c.positionMarker, c.trazado]]));
    expect(porNombre(body)).toEqual(porNombre(esperadas));
    // el simulador puede escribir sin pasar por el modelo: se valida lo publicado
    expect(body.map(c => c.name).sort()).toEqual([...CALLES_ZONA[zona]].sort());
    for (const { name, trazado } of body) expect(require("../models/Calles.model").trazadoValido(trazado), name).toBe(true);
  });

  it("--sin-acceso crea los mismos datos, pero los vecinos tienen una contraseña aleatoria que no se muestra", async () => {
    const args = ["--zona", "utrera", "--semilla", "3", "--ahora", AHORA_CLI];
    const conAcceso = new URL(uri);
    conAcceso.pathname = "/con-acceso-demo";
    const sinAcceso = new URL(uri);
    sinAcceso.pathname = "/sin-acceso-demo";
    const referencia = await simular(conAcceso.href, ...args);
    const result = await simular(sinAcceso.href, "--sin-acceso", ...args);
    expect(referencia.status).toBe(0);

    const lineas = (r) => r.stdout.trimEnd().split("\n");
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).not.toContain("Demo1234");
    expect(lineas(result)[1]).toBe("Vecinos ficticios sin acceso: su contraseña es aleatoria y no se muestra.");
    // mismo resumen y mismas calles que sin la opción
    expect(lineas(result)[0]).toBe(lineas(referencia)[0]);
    expect(lineas(result).slice(2)).toEqual(lineas(referencia).slice(2));

    const client = await mongoose.mongo.MongoClient.connect(sinAcceso.href);
    try {
      const usuarios = await client.db().collection("users").find().toArray();
      expect(usuarios).toHaveLength(40);
      const bcrypt = require("bcryptjs");
      for (const { password } of usuarios) {
        expect(password).toMatch(/^\$2[aby]\$10\$/);
        expect(bcrypt.compareSync("Demo1234", password)).toBe(false);
      }
    } finally {
      await client.close();
    }
  });
});
