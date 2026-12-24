// Escenario sintético y reproducible para bases -demo.
// Es puro: la misma zona, semilla y fecha producen exactamente los mismos
// vecinos, coches, calles y eventos (identificadores incluidos). No toca la base.
const { calcularDisponibilidad, CONFIG } = require("../../services/disponibilidad");
const { conTrazado } = require("./trazados-demo");

const MINUTO = 60 * 1000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const NUM_VECINOS = 40;
// días completos de histórico; quedan dentro de la ventana de semanasHistorico
const DIAS_HISTORICO = CONFIG.semanasHistorico * 7 - 1;

// Calles de la Macarena, también las de seed:demo. `conSitio` es la proporción de llegadas con sitio
// en cada franja del histórico (null = sin eventos) y `aparcados`, los coches de
// la app aparcados ahora. Las proporciones quedan lejos de los umbrales (0,35 y
// 0,65) para que la categoría no dependa de la semilla.
const CALLES = [
  { name: "Feria", positionMarker: [37.3998, -5.9915], numAparcamientos: 20, aparcados: 7, conSitio: 0.6 },
  { name: "Relator", positionMarker: [37.400426, -5.990247], numAparcamientos: 12, aparcados: 4, conSitio: 0.55 },
  { name: "San Luis", positionMarker: [37.400366, -5.988586], numAparcamientos: 18, aparcados: 5, conSitio: 0.88 },
  { name: "Parras", positionMarker: [37.402169, -5.990407], numAparcamientos: 10, aparcados: 2, conSitio: 0.12 },
  { name: "Castellar", positionMarker: [37.396259, -5.989481], numAparcamientos: 14, aparcados: 3, conSitio: 0.5 },
  { name: "Bustos Tavera", positionMarker: [37.395293, -5.987952], numAparcamientos: 8, aparcados: 0, conSitio: null },
];

// En el mismo orden que los perfiles de CALLES.
const UTRERA = [
  { name: "Molares", positionMarker: [37.179351, -5.776439] },
  { name: "La Palma", positionMarker: [37.179058, -5.777256] },
  { name: "Juan Domínguez", positionMarker: [37.178831, -5.776091] },
  { name: "Coronil", positionMarker: [37.179449, -5.775287] },
  { name: "San Juan Bosco", positionMarker: [37.179391, -5.777920] },
  { name: "Daoiz", positionMarker: [37.178217, -5.778425] },
];

const MODELOS = ["Seat Ibiza", "Renault Clio", "Peugeot 208", "Toyota Yaris", "Volkswagen Polo",
  "Citroën C3", "Dacia Sandero", "Kia Picanto", "Fiat 500", "Opel Corsa"];
const COLORES = ["blanco", "negro", "gris", "rojo", "azul", "plata"];
const LETRAS_MATRICULA = "BCDFGHJKLMNPRSTVWXYZ";

// mulberry32: generador pseudoaleatorio pequeño y determinista
function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const formatoMadrid = new Intl.DateTimeFormat("en-US", {
  timeZone: CONFIG.zonaHoraria, weekday: "short", hour: "2-digit", hourCycle: "h23",
});
// misma franja que usa el cálculo histórico: tipo de día y hora local
function franjaDe(ms) {
  const partes = Object.fromEntries(formatoMadrid.formatToParts(new Date(ms)).map(p => [p.type, p.value]));
  const finde = partes.weekday === "Sat" || partes.weekday === "Sun";
  return `${finde ? "fin_de_semana" : "laborable"}-${Number(partes.hour)}`;
}

// Datos fijos de las seis calles de la zona, en el orden de los perfiles.
function callesDeZona(zona) {
  return (zona === "utrera" ? UTRERA : CALLES).map(({ name, positionMarker }, i) => conTrazado({
    name, positionMarker: [...positionMarker], numAparcamientos: CALLES[i].numAparcamientos,
  }));
}

function generarEscenario({ semilla, ahora, zona }) {
  const azar = generador(semilla);
  const ahoraMs = new Date(ahora).getTime();
  const enteroHasta = (n) => Math.floor(azar() * n);
  const elegir = (lista) => lista[enteroHasta(lista.length)];
  const barajar = (lista) => {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = enteroHasta(i + 1);
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  };
  // ObjectId determinista: segundos de `ahora`, 4 bytes de la semilla y un contador
  const prefijoId = Math.floor(ahoraMs / 1000).toString(16).padStart(8, "0").slice(-8)
    + (semilla >>> 0).toString(16).padStart(8, "0");
  let contador = 0;
  const nuevoId = () => prefijoId + (contador++).toString(16).padStart(8, "0");
  const segundos = (ms) => Math.floor(ms / 1000) * 1000;
  const horaDeAhora = Math.floor(ahoraMs / HORA) * HORA;

  const usuarios = Array.from({ length: NUM_VECINOS }, (_, i) => {
    const nombre = `vecino${String(i + 1).padStart(2, "0")}`;
    return { _id: nuevoId(), username: nombre, email: `${nombre}@demo.invalid`, role: "user" };
  });

  const matriculas = new Set();
  const coches = usuarios.map((u) => {
    let matricula;
    do {
      matricula = String(enteroHasta(10000)).padStart(4, "0")
        + Array.from({ length: 3 }, () => elegir(LETRAS_MATRICULA)).join("");
    } while (matriculas.has(matricula));
    matriculas.add(matricula);
    return { _id: nuevoId(), modelo: elegir(MODELOS), color: elegir(COLORES), matricula,
      matriculaNormalizada: true, owner: u._id };
  });

  const calles = callesDeZona(zona).map(calle => ({ _id: nuevoId(), ...calle, ocupadosExternos: 0, coches: [] }));

  const eventos = [];
  const evento = (calle, tipo, usuario, fecha, valor) =>
    eventos.push({ calle: calle._id, tipo, ...(valor ? { valor } : {}), usuario, fuente: "vecino", fecha: new Date(fecha) });

  // Histórico: de 1 a 2 llegadas de vecinos distintos en cada hora de los días
  // anteriores. En cada franja, una proporción fija `conSitio` encontró sitio.
  CALLES.forEach((perfil, i) => {
    if (perfil.conSitio === null) return;
    const porFranja = new Map();
    for (let h = 24; h <= DIAS_HISTORICO * 24; h++) {
      const inicioHora = horaDeAhora - h * HORA;
      const vecinos = barajar(usuarios).slice(0, 1 + enteroHasta(2));
      for (const vecino of vecinos) {
        const llegada = { usuario: vecino._id, fecha: segundos(inicioHora + azar() * HORA) };
        const franja = franjaDe(llegada.fecha);
        if (!porFranja.has(franja)) porFranja.set(franja, []);
        porFranja.get(franja).push(llegada);
      }
    }
    for (const llegadas of porFranja.values()) {
      const conSitio = Math.round(perfil.conSitio * llegadas.length);
      barajar(llegadas).forEach((llegada, k) => {
        const tipo = k >= conSitio ? "no_habia_sitio" : azar() < 0.7 ? "aparcado" : "habia_sitio";
        evento(calles[i], tipo, llegada.usuario, llegada.fecha);
      });
    }
  });

  // Estado actual: coches aparcados hace entre 1 y 5 horas (nunca en la hora de
  // `ahora`, para no alterar su franja), un hueco avisado en la primera calle y huecos vistos
  // en la segunda, ambos dentro de la ventana de avisos.
  const orden = barajar(usuarios.map((_, i) => i));
  let siguiente = 0;
  CALLES.forEach((perfil, i) => {
    for (let k = 0; k < perfil.aparcados; k++) {
      const coche = coches[orden[siguiente++]];
      const desde = segundos(horaDeAhora - HORA - azar() * 4 * HORA);
      coche.aparcadoDesde = new Date(desde);
      calles[i].coches.push(coche._id);
      evento(calles[i], "aparcado", coche.owner, desde);
    }
  });
  const [primera, segunda] = calles;
  const seVa = usuarios[orden[siguiente++]];
  evento(primera, "aparcado", seVa._id, segundos(horaDeAhora - 2 * HORA - azar() * 2 * HORA));
  evento(primera, "hueco_libre", seVa._id, segundos(ahoraMs - 4 * MINUTO - azar() * 30 * 1000));
  const pasaPor = usuarios[orden[siguiente++]];
  evento(segunda, "huecos_vistos", pasaPor._id, segundos(ahoraMs - 6 * MINUTO - azar() * 30 * 1000), "varios");

  eventos.sort((a, b) => a.fecha - b.fecha);
  for (const e of eventos) e._id = nuevoId();
  return { usuarios, coches, calles, eventos };
}

// Disponibilidad que calculará la API para cada calle en `ahora`, con sus coches aparcados.
function resumirEscenario({ calles, eventos }, ahora) {
  return calles.map((calle) => ({
    name: calle.name,
    aparcados: calle.coches.length,
    ...calcularDisponibilidad(eventos.filter(e => e.calle === calle._id), ahora),
  }));
}

// Nombres de las seis calles de la zona, en el orden de los perfiles.
function nombresDeCalles(zona) {
  return (zona === "utrera" ? UTRERA : CALLES).map(c => c.name);
}

module.exports = { generarEscenario, resumirEscenario, generador, callesDeZona, nombresDeCalles };
