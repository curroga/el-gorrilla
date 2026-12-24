if (!process.env.TOKEN_SECRET) {
  console.error("No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.");
  process.exitCode = 1;
  return;
}

if (Buffer.byteLength(process.env.TOKEN_SECRET, "utf8") < 32) {
  console.error("No se puede iniciar el servidor: TOKEN_SECRET debe tener al menos 32 bytes en UTF-8.");
  process.exitCode = 1;
  return;
}

const { saltosDeProxy, PROXY_INVALIDO } = require("./config/proxy");
if (saltosDeProxy() === null) {
  console.error(PROXY_INVALIDO);
  process.exitCode = 1;
  return;
}

const mongoose = require("mongoose");
const app = require("./app");
const dbReady = require("./db");
const cambiosPublicos = require("./services/cambiosPublicos");

// ℹ️ Sets the PORT for our app to have access to it. If no env has been set, we hard code it to 5005
const PORT = process.env.PORT || 5005;
// si el apagado ordenado no termina en este tiempo, se fuerza la salida
const APAGADO_MAX_MS = 5000;

let server;

// Solo se aceptan peticiones con la base de datos lista (conectada y con los
// índices únicos creados); si no se puede preparar, el proceso termina con error.
dbReady
  .then(() => {
    server = app.listen(PORT, () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  })
  .catch(() => {
    process.exit(1);
  });

// SIGINT/SIGTERM: se cierran las respuestas SSE (GET /api/calle/publico/cambios)
// y el change stream, se deja de aceptar conexiones, se desconecta Mongoose y
// se sale con 0 (forzado a los 5 s).
let apagando = false;
async function apagar() {
  if (apagando) return;
  apagando = true;
  setTimeout(() => process.exit(0), APAGADO_MAX_MS).unref();
  try {
    cambiosPublicos.cerrarTodo();
    if (server) {
      const cerrado = new Promise((resolve) => server.close(resolve));
      server.closeIdleConnections();
      await cerrado;
    }
    await mongoose.disconnect();
  } catch (err) {
    console.error("Error al apagar el servidor", err);
  }
  process.exit(0);
}
process.on("SIGINT", apagar);
process.on("SIGTERM", apagar);
