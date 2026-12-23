// GET /api/calle/publico/cambios: avisos en tiempo real (SSE) para el mapa
// público (odd/tasks/mapa-tiempo-real.md, S2–S6 y S8). supertest acumula la
// respuesta entera, así que se usa un servidor HTTP real y http.get.
import http from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);

// Toda la prueba usa una base -demo de la réplica temporal: así el proceso
// externo (simulate:demo / simulate:dinamico) escribe en la misma base que lee la app.
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/cambios-demo";
process.env.MONGODB_URI = uri.href;
const { app, connected, loginAs, Calles, Eventos, User, VALID_PASSWORD, api } = await import("./helpers.mjs");
const cambios = require("../services/cambiosPublicos");

const RETRY = "retry: 5000\n\n";
const CAMBIO = "event: cambio\ndata: {}\n\n";
const LATIDO = ": latido\n\n";
const DEMASIADAS = { errorMessage: "Demasiadas conexiones de actualización. Inténtalo más tarde." };
const AHORA_DEMO = "2026-12-15T09:40:00.000Z";

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarA(condicion, ms = 5000, que = "condición") {
  const fin = Date.now() + ms;
  while (!condicion()) {
    if (Date.now() > fin) throw new Error(`Tiempo agotado esperando ${que}`);
    await dormir(10);
  }
}

let servidor;
let puerto;
const abiertos = new Set();

// Abre una suscripción y resuelve al recibir la cabecera. `texto` acumula todo
// lo recibido y `cambios` guarda el instante de cada `event: cambio`.
function suscribir({ localAddress, headers } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port: puerto, path: "/api/calle/publico/cambios", localAddress, headers }, (res) => {
      const cliente = {
        status: res.statusCode, headers: res.headers, texto: "", cambios: [], terminado: false,
        cerrar() {
          req.destroy();
          abiertos.delete(cliente);
        },
      };
      abiertos.add(cliente);
      res.setEncoding("utf8");
      res.on("data", (d) => {
        cliente.texto += d;
        const n = cliente.texto.split(CAMBIO).length - 1;
        while (cliente.cambios.length < n) cliente.cambios.push(Date.now());
      });
      res.on("end", () => { cliente.terminado = true; });
      res.on("error", () => { cliente.terminado = true; });
      resolve(cliente);
    });
    req.on("error", reject);
  });
}

const sinSuscriptores = () => esperarA(() => cambios.estado().suscriptores === 0, 5000, "que se liberen las conexiones");

// Suscribe y espera a que el change stream compartido esté escuchando.
async function suscribirListo(opciones) {
  const cliente = await suscribir(opciones);
  await esperarA(() => cliente.texto.startsWith(RETRY), 5000, "retry");
  await cambios.listo();
  return cliente;
}

async function crearCalle(datos = {}) {
  return Calles.create({ name: "Feria", numAparcamientos: 4, positionMarker: [37.4, -5.98], ...datos });
}

beforeAll(async () => {
  await connected();
  servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  puerto = servidor.address().port;
});

afterEach(async () => {
  for (const cliente of [...abiertos]) cliente.cerrar();
  await sinSuscriptores();
  cambios._configurar();
});

afterAll(async () => {
  cambios.cerrarTodo();
  servidor.closeAllConnections();
  await new Promise((r) => servidor.close(r));
});

describe("S6: importar la app no abre nada", () => {
  it("no hay change stream ni temporizadores hasta el primer suscriptor, ni después del último", async () => {
    expect(cambios.estado()).toEqual({ suscriptores: 0, stream: false, temporizadores: 0 });
    const cliente = await suscribirListo();
    expect(cambios.estado()).toMatchObject({ suscriptores: 1, stream: true });
    expect(cambios.estado().temporizadores).toBeGreaterThan(0);
    cliente.cerrar();
    await sinSuscriptores();
    await esperarA(() => !cambios.estado().stream, 5000, "cierre del stream");
    expect(cambios.estado()).toEqual({ suscriptores: 0, stream: false, temporizadores: 0 });
  });
});

describe("S2: cabeceras, primeros bytes y latido", () => {
  it("responde 200 con las cabeceras SSE, CORS de la API y `retry: 5000` primero", async () => {
    const cliente = await suscribir({ headers: { Origin: "http://localhost:3000" } });
    expect(cliente.status).toBe(200);
    expect(cliente.headers).toMatchObject({
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      "access-control-allow-origin": "http://localhost:3000",
    });
    await esperarA(() => cliente.texto.length >= RETRY.length, 5000, "primeros bytes");
    await dormir(100);
    expect(cliente.texto).toBe(RETRY);
  });

  it("es pública: no pide token y no choca con /:calleId", async () => {
    const cliente = await suscribir();
    expect(cliente.status).toBe(200);
  });

  it("envía el comentario de latido cada 25 s por defecto (aquí acortado)", async () => {
    expect(cambios.CONFIG).toMatchObject({
      latidoMs: 25000, coalescerMs: 1000, esperaInicialMs: 1000, esperaMaximaMs: 30000, maxPorIp: 5, maxTotal: 500,
    });
    cambios._configurar({ latidoMs: 100 });
    const cliente = await suscribir();
    await esperarA(() => cliente.texto.split(LATIDO).length - 1 >= 2, 3000, "dos latidos");
    expect(cliente.texto.startsWith(RETRY + LATIDO)).toBe(true);
    expect(cliente.texto.replaceAll(LATIDO, "")).toBe(RETRY);
  });
});

describe("S3/S4: aviso de cambios", () => {
  it("tras escribir por la API llega exactamente `event: cambio` con `{}` y GET /publico lo refleja", async () => {
    const calle = await crearCalle();
    const { auth } = await loginAs();
    const cliente = await suscribirListo();

    await api().post(`/api/calle/${calle._id}/eventos`).set("Authorization", auth)
      .send({ tipo: "huecos_vistos", valor: "varios" }).expect(201);
    await esperarA(() => cliente.cambios.length === 1, 5000, "cambio");
    await dormir(1200);
    // nada de ids, tipos, fechas ni campos: solo el aviso
    expect(cliente.texto).toBe(RETRY + CAMBIO);
    expect(cliente.texto).not.toContain(String(calle._id));

    const { body } = await api().get("/api/calle/publico").expect(200);
    expect(body).toHaveLength(1);
    expect(Object.keys(body[0]).sort()).toEqual(["_id", "disponibilidad", "historico", "name", "positionMarker"]);
    expect(body[0].disponibilidad).toMatchObject({ nivel: "1b", tipo: "huecos_vistos", valor: "varios" });
  });

  it("avisa de insert, update, replace y delete en calles", async () => {
    const cliente = await suscribirListo();
    const calle = await crearCalle();
    await esperarA(() => cliente.cambios.length === 1, 5000, "insert");
    await dormir(1100);
    await Calles.updateOne({ _id: calle._id }, { $set: { name: "Relator" } });
    await esperarA(() => cliente.cambios.length === 2, 5000, "update");
    await dormir(1100);
    await Calles.collection.replaceOne({ _id: calle._id }, { name: "Parras", numAparcamientos: 2 });
    await esperarA(() => cliente.cambios.length === 3, 5000, "replace");
    await dormir(1100);
    await Calles.deleteOne({ _id: calle._id });
    await esperarA(() => cliente.cambios.length === 4, 5000, "delete");
    expect(cliente.texto).toBe(RETRY + CAMBIO.repeat(4));
  });

  it("avisa al borrar una cuenta que solo tenía avisos", async () => {
    const calle = await crearCalle();
    const { user, auth } = await loginAs();
    await Eventos.create({ calle, tipo: "hueco_libre", usuario: user._id });
    const cliente = await suscribirListo();
    await api().delete("/api/auth/me").set("Authorization", auth).send({ password: VALID_PASSWORD }).expect(200);
    await esperarA(() => cliente.cambios.length >= 1, 3000, "cambio");
    const [publica] = (await api().get("/api/calle/publico").expect(200)).body;
    expect(publica.disponibilidad.nivel).toBe("3");
  });

  it("no avisa de cambios en colecciones que el mapa no usa (usuarios)", async () => {
    const cliente = await suscribirListo();
    await User.create({ username: "otro", email: "otro@test.com", password: "x".repeat(20) });
    await dormir(1200);
    expect(cliente.texto).toBe(RETRY);
  });

  it("agrupa: como mucho un cambio por segundo por suscriptor y el último del intervalo llega al final", async () => {
    const calle = await crearCalle();
    const a = await suscribirListo();
    const b = await suscribirListo();
    for (const name of ["Uno", "Dos", "Tres"]) await Calles.updateOne({ _id: calle._id }, { $set: { name } });
    await esperarA(() => a.cambios.length === 2 && b.cambios.length === 2, 5000, "dos cambios");
    await dormir(1500);
    for (const cliente of [a, b]) {
      expect(cliente.texto).toBe(RETRY + CAMBIO + CAMBIO);
      expect(cliente.cambios[1] - cliente.cambios[0]).toBeGreaterThanOrEqual(950);
    }
  });

  it("si el stream falla, cada suscriptor recibe un cambio y se reabre con espera creciente", async () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(cambios.esperaTras)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
    cambios._configurar({ esperaInicialMs: 50 });
    const a = await suscribirListo();
    const b = await suscribirListo();
    cambios._streamActual().emit("error", new Error("fallo simulado"));
    await esperarA(() => a.cambios.length === 1 && b.cambios.length === 1, 5000, "cambio tras el error");
    await esperarA(() => cambios.estado().stream, 5000, "stream reabierto");
    await cambios.listo();
    await dormir(1100);
    await crearCalle();
    await esperarA(() => a.cambios.length === 2, 5000, "cambio con el stream reabierto");
    expect(a.texto).toBe(RETRY + CAMBIO + CAMBIO);
  });

  // Adaptada a S11: antes el suscriptor nuevo abría el stream en el acto; ahora
  // espera a la reapertura pendiente. Sigue comprobando que no queda ningún huérfano.
  it("un suscriptor nuevo durante la espera de reapertura no deja un change stream huérfano", async () => {
    cambios._configurar({ esperaInicialMs: 400 });
    const a = await suscribirListo();
    cambios._streamActual().emit("error", new Error("fallo simulado"));
    await esperarA(() => !cambios.estado().stream, 5000, "cierre tras el error");
    await esperarA(() => a.cambios.length === 1, 5000, "cambio tras el error");
    // llega otro cliente antes de que venza la espera: no abre el stream antes de tiempo
    const b = await suscribir();
    await esperarA(() => b.texto.startsWith(RETRY), 5000, "retry");
    // dos latidos y una única reapertura pendiente
    expect(cambios.estado()).toEqual({ suscriptores: 2, stream: false, temporizadores: 3 });
    expect(cambios._streamActual()).toBeUndefined();
    await esperarA(() => cambios.estado().stream, 5000, "reapertura");
    await cambios.listo();
    const reabierto = cambios._streamActual();
    expect(reabierto).toBeDefined();
    // también el que llegó durante la espera recibe el aviso de la reapertura
    await esperarA(() => a.cambios.length === 2 && b.cambios.length === 1, 5000, "cambio tras reabrir");
    await dormir(600);
    await cambios.listo();
    // sigue el mismo stream (no se abrió otro encima)
    expect(cambios._streamActual()).toBe(reabierto);
    expect(a.texto).toBe(RETRY + CAMBIO + CAMBIO);
    expect(b.texto).toBe(RETRY + CAMBIO);
    a.cerrar();
    b.cerrar();
    await sinSuscriptores();
    await esperarA(() => reabierto.closed, 2000, "cierre del stream reabierto");
    expect(cambios.estado()).toEqual({ suscriptores: 0, stream: false, temporizadores: 0 });
  });
});

// S11: ningún aviso se pierde al reconectar y la espera solo vuelve a 1 s con un
// stream que de verdad funciona.
describe("S11: reapertura tras un fallo del stream", () => {
  // Simula un fallo y devuelve cuánto tardó en reabrirse (ya escuchando).
  async function fallarYReabrir() {
    const inicio = Date.now();
    cambios._streamActual().emit("error", new Error("fallo simulado"));
    await esperarA(() => !cambios.estado().stream, 5000, "cierre tras el error");
    await esperarA(() => cambios.estado().stream, 10000, "reapertura");
    const ms = Date.now() - inicio;
    await cambios.listo();
    return ms;
  }

  it("lo escrito durante la espera se avisa al reabrir y GET /publico lo refleja", async () => {
    cambios._configurar({ esperaInicialMs: 600 });
    const a = await suscribirListo();
    const b = await suscribirListo();
    cambios._streamActual().emit("error", new Error("fallo simulado"));
    await esperarA(() => a.cambios.length === 1 && b.cambios.length === 1, 5000, "cambio tras el error");
    // se escribe con el stream cerrado, mientras corre la espera
    const calle = await crearCalle({ name: "Durante la espera" });
    await Eventos.create({ calle: calle._id, tipo: "huecos_vistos", valor: "varios" });
    expect(cambios.estado().stream).toBe(false);
    await esperarA(() => cambios.estado().stream, 5000, "reapertura");
    await cambios.listo();
    await esperarA(() => a.cambios.length === 2 && b.cambios.length === 2, 5000, "cambio tras reabrir");
    await dormir(1200);
    // exactamente uno por la reapertura, además del del error
    for (const cliente of [a, b]) expect(cliente.texto).toBe(RETRY + CAMBIO + CAMBIO);
    const { body } = await api().get("/api/calle/publico").expect(200);
    expect(body.find((c) => c.name === "Durante la espera").disponibilidad).toMatchObject({ tipo: "huecos_vistos" });
   }, 15000);

  it("si falla justo tras cada reapertura la espera sigue creciendo y vuelve a 1 s tras 30 s sano (aquí acortado)", async () => {
    expect(cambios.CONFIG.sanoTrasReaperturaMs).toBe(30000);
    cambios._configurar({ esperaInicialMs: 100, sanoTrasReaperturaMs: 1500 });
    await suscribirListo();
    // 100, 200, 400 y 800 ms: escuchar no basta para volver a empezar
    for (const espera of [100, 200, 400, 800]) expect(await fallarYReabrir()).toBeGreaterThanOrEqual(espera - 5);
    // la siguiente sería de 1600 ms; tras el periodo sano vuelve a 100 ms
    await dormir(1700);
    expect(await fallarYReabrir()).toBeLessThan(1000);
  }, 20000);

  it("la espera vuelve a 1 s cuando el stream reabierto entrega un cambio", async () => {
    cambios._configurar({ esperaInicialMs: 100 });
    const a = await suscribirListo();
    for (const espera of [100, 200, 400, 800]) expect(await fallarYReabrir()).toBeGreaterThanOrEqual(espera - 5);
    await dormir(1100);
    const antes = a.cambios.length;
    await crearCalle();
    await esperarA(() => a.cambios.length > antes, 5000, "cambio entregado");
    expect(await fallarYReabrir()).toBeLessThan(1000);
  }, 20000);
});

describe("S5: límites de conexiones", () => {
  const leerJson = (port, localAddress) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: "/api/calle/publico/cambios", localAddress }, (res) => {
      let texto = "";
      res.setEncoding("utf8").on("data", (d) => { texto += d; }).on("end", () => {
        resolve({ status: res.statusCode, type: res.headers["content-type"], body: JSON.parse(texto) });
      });
    }).on("error", reject);
  });

  it("como mucho 5 por IP: la sexta recibe 429 y al cerrar una se libera su hueco", async () => {
    const cinco = [];
    for (let i = 0; i < 5; i++) cinco.push(await suscribir());
    expect(cinco.map((c) => c.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await leerJson(puerto)).toEqual({ status: 429, type: "application/json; charset=utf-8", body: DEMASIADAS });
    // otra IP no está afectada
    expect((await suscribir({ localAddress: "127.0.0.2" })).status).toBe(200);
    expect(cambios.estado().suscriptores).toBe(6);

    cinco[0].cerrar();
    await esperarA(() => cambios.estado().suscriptores === 5, 5000, "hueco liberado");
    expect((await suscribir()).status).toBe(200);
  });

  it("como mucho 500 en total", async () => {
    const ips = Array.from({ length: 100 }, (_, i) => `127.0.${2 + Math.floor(i / 200)}.${(i % 200) + 2}`);
    await Promise.all(ips.flatMap((ip) => Array.from({ length: 5 }, () => suscribir({ localAddress: ip }))));
    expect(cambios.estado().suscriptores).toBe(500);
    expect(await leerJson(puerto, "127.0.9.9")).toEqual({ status: 429, type: "application/json; charset=utf-8", body: DEMASIADAS });
    [...abiertos][0].cerrar();
    await esperarA(() => cambios.estado().suscriptores === 499, 5000, "hueco liberado");
    expect((await suscribir({ localAddress: "127.0.9.9" })).status).toBe(200);
  }, 30000);
});

// Asíncrono a propósito: con spawnSync la tubería del log de mongod se llena.
function ejecutar(script, args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "--silent", script, "--", ...args], { env: process.env, timeout: 50000 });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d) => { stdout += d; });
    child.stderr.setEncoding("utf8").on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("S4/S8: cambios de un proceso externo", { timeout: 60000 }, () => {
  it("simulate:demo y simulate:dinamico avisan y GET /publico refleja la salida", async () => {
    const cliente = await suscribirListo();
    const demo = await ejecutar("simulate:demo", ["--semilla", "42", "--ahora", AHORA_DEMO]);
    expect(demo.status, demo.stderr).toBe(0);
    await esperarA(() => cliente.cambios.length >= 1, 5000, "cambio del escenario");

    let salida;
    for (let semilla = 1; !salida && semilla <= 20; semilla++) {
      await dormir(1100);
      const antes = cliente.cambios.length;
      const paso = await ejecutar("simulate:dinamico", ["--semilla", String(semilla), "--pasos", "1", "--cada", "0"]);
      expect(paso.status, paso.stderr).toBe(0);
      await esperarA(() => cliente.cambios.length > antes, 5000, "cambio del paso dinámico");
      const m = paso.stdout.match(/sale de (.+) \(hueco libre\)\./);
      if (m) salida = m[1];
    }
    expect(salida).toBeDefined();
    expect(cliente.texto.replaceAll(CAMBIO, "")).toBe(RETRY);
    const { body } = await api().get("/api/calle/publico").expect(200);
    expect(body.find((c) => c.name === salida).disponibilidad).toMatchObject({ nivel: "1", tipo: "hueco_avisado" });
  });
});

describe("S6: apagado ordenado", { timeout: 60000 }, () => {
  it("con SIGTERM cierra las respuestas SSE y sale con código 0", async () => {
    const libre = http.createServer();
    await new Promise((r) => libre.listen(0, "127.0.0.1", r));
    const port = libre.address().port;
    await new Promise((r) => libre.close(r));

    const child = spawn(process.execPath, ["server.js"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PORT: String(port) },
    });
    let salidaTexto = "";
    child.stdout.setEncoding("utf8").on("data", (d) => { salidaTexto += d; });
    child.stderr.setEncoding("utf8").on("data", (d) => { salidaTexto += d; });
    const fin = new Promise((r) => child.on("close", (code, signal) => r({ code, signal })));
    try {
      await esperarA(() => salidaTexto.includes("Server listening"), 30000, "arranque");
      const cliente = await new Promise((resolve, reject) => {
        http.get({ host: "127.0.0.1", port, path: "/api/calle/publico/cambios" }, (res) => {
          const c = { status: res.statusCode, texto: "", terminado: false };
          res.setEncoding("utf8").on("data", (d) => { c.texto += d; }).on("end", () => { c.terminado = true; });
          res.on("error", () => { c.terminado = true; });
          resolve(c);
        }).on("error", reject);
      });
      await esperarA(() => cliente.texto.startsWith(RETRY), 5000, "retry");
      const inicio = Date.now();
      child.kill("SIGTERM");
      expect(await fin).toEqual({ code: 0, signal: null });
      expect(Date.now() - inicio).toBeLessThan(5000);
      await esperarA(() => cliente.terminado, 2000, "fin de la respuesta");
    } finally {
      child.kill("SIGKILL");
    }
  });
});
