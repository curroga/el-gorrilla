const mongoose = require("mongoose");
const MONGO_URI = require("../db/uri");
const { callesDeZona } = require("./lib/escenario-demo");

async function main() {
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
    mongoose.connection.setClient(client);
    const Calles = require("../models/Calles.model");
    const Eventos = require("../models/Eventos.model");
    await Promise.all([Calles.init(), Eventos.init()]);

    await mongoose.connection.transaction(async (session) => {
      const [feria, relator] = await Calles.insertMany(callesDeZona("macarena"), { session });

      await Eventos.insertMany([
        { calle: feria._id, tipo: "hueco_libre", usuario: new mongoose.Types.ObjectId() },
        { calle: relator._id, tipo: "huecos_vistos", valor: "varios", usuario: new mongoose.Types.ObjectId() },
      ], { session });
    });
    console.log("Demo creada: 6 calles y 2 avisos.");
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("No se pudo crear la demo. Comprueba MONGODB_URI y la réplica de MongoDB.");
  process.exitCode = 1;
});
