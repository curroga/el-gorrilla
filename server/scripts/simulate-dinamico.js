// Genera, sobre un escenario creado antes por simulate:demo en una base -demo,
// pasos sucesivos de aparcamiento y salida de los vecinos ficticios, escritos
// igual que los escribe la API. No usa GPS ni WebSockets.
const mongoose = require("mongoose");
const MONGO_URI = require("../db/uri");
const { nombresDeCalles } = require("./lib/escenario-demo");
const { elegirPaso, generador } = require("./lib/paso-dinamico");

const USO = "Uso: npm run simulate:dinamico -- [--zona utrera] [--semilla <entero>] [--pasos <entero>] [--cada <segundos>]";
const SIN_ESCENARIO = "La base demo no tiene un escenario del simulador para esta zona. Ejecuta antes npm run simulate:demo.";
const CORREO_DEMO = /@demo\.invalid$/;
// misma espera que la API entre dos avisos iguales del mismo vecino (429)
const DESCANSO_MS = 10 * 60 * 1000;

function leerArgumentos(args) {
  const opciones = { semilla: 1, pasos: 20, cada: 5 };
  const entero = (valor, max) => (/^\d+$/.test(valor ?? "") && Number(valor) <= max ? Number(valor) : null);
  for (let i = 0; i < args.length; i += 2) {
    const [nombre, valor] = [args[i], args[i + 1]];
    if (nombre === "--zona" && valor === "utrera") {
      opciones.zona = valor;
    } else if (nombre === "--semilla" && entero(valor, 0xffffffff) !== null) {
      opciones.semilla = entero(valor, 0xffffffff);
    } else if (nombre === "--pasos" && entero(valor, 10000) >= 1) {
      opciones.pasos = entero(valor, 10000);
    } else if (nombre === "--cada" && entero(valor, 3600) !== null) {
      opciones.cada = entero(valor, 3600);
    } else {
      return null;
    }
  }
  return opciones;
}

// SIGINT/SIGTERM no cortan un paso a medias: se termina el paso en curso y se para.
let parar = false;
let despertar = () => {};
const detener = () => {
  parar = true;
  despertar();
};
const esperar = (ms) => new Promise((resolve) => {
  const temporizador = setTimeout(resolve, ms);
  despertar = () => {
    clearTimeout(temporizador);
    resolve();
  };
});

// Escritura de un paso en una transacción, con las mismas operaciones que
// POST y DELETE /api/calle/:calleId/coches/:cocheId.
async function aparcar({ Cars, Calles, Eventos }, { coche, calle, owner, fecha }) {
  await mongoose.connection.transaction(async (session) => {
    await Cars.findOneAndUpdate({ _id: coche, owner }, { $inc: { parkVersion: 1 } }, { session, timestamps: false });
    await Calles.findOneAndUpdate({ _id: calle }, { $addToSet: { coches: coche } }, { session });
    const [evento] = await Eventos.create([{ calle, tipo: "aparcado", usuario: owner, fuente: "vecino", fecha }], { session });
    await Cars.updateOne({ _id: coche }, { $set: { aparcadoDesde: evento.fecha } }, { session, timestamps: false });
    await Calles.updateMany({ _id: { $ne: calle }, coches: coche }, { $pull: { coches: coche } }, { session });
  });
}

async function salir({ Cars, Calles, Eventos }, { coche, calle, owner, fecha }) {
  await mongoose.connection.transaction(async (session) => {
    await Calles.findOneAndUpdate({ _id: calle }, { $pull: { coches: coche } }, { session });
    await Cars.updateOne({ _id: coche }, { $unset: { aparcadoDesde: 1 } }, { session, timestamps: false });
    await Eventos.create([{ calle, tipo: "hueco_libre", usuario: owner, fuente: "vecino", fecha }], { session });
  });
}

async function main() {
  process.on("SIGINT", detener);
  process.on("SIGTERM", detener);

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
    const db = client.db();
    // Escenario de simulate:demo para la zona: sus seis calles y coches de
    // vecinos @demo.invalid. Solo lecturas: sin él no se carga ningún modelo.
    const nombres = nombresDeCalles(opciones.zona);
    const callesZona = await db.collection("calles").distinct("name", { name: { $in: nombres } });
    const vecinos = await db.collection("users").find({ email: CORREO_DEMO }, { projection: { username: 1 } }).toArray();
    const cochesDemo = await db.collection("cars")
      .find({ owner: { $in: vecinos.map(v => v._id) } }, { projection: { owner: 1 } }).toArray();
    if (callesZona.length < nombres.length || !cochesDemo.length) {
      console.error(SIN_ESCENARIO);
      process.exitCode = 1;
      return;
    }

    mongoose.connection.setClient(client);
    const modelos = {
      Cars: require("../models/Cars.models"),
      Calles: require("../models/Calles.model"),
      Eventos: require("../models/Eventos.model"),
    };
    const { Calles, Eventos } = modelos;

    const nombreDe = new Map(vecinos.map(v => [String(v._id), v.username]));
    const cocheDe = new Map(cochesDemo.map(c => [String(c.owner), String(c._id)]));
    const ownerDe = new Map(cochesDemo.map(c => [String(c._id), c.owner]));
    const azar = generador(opciones.semilla);
    const cuenta = { pasos: 0, aparcar: 0, salir: 0 };

    while (cuenta.pasos < opciones.pasos && !parar) {
      const ahora = new Date();
      const calles = (await Calles.find({ name: { $in: nombres } }, { name: 1, numAparcamientos: 1, coches: 1 }).lean())
        .map(c => ({ id: String(c._id), name: c.name, numAparcamientos: c.numAparcamientos, coches: c.coches.map(String) }));
      // un coche del simulador aparcado en otra calle no actúa en esta zona
      const fuera = new Set((await Calles.distinct("coches", { name: { $nin: nombres } })).map(String));
      const recientes = new Set((await Eventos.distinct("usuario", {
        tipo: { $in: ["aparcado", "hueco_libre"] },
        usuario: { $in: vecinos.map(v => v._id) },
        fecha: { $gt: new Date(ahora.getTime() - DESCANSO_MS) },
      })).map(u => cocheDe.get(String(u))));
      const coches = [...ownerDe.keys()].filter(id => !fuera.has(id)).map(id => ({ id }));

      const paso = elegirPaso(azar, { calles, coches, recientes });
      if (!paso) break;
      const owner = ownerDe.get(paso.coche);
      const calle = calles.find(c => c.id === paso.calle);
      const datos = { coche: paso.coche, calle: paso.calle, owner, fecha: ahora };
      if (paso.tipo === "aparcar") await aparcar(modelos, datos);
      else await salir(modelos, datos);

      cuenta.pasos++;
      cuenta[paso.tipo]++;
      const vecino = nombreDe.get(String(owner));
      console.log(paso.tipo === "aparcar"
        ? `Paso ${cuenta.pasos}: ${vecino} aparca en ${calle.name}.`
        : `Paso ${cuenta.pasos}: ${vecino} sale de ${calle.name} (hueco libre).`);

      if (cuenta.pasos < opciones.pasos && opciones.cada > 0 && !parar) await esperar(opciones.cada * 1000);
    }

    console.log(`Simulación dinámica terminada: ${cuenta.pasos} pasos `
      + `(${cuenta.aparcar} aparcamientos y ${cuenta.salir} salidas).`);
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("No se pudo ejecutar la simulación dinámica. Comprueba MONGODB_URI y la réplica de MongoDB.");
  process.exitCode = 1;
});
