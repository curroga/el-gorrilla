// Crea en una base -demo vacía un escenario sintético y reproducible de la
// Macarena o Utrera y resume la disponibilidad que mostrará la API.
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const MONGO_URI = require("../db/uri");
const { generarEscenario, resumirEscenario } = require("./lib/escenario-demo");

const USO = "Uso: npm run simulate:demo -- [--semilla <entero>] [--ahora <fecha ISO>] [--zona utrera] [--sin-acceso]";
const CONTRASENA = "Demo1234";
// sal fija: el hash de la contraseña también es reproducible
const SAL = "$2b$10$SimuladorMacarenaDemo.";
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const COLECCIONES = ["users", "cars", "calles", "eventos"];

function leerArgumentos(args) {
  const opciones = { semilla: 1, ahora: new Date() };
  for (let i = 0; i < args.length; i++) {
    const nombre = args[i];
    // la única opción sin valor
    if (nombre === "--sin-acceso") {
      opciones.sinAcceso = true;
      continue;
    }
    const valor = args[++i];
    if (nombre === "--semilla" && /^\d+$/.test(valor ?? "") && Number(valor) <= 0xffffffff) {
      opciones.semilla = Number(valor);
    } else if (nombre === "--ahora" && FECHA_ISO.test(valor ?? "") && !Number.isNaN(Date.parse(valor))) {
      opciones.ahora = new Date(valor);
    } else if (nombre === "--zona" && valor === "utrera") {
      opciones.zona = valor;
    } else {
      return null;
    }
  }
  return opciones;
}

const CATEGORIAS = { normalmente: "normalmente hay sitio", a_veces: "a veces", dificil: "difícil" };
function describir({ name, aparcados, disponibilidad: d }) {
  const estado = {
    1: () => `hueco avisado hace ${d.minutos} min`,
    "1b": () => `huecos vistos (${d.valor}) hace ${d.minutos} min`,
    2: () => `${CATEGORIAS[d.categoria]} (${d.llegadas} llegadas)`,
    3: () => "sin datos",
  }[d.nivel]();
  const coches = aparcados === 1 ? "1 coche aparcado" : `${aparcados} coches aparcados`;
  return `${name}: nivel ${d.nivel}, ${estado} · ${coches}`;
}

async function main() {
  const opciones = leerArgumentos(process.argv.slice(2));
  if (!opciones) {
    console.error(USO);
    process.exitCode = 1;
    return;
  }

  // Comprobar la base efectiva del driver antes de conectar o cargar modelos:
  // Mongoose puede crear colecciones e índices al inicializarlos.
  const client = new mongoose.mongo.MongoClient(MONGO_URI);
  if (!client.db().databaseName.endsWith("-demo")) {
    console.error("La base de datos de MONGODB_URI debe terminar en -demo.");
    process.exitCode = 1;
    return;
  }

  try {
    await client.connect();
    for (const nombre of COLECCIONES) {
      if (await client.db().collection(nombre).countDocuments({}, { limit: 1 })) {
        console.error("La base demo ya tiene datos. Usa una base -demo vacía para no mezclar escenarios.");
        process.exitCode = 1;
        return;
      }
    }

    mongoose.connection.setClient(client);
    const User = require("../models/User.model");
    const Cars = require("../models/Cars.models");
    const Calles = require("../models/Calles.model");
    const Eventos = require("../models/Eventos.model");
    await Promise.all([User.init(), Cars.init(), Calles.init(), Eventos.init()]);

    const { semilla, ahora } = opciones;
    const escenario = generarEscenario(opciones);
    // --sin-acceso: contraseña aleatoria que no se guarda ni se muestra, para
    // publicar la demo sin que nadie pueda entrar como un vecino ficticio
    const password = opciones.sinAcceso
      ? bcrypt.hashSync(crypto.randomBytes(32).toString("base64url"), 10)
      : bcrypt.hashSync(CONTRASENA, SAL);
    // marcas de tiempo fijas en `ahora` para que dos ejecuciones iguales coincidan
    const conFechas = (docs) => docs.map(d => ({ ...d, createdAt: ahora, updatedAt: ahora }));

    await mongoose.connection.transaction(async (session) => {
      const opcionesInsercion = { session, timestamps: false };
      await User.insertMany(conFechas(escenario.usuarios.map(u => ({ ...u, password }))), opcionesInsercion);
      await Cars.insertMany(conFechas(escenario.coches), opcionesInsercion);
      await Calles.insertMany(escenario.calles, opcionesInsercion);
      await Eventos.insertMany(escenario.eventos, opcionesInsercion);
    });

    const { usuarios, coches, calles, eventos } = escenario;
    console.log(`Simulación creada con semilla ${semilla} para ${ahora.toISOString()}: `
      + `${usuarios.length} vecinos, ${coches.length} coches, ${calles.length} calles y ${eventos.length} eventos.`);
    console.log(opciones.sinAcceso
      ? "Vecinos ficticios sin acceso: su contraseña es aleatoria y no se muestra."
      : `Contraseña de los vecinos ficticios: ${CONTRASENA}`);
    for (const calle of resumirEscenario(escenario, ahora)) console.log(describir(calle));
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("No se pudo crear la simulación. Comprueba MONGODB_URI y la réplica de MongoDB.");
  process.exitCode = 1;
});
