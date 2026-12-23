// Avisos en tiempo real para el mapa público: GET /api/calle/publico/cambios
// (Server-Sent Events). Un único change stream de MongoDB por proceso, sobre
// `eventos` (insert) y `calles` (insert, update, replace, delete), detecta los
// cambios de la API y también los de procesos externos (simulate:dinamico).
// Cada suscriptor recibe solo `event: cambio` con `data: {}`: ningún dato de los
// documentos; el cliente vuelve a pedir GET /api/calle/publico.
// El stream se abre con el primer suscriptor y se cierra con el último, así que
// importar la app no abre ni stream ni temporizadores.
// Doc: docs/features/calles/disponibilidad.md, ADR 0005.
const mongoose = require("mongoose");
const Calles = require("../models/Calles.model");
const Eventos = require("../models/Eventos.model");

const CONFIG = Object.freeze({
  // comentario para que proxies y navegadores no corten la conexión inactiva
  latidoMs: 25000,
  // como mucho un `cambio` por suscriptor en este intervalo
  coalescerMs: 1000,
  // reapertura del stream tras un error: 1 s, doblando hasta 30 s
  esperaInicialMs: 1000,
  esperaMaximaMs: 30000,
  // la cuenta de fallos vuelve a 0 si el stream reabierto aguanta esto sin fallar
  // (o entrega un cambio); escuchar sin más no basta
  sanoTrasReaperturaMs: 30000,
  // conexiones simultáneas por IP (mismo criterio que loginThrottle) y en total
  maxPorIp: 5,
  maxTotal: 500,
});
let config = CONFIG;

const DEMASIADAS_MSG = "Demasiadas conexiones de actualización. Inténtalo más tarde.";
const RETRY = "retry: 5000\n\n";
const CAMBIO = "event: cambio\ndata: {}\n\n";
const LATIDO = ": latido\n\n";

const suscriptores = new Set();
const porIp = new Map();
// estado del change stream compartido
let stream = null;
let listoPromesa = null;
let reapertura = null;
let fallos = 0;
// cuenta el periodo sano de un stream reabierto
let sano = null;

// IP del cliente según Express: la del socket, salvo que TRUST_PROXY confíe en
// el X-Forwarded-For del proxy del hosting (config/proxy.js).
const ipDe = (req) => req.ip;

// espera antes de reabrir tras el fallo número n (1, 2, …)
const esperaTras = (n) => Math.min(config.esperaInicialMs * 2 ** (n - 1), config.esperaMaximaMs);

function enviarCambio(s) {
  s.timer = null;
  s.ultimo = Date.now();
  s.res.write(CAMBIO);
}

// Agrupa los avisos: si ya se envió uno hace menos de coalescerMs, el siguiente
// se programa para el final del intervalo (nunca se pierde).
function avisar(s) {
  if (s.timer) return;
  const espera = s.ultimo + config.coalescerMs - Date.now();
  if (espera <= 0) enviarCambio(s);
  else s.timer = setTimeout(enviarCambio, espera, s);
}

const avisarATodos = () => suscriptores.forEach(avisar);

const PIPELINE = [
  {
    $match: {
      $or: [
        { "ns.coll": Eventos.collection.collectionName, operationType: { $in: ["insert", "delete"] } },
        { "ns.coll": Calles.collection.collectionName, operationType: { $in: ["insert", "update", "replace", "delete"] } },
      ],
    },
  },
  // solo lo imprescindible: el token de reanudación (_id) y el tipo
  { $project: { operationType: 1 } },
];

function abrirStream() {
  // salvaguarda: nunca dejar una reapertura pendiente que abra otro stream
  // encima de este y lo deje huérfano
  clearTimeout(reapertura);
  reapertura = null;
  const esReapertura = fallos > 0;
  const propio = { cs: null, cerrado: false };
  stream = propio;
  listoPromesa = (async () => {
    await mongoose.connection.asPromise();
    if (stream !== propio) return;
    const cs = mongoose.connection.db.watch(PIPELINE);
    propio.cs = cs;
    // la primera respuesta del aggregate trae el token de reanudación: desde ahí ya escucha
    const iniciado = new Promise((resolve) => {
      cs.once("resumeTokenChanged", () => resolve(true));
      cs.once("error", () => resolve(false));
      cs.once("close", () => resolve(false));
    });
    cs.on("change", () => {
      fallos = 0;
      clearTimeout(sano);
      sano = null;
      avisarATodos();
    });
    cs.on("error", (err) => fallar(propio, err));
    cs.on("close", () => fallar(propio));
    const escuchando = await iniciado;
    if (!escuchando || propio.cerrado || stream !== propio || !esReapertura) return;
    // lo escrito mientras el stream estaba cerrado no llegó por él: un `cambio`
    // a cada suscriptor (agrupado como siempre) para que vuelvan a leer
    avisarATodos();
    if (fallos > 0) {
      sano = setTimeout(() => {
        sano = null;
        fallos = 0;
      }, config.sanoTrasReaperturaMs);
    }
  })().catch((err) => fallar(propio, err));
}

// Un error (o un cierre que no pedimos): un `cambio` a cada suscriptor, por si
// se perdió alguno, y reapertura con espera creciente mientras queden suscriptores.
function fallar(propio, err) {
  if (propio.cerrado || stream !== propio) return;
  if (err) console.error("Error en el change stream de cambios públicos", err);
  cerrarStream();
  avisarATodos();
  if (suscriptores.size > 0) {
    fallos++;
    reapertura = setTimeout(abrirStream, esperaTras(fallos));
  }
}

function cerrarStream() {
  clearTimeout(reapertura);
  reapertura = null;
  clearTimeout(sano);
  sano = null;
  if (stream) {
    stream.cerrado = true;
    stream.cs?.close().catch(() => {});
  }
  stream = null;
  listoPromesa = null;
}

function quitar(s) {
  if (!suscriptores.delete(s)) return;
  clearTimeout(s.timer);
  clearInterval(s.latido);
  const quedan = porIp.get(s.ip) - 1;
  if (quedan === 0) porIp.delete(s.ip);
  else porIp.set(s.ip, quedan);
  if (suscriptores.size === 0) {
    cerrarStream();
    fallos = 0;
  }
}

function suscribir(req, res) {
  const ip = ipDe(req);
  if (suscriptores.size >= config.maxTotal || (porIp.get(ip) ?? 0) >= config.maxPorIp) {
    res.status(429).json({ errorMessage: DEMASIADAS_MSG });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(RETRY);

  const s = { res, ip, ultimo: -Infinity, timer: null, latido: null };
  s.latido = setInterval(() => res.write(LATIDO), config.latidoMs);
  suscriptores.add(s);
  porIp.set(ip, (porIp.get(ip) ?? 0) + 1);
  const alCerrar = () => quitar(s);
  req.on("close", alCerrar);
  res.on("close", alCerrar);

  // con una reapertura pendiente tras un error, se espera a ella (y a su `cambio`)
  if (!stream && !reapertura) abrirStream();
}

// Apagado: termina todas las respuestas SSE y cierra el stream.
function cerrarTodo() {
  for (const s of [...suscriptores]) {
    quitar(s);
    s.res.end();
  }
  cerrarStream();
  fallos = 0;
}

// --- solo para pruebas ---
const estado = () => {
  let temporizadores = (reapertura ? 1 : 0) + (sano ? 1 : 0);
  for (const s of suscriptores) temporizadores += (s.timer ? 1 : 0) + (s.latido ? 1 : 0);
  return { suscriptores: suscriptores.size, stream: Boolean(stream), temporizadores };
};
// resuelve cuando el stream compartido ya escucha (tras el primer aggregate)
const listo = () => listoPromesa ?? Promise.resolve();
const _streamActual = () => stream?.cs;
// cambia los tiempos o límites; sin argumentos vuelve a los valores de CONFIG
const _configurar = (cambiosConfig = {}) => {
  config = { ...CONFIG, ...cambiosConfig };
};

module.exports = { CONFIG, DEMASIADAS_MSG, suscribir, cerrarTodo, esperaTras, estado, listo, _streamActual, _configurar };
