const { CUSTOM_CAST_MESSAGES, FORMATO_NO_VALIDO_MSG, DATOS_DEMASIADO_GRANDES_MSG } = require("../models/messages")

// mensaje para el cliente de un error de conversión de tipo: el propio del esquema
// si lo tiene, si no uno genérico (nunca el texto de Mongoose)
const castMessage = (err) => (CUSTOM_CAST_MESSAGES.has(err.message) ? err.message : FORMATO_NO_VALIDO_MSG)

// Respuesta de un error previsto, o null si es inesperado (500)
function respuestaDe(err) {
  if (err?.name === "UnauthorizedError") {
    return { status: 401, errorMessage: "Token no valido o no hay token" }
  }

  // un id con formato inválido en la URL no puede existir: 404
  if (err?.name === "CastError" && err.path === "_id") {
    return { status: 404, errorMessage: "Recurso no encontrado" }
  }

  // datos que no cumplen el modelo al crear o editar (campo obligatorio, número no
  // válido, tipo equivocado...): 400 con los mensajes de validación del modelo
  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => (e.name === "CastError" ? castMessage(e) : e.message))
    return { status: 400, errorMessage: [...new Set(messages)].join(". ") }
  }

  // al editar, un valor que no se puede convertir llega como CastError suelto
  // (campo de la petición o id mal formado en un campo como favoritos): 400 con el
  // mensaje propio del campo si lo tiene, si no uno genérico
  if (err?.name === "CastError") {
    return { status: 400, errorMessage: castMessage(err) }
  }

  // errores del lector de cuerpo (body-parser los marca con expose): JSON mal
  // formado 400, cuerpo demasiado grande 413, codificación no admitida 415...
  if (err?.expose === true && err.status >= 400 && err.status < 500) {
    return { status: err.status, errorMessage: err.status === 413 ? DATOS_DEMASIADO_GRANDES_MSG : FORMATO_NO_VALIDO_MSG }
  }

  return null
}

// Llamadas de la pila sin la cabecera, que repite el mensaje del error: se quita el
// mensaje y se toman solo las líneas finales "    at ..."
function llamadasDe(err) {
  if (typeof err?.stack !== "string") return undefined
  const mensaje = String(err.message)
  const inicio = err.stack.indexOf(mensaje)
  const lineas = (inicio === -1 ? err.stack : err.stack.slice(inicio + mensaje.length)).split("\n")
  return lineas.slice(lineas.findLastIndex((linea) => !linea.startsWith("    at ")) + 1).join("\n")
}

// Lo que se registra de un error. Nunca el error entero ni su mensaje: JSON.parse,
// Mongoose y MongoDB (E11000) repiten en él lo que envió el cliente, contraseñas
// incluidas, y body-parser guarda el cuerpo en err.body.
function datosParaRegistro(err) {
  const rutas = err?.name === "ValidationError" ? Object.keys(err.errors)
    : err?.name === "CastError" ? [err.path]
    : Object.keys(err?.keyPattern ?? {})
  // solo el campo del modelo: el resto de la ruta puede venir de la petición
  const campos = [...new Set(rutas.map((ruta) => String(ruta).split(".")[0]))]
  return {
    nombre: err?.name,
    ...(err?.type && { tipo: err.type }),
    ...(err?.code && { codigo: err.code }),
    ...(campos.length && { campos })
  }
}

module.exports = (app) => {
  app.use((req, res, next) => {
    // ruta que no existe
    res.status(404).json({ message: "This route does not exist" });
  });

  app.use((err, req, res, next) => {
    // recibe next(err) y los errores de los handlers async (Express 5); siempre se
    // registra, y con la pila si es inesperado
    const respuesta = respuestaDe(err)
    const registro = ["ERROR", req.method, req.path, datosParaRegistro(err)]
    if (!respuesta) registro.push(`\n${llamadasDe(err) ?? "(sin pila)"}`)
    console.error(...registro)

    // only render if the error ocurred before sending the response
    if (res.headersSent) return;

    if (respuesta) {
      res.status(respuesta.status).json({ errorMessage: respuesta.errorMessage })
      return;
    }
    res
      .status(500)
      .json({
        message: "Internal server error. Check the server console",
      });
  });
};
