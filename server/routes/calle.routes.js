const router = require("express").Router();
const mongoose = require("mongoose");
const Calles = require("../models/Calles.model");
const User = require("../models/User.model");
const Cars = require("../models/Cars.models")
const Eventos = require("../models/Eventos.model")
const { TIPOS_DE_VECINO } = require("../models/Eventos.model")
const { plazasValidas, plazasValidasExpr, ocupadosExternosExpr, trazadoValido } = require("../models/Calles.model");
const {
  FORMATO_NO_VALIDO_MSG, TIPO_EVENTO_VECINO_MSG, VALOR_SOLO_HUECOS_MSG, AVISO_REPETIDO_MSG, MOVIMIENTOS_MSG,
  OCUPADOS_EXTERNOS_MSG, EXTERNOS_SUPERAN_PLAZAS_MSG, TRAZADO_MSG, CALLE_NO_ENCONTRADA_MSG, COCHE_NO_ENCONTRADO_MSG
} = require("../models/messages")
const { calcularDisponibilidad, inicioVentanaEventos } = require("../services/disponibilidad")
const cambiosPublicos = require("../services/cambiosPublicos")

// un usuario no puede repetir el mismo aviso en la misma calle hasta pasados estos minutos (S14)
const ESPERA_AVISO_REPETIDO_MIN = 10
// la consulta opcional de X-Preguntar-Huecos no puede retrasar el aparcamiento más de esto
const LIMITE_CONSULTA_AVISOS_MS = 2000
const {isAuthenticated, isAdmin, sesionRevocada, usarCuentaPropia} = require("../middlewares/auth.middlewares.js");
const { crearLimitador } = require("../middlewares/limitador.js")

// aparcar y desaparcar comparten 20 movimientos por usuario en 10 minutos
const movimientosPorUsuario = crearLimitador({ max: 20, ventanaMs: 10 * 60_000 })

// Ejecuta un aparcamiento o una salida dentro del límite del usuario. mover()
// devuelve { cambiado, ... }: solo cuenta si ha cambiado algo; mientras está en curso
// ocupa un movimiento. Devuelve null si no quedan (no se ejecuta nada).
async function moverConLimite(usuarioId, mover) {
  const movimiento = movimientosPorUsuario.reservar(usuarioId)
  if (!movimiento) return null
  try {
    const result = await mover()
    if (result.cambiado) movimiento.contar()
    return result
  } finally {
    movimiento.soltar()
  }
}


// El ajuste del admin es opcional; si llega, debe ser un entero >= 0 (el
// formulario lo envía como texto, por eso se convierte). Devuelve el número,
// o null si el valor no es válido.
function leerOcupadosExternos(valor) {
  const esEntero =
    (typeof valor === "number" && Number.isInteger(valor) && valor >= 0) ||
    (typeof valor === "string" && /^\d+$/.test(valor.trim()))
  return esEntero ? Number(valor) : null
}

// El trazado es opcional: null y [] significan "sin trazado". Se comprueba el valor
// recibido, antes de que Mongoose convierta textos en números. Devuelve la lista de
// puntos ([] si no hay trazado), o null si el valor no es válido.
function leerTrazado(valor) {
  if (valor === null || (Array.isArray(valor) && valor.length === 0)) return []
  return trazadoValido(valor) ? valor : null
}

function callePrivada(calle, { _id: usuarioId, role }) {
  // Serializar antes de filtrar mantiene los contadores de ocupación.
  const response = calle.toJSON()
  response.coches = calle.coches.flatMap((coche) => {
    if (!coche) return []
    if (coche.owner?.equals(usuarioId)) return [coche.toJSON()]
    if (role !== "admin") return []

    const { _id, modelo, color, matricula } = coche
    const caracteres = Array.from(matricula?.trim() ?? "")
    const sufijo = caracteres.length > 2 ? caracteres.slice(-2).join("") : ""
    return [{ _id, modelo, color, matriculaParcial: `•••${sufijo}` }]
  })
  return response
}

// GET "/api/calle" => enviar todas las calles con los coches visibles para el usuario
router.get("/", isAuthenticated, async (req, res, next) => {
  const calles = await Calles.find().populate("coches")
  res.status(200).json(calles.map((calle) => callePrivada(calle, req.payload)))
})

// GET "/api/calle/publico" => mapa público, SIN login (S7). Solo devuelve
// {_id, name, positionMarker, disponibilidad, historico} de cada calle, y trazado
// solo en las que lo tienen: nunca coches, dueños, usuarios, ocupadosExternos, plazas ni favoritos.
// Va antes de "/:calleId" para que "publico" no se tome como un id.
router.get("/publico", async (req, res, next) => {
  const ahora = new Date()

  // lean y proyección: solo los campos públicos, sin virtuales (numOcupados/numLibres)
  const calles = await Calles.find({}, { name: 1, positionMarker: 1, trazado: 1 }).lean()

  // UNA consulta para todas las calles, solo de la ventana que influye en el cálculo,
  // servida por el índice {calle, fecha}. Al filtrar por las calles que existen se
  // ignoran los eventos de calles borradas.
  const eventos = await Eventos.find(
    { calle: { $in: calles.map((c) => c._id) }, fecha: { $gt: inicioVentanaEventos(ahora), $lte: ahora } },
    { _id: 0, calle: 1, tipo: 1, valor: 1, usuario: 1, fecha: 1 }
  ).lean()

  const eventosPorCalle = new Map()
  for (const evento of eventos) {
    const id = String(evento.calle)
    if (!eventosPorCalle.has(id)) eventosPorCalle.set(id, [])
    eventosPorCalle.get(id).push(evento)
  }

  const response = calles.map((calle) => {
    const { disponibilidad, historico } = calcularDisponibilidad(eventosPorCalle.get(String(calle._id)) || [], ahora)
    const publica = { _id: calle._id, name: calle.name, positionMarker: calle.positionMarker ?? [], disponibilidad, historico }
    if (calle.trazado?.length) publica.trazado = calle.trazado
    return publica
  })
  res.status(200).json(response)
})

// GET "/api/calle/publico/cambios" => avisos en tiempo real (SSE) para el mapa
// público, SIN login. Solo envía `event: cambio` con `data: {}`: el cliente
// vuelve a pedir /publico. Límites: 5 conexiones por IP y 500 en total (429).
// Va antes de "/:calleId".
router.get("/publico/cambios", (req, res) => {
  cambiosPublicos.suscribir(req, res)
})

// GET "/api/calle/favoritos" => las calles favoritas del usuario
router.get("/favoritos", isAuthenticated, async (req, res, next) => {
  const userId = req.payload._id

  // solo hacen falta los ids: las calles se leen abajo con sus coches
  const user = await User.findById(userId).select("favoritos").lean();
  // la cuenta se ha borrado después de comprobar la sesión
  if (!user) throw sesionRevocada();
  const calles = await Calles.find({ _id: { $in: user.favoritos } })
    // Favoritos ya contaba las referencias sin coche; no se envían sus ids.
    .populate({ path: "coches", retainNullValues: true });
  res.status(200).json(calles.map((calle) => callePrivada(calle, req.payload)));
});

// POST "/api/calle" => recibe detalles de una nueva calle y lo crea en la DB
router.post("/", isAuthenticated, isAdmin, async (req, res, next) => {
  // recopilar la informacion del cliente
  const { name, numAparcamientos, ocupadosExternos, positionMarker, trazado } = req.body

  const newCalle = {
    name,
    numAparcamientos,
    positionMarker
  }

  // ocupadosExternos es opcional, con la misma validación que en PATCH (S7)
  if (ocupadosExternos !== undefined) {
    const value = leerOcupadosExternos(ocupadosExternos)
    if (value === null) {
      res.status(400).json({ errorMessage: OCUPADOS_EXTERNOS_MSG })
      return;
    }
    newCalle.ocupadosExternos = value
  }

  if (trazado !== undefined) {
    const puntos = leerTrazado(trazado)
    if (puntos === null) {
      res.status(400).json({ errorMessage: TRAZADO_MSG })
      return;
    }
    if (puntos.length) newCalle.trazado = puntos
  }

  // primero los requisitos del modelo (400 con sus mensajes); después, con los
  // valores ya convertidos, los externos no pueden superar las plazas (S6).
  // Los coches de la app no cuentan aquí: pueden superar las plazas (ADR 0004).
  const calle = new Calles(newCalle)
  await calle.validate()
  if (calle.ocupadosExternos > calle.numAparcamientos) {
    res.status(400).json({ errorMessage: EXTERNOS_SUPERAN_PLAZAS_MSG })
    return;
  }

  // usar la informacion para crear
  await calle.save()
  res.status(201).json("todo bien, creada la calle en la DB")
})

// GET "/api/calle/:calleId" => enviar todos los detalles de una calle por su Id
router.get("/:calleId", isAuthenticated, async (req, res, next) => {

  const { calleId } = req.params

  // 1. buscar un documento de Calle por su Id
  const response = await Calles.findById(calleId).populate("coches")
  if (!response) {
    res.status(404).json({ errorMessage: CALLE_NO_ENCONTRADA_MSG })
    return;
  }

  res.status(200).json(callePrivada(response, req.payload))
})

//DELETE "/api/calle/:calleId" borrar un documento de Calle de la BD por su id
router.delete("/:calleId", isAuthenticated, isAdmin, async (req, res, next) => {
  const { calleId } = req.params

  const result = await mongoose.connection.transaction(async (session) => {
    const calle = await Calles.findById(calleId).select("coches").session(session).lean()
    if (!calle) {
      return { status: 404, body: { errorMessage: CALLE_NO_ENCONTRADA_MSG } }
    }
    if (calle.coches?.length && await Cars.exists({ _id: { $in: calle.coches } }).session(session)) {
      return { status: 409, body: { errorMessage: "Retira los coches aparcados antes de borrar la calle." } }
    }
    // Borrar la misma calle en esta transacción conserva el conflicto de
    // escritura si otra petición aparca un coche o añade un favorito.
    await Calles.deleteOne({ _id: calleId }, { session })
    await User.updateMany({ favoritos: calleId }, { $pull: { favoritos: calleId } }, { session })
    return { status: 200, body: "todo bien, documento borrado" }
  })
  res.status(result.status).json(result.body)
})

// Patch "/api/calle/:calleId" =>editar un documento de Calle de la BD por su id
router.patch("/:calleId", isAuthenticated, isAdmin, async (req, res, next) => {
  // buscar los cambios a editar del documento
  const { calleId } = req.params
  // numOcupados y numLibres se calculan, no se aceptan del cliente
  const { name, numAparcamientos, ocupadosExternos, positionMarker, trazado } = req.body

  const calleUpdates = {
    name,
    numAparcamientos,
    positionMarker
  }

  if (ocupadosExternos !== undefined) {
    const value = leerOcupadosExternos(ocupadosExternos)
    if (value === null) {
      res.status(400).json({ errorMessage: OCUPADOS_EXTERNOS_MSG })
      return;
    }
    calleUpdates.ocupadosExternos = value
  }

  if (trazado !== undefined) {
    const puntos = leerTrazado(trazado)
    if (puntos === null) {
      res.status(400).json({ errorMessage: TRAZADO_MSG })
      return;
    }
    // al borrarlo se quita el campo: la calle queda como las que nunca tuvieron trazado
    if (puntos.length) calleUpdates.trazado = puntos
    else calleUpdates.$unset = { trazado: 1 }
  }

  // S6: los externos resultantes (los enviados o los guardados, con el respaldo
  // de numOcupados de las calles antiguas) no pueden superar las plazas
  // resultantes. Los coches de la app no cuentan: pueden superarlas (ADR 0004).
  // La regla va en el filtro de la propia escritura ($expr), así se comprueba
  // con lo guardado en ese instante: dos PATCH simultáneos no pueden dejar la
  // calle mal aunque cada uno por separado sea válido (no hay leer-y-escribir).
  const filtro = { _id: calleId }
  const plazas = numAparcamientos === undefined
    ? plazasValidasExpr("$numAparcamientos")
    : new Calles({ numAparcamientos }).numAparcamientos
  // unas plazas enviadas no válidas las rechaza el modelo con su propio mensaje
  const compararPlazas = numAparcamientos === undefined || plazasValidas(plazas) === plazas
  if (compararPlazas) {
    filtro.$expr = { $lte: [calleUpdates.ocupadosExternos ?? ocupadosExternosExpr, plazas] }
  }

  // editar el documento por su id
  // runValidators: los mismos requisitos del modelo que al crear (400 si no
  // se cumplen). Los campos que no llegan (undefined) no se tocan.
  const updated = await Calles.findOneAndUpdate(filtro, calleUpdates, { runValidators: true })
  if (!updated) {
    // no se escribió nada: o la calle no existe o no cumple la regla
    if (compararPlazas && await Calles.exists({ _id: calleId })) {
      res.status(400).json({ errorMessage: EXTERNOS_SUPERAN_PLAZAS_MSG })
      return;
    }
    res.status(404).json({ errorMessage: CALLE_NO_ENCONTRADA_MSG })
    return;
  }

  // enviar mensaje de "todo bien" al FE
  res.status(200).json("todo bien, documento actualizado")
})

// rutas para crear una lista de favoritos

// POST "/api/calle/favoritos/:calleId" añadir una calle favorita 
router.post("/favoritos/:calleId", isAuthenticated, async (req, res, next) => {
  const { calleId } = req.params;
  const userId = req.payload._id;

  // Mantener el 400 que daba la conversión del id en User.favoritos.
  if (!mongoose.isValidObjectId(calleId)) {
    res.status(400).json({ errorMessage: FORMATO_NO_VALIDO_MSG });
    return;
  }

  const added = await mongoose.connection.transaction(async (session) => {
    // Escribir la versión de la calle (no solo leerla) fuerza un conflicto
    // si se borra a la vez. Al reintentar se ve si la calle aún existe.
    const anterior = await Calles.findOneAndUpdate(
      { _id: calleId }, { $inc: { __v: 1 } }, { session, returnDocument: 'before' }
    ).select('__v').lean();
    if (!anterior) return false;

    const user = await User.findByIdAndUpdate(userId, { $addToSet: { favoritos: calleId } }, { session });
    if (!user) throw sesionRevocada();
    // La reserva es interna a la transacción: no cambia la ficha de la calle.
    const restaurar = anterior.__v === undefined ? { $unset: { __v: 1 } } : { $set: { __v: anterior.__v } };
    await Calles.updateOne({ _id: calleId }, restaurar, { session });
    return true;
  });
  if (!added) {
    res.status(404).json({ errorMessage: CALLE_NO_ENCONTRADA_MSG });
    return;
  }
  res.status(200).json({ message: "Calle añadida a favoritos" });
});

// DELETE "/api/calle/favoritos/:calleId" borrar una calle favorita
router.delete("/favoritos/:calleId", isAuthenticated, async (req, res, next) => {
  const { calleId } = req.params;
  const userId = req.payload._id;

  const user = await User.findByIdAndUpdate(userId, { $pull: { favoritos: calleId } });
  if (!user) throw sesionRevocada();
  res.status(200).json({ message: "Calle eliminada de favoritos" });
});

// POST "/api/calle/:calleId/coches/:cocheId" => ruta para añadir un coche a la calle
router.post("/:calleId/coches/:cocheId", isAuthenticated, async (req, res, next) => {
  const { calleId, cocheId  } = req.params

  // Todo el aparcamiento (o movimiento) va en una transacción: o se aplica
  // entero o no se aplica nada. withTransaction la reintenta si choca con otra.
  // transaction() devuelve lo que devuelve la función (driver de MongoDB 6 o superior).
  const aparcar = () => mongoose.connection.transaction(async (session) => {
    await usarCuentaPropia(req, session)
    // solo se puede aparcar un coche propio que exista. Además se escribe el
    // coche (parkVersion) para que dos aparcamientos del mismo coche, o un
    // aparcamiento y el borrado del coche, choquen y se ejecuten uno tras otro
    const coche = await Cars.findOneAndUpdate(
      { _id: cocheId, owner: req.payload._id },
      { $inc: { parkVersion: 1 } },
      { session, timestamps: false }
    )
    if (!coche) {
      return { status: 404, body: { errorMessage: COCHE_NO_ENCONTRADO_MSG } }
    }

    // se aparca siempre, aunque la cuenta diga que la calle está llena: si el
    // vecino dice que ha aparcado es que había sitio (ADR 0004). numAparcamientos
    // queda solo como capacidad. Se lee la calle de antes del cambio para saber
    // si el coche ya estaba en ella.
    const calle = await Calles.findOneAndUpdate(
      { _id: calleId },
      { $addToSet: { coches: cocheId } },
      { session }
    )
    if (!calle) {
      return { status: 404, body: { errorMessage: CALLE_NO_ENCONTRADA_MSG } }
    }

    // volver a aparcar en la misma calle no es una llegada nueva: no se escribe evento
    const yaEstaba = (calle.coches || []).some((id) => id?.equals(cocheId))
    if (!yaEstaba) {
      const [evento] = await Eventos.create([{ calle: calleId, tipo: "aparcado", usuario: req.payload._id }], { session })
      await Cars.updateOne({ _id: cocheId }, { $set: { aparcadoDesde: evento.fecha } }, { session, timestamps: false })
    }

    // si el coche estaba aparcado en otra calle, se mueve: se quita de las demás
    await Calles.updateMany(
      { _id: { $ne: calleId }, coches: cocheId },
      { $pull: { coches: cocheId } },
      { session }
    )
    return { status: 200, body: { message: "Coche añadido a la calle" }, cambiado: !yaEstaba }
  })

  const result = await moverConLimite(req.payload._id, aparcar)
  if (!result) {
    res.status(429).json({ errorMessage: MOVIMIENTOS_MSG })
    return;
  }

  if (result.status === 200) {
    const cabecera = "X-Preguntar-Huecos"
    let preguntar = false
    if (result.cambiado) {
      // S5: consultar los avisos después de confirmar el aparcamiento.
      // Acotada a 2 s: maxTimeMS corta la consulta en MongoDB y el temporizador
      // responde aunque la consulta no llegue a contestar.
      let temporizador
      try {
        const consulta = Eventos.exists({
          calle: calleId,
          fecha: { $gt: new Date(Date.now() - 10 * 60 * 1000) },
          tipo: { $in: ["hueco_libre", "huecos_vistos"] }
        }, { maxTimeMS: LIMITE_CONSULTA_AVISOS_MS })
        const limite = new Promise((resolve, reject) => {
          temporizador = setTimeout(() => reject(new Error("consulta de avisos agotada")), LIMITE_CONSULTA_AVISOS_MS)
        })
        preguntar = !(await Promise.race([Promise.resolve(consulta), limite]))
      } catch {
        // La indicación es opcional; el aparcamiento ya se ha confirmado.
        preguntar = false
      } finally {
        clearTimeout(temporizador)
      }
    }
    res.set(cabecera, preguntar ? "si" : "no")
    res.append("Access-Control-Expose-Headers", cabecera)
  }

  res.status(result.status).json(result.body)
})

// DELETE "/api/calle/:calleId/coches/:cocheId" => ruta para quitar un coche de la calle
router.delete("/:calleId/coches/:cocheId", isAuthenticated, async (req, res, next) => {
  const { calleId, cocheId  } = req.params

  // solo el dueño del coche o un admin pueden quitarlo; el admin también
  // puede quitar el id de un coche que ya no existe
  // un id con formato inválido no puede ser de ningún coche (ni siquiera para el admin)
  if (!mongoose.isValidObjectId(cocheId)) {
    res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
    return;
  }
  // solo el dueño avisa de un hueco libre; un admin quitando un coche ajeno es limpieza
  const esDueño = Boolean(await Cars.exists({ _id: cocheId, owner: req.payload._id }))
  // Cualquier aparición del parámetro (repetido, vacío u otro valor) exige al dueño: falla cerrado.
  const soloPropietario = Object.hasOwn(req.query, "soloPropietario")
  if (!esDueño && (soloPropietario || req.payload.role !== "admin")) {
    res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
    return;
  }

  // quitar el coche y escribir el hueco_libre van juntos: o se aplican los dos o ninguno
  const quitar = () => mongoose.connection.transaction(async (session) => {
    await usarCuentaPropia(req, session)
    // la calle de antes del cambio dice si el coche estaba de verdad en ella
    const antes = await Calles.findOneAndUpdate({ _id: calleId }, { $pull: { coches: cocheId } }, { session })
    const estaba = antes && (antes.coches || []).some((id) => id?.equals(cocheId))
    if (estaba) {
      await Cars.updateOne({ _id: cocheId }, { $unset: { aparcadoDesde: 1 } }, { session, timestamps: false })
    }
    if (estaba && esDueño) {
      await Eventos.create([{ calle: calleId, tipo: "hueco_libre", usuario: req.payload._id }], { session })
    }
    return { existe: Boolean(antes), cambiado: Boolean(estaba) }
  })

  // un administrador siempre puede liberar una plaza: ni se limita ni cuenta
  const result = req.payload.role === "admin" ? await quitar() : await moverConLimite(req.payload._id, quitar)
  if (!result) {
    res.status(429).json({ errorMessage: MOVIMIENTOS_MSG })
    return;
  }
  if (!result.existe) {
    res.status(404).json({ errorMessage: CALLE_NO_ENCONTRADA_MSG })
    return;
  }

  res.status(200).json({ message: "Coche quitado de la calle" })
})

// POST "/api/calle/:calleId/eventos" => un vecino cuenta lo que vio en la calle
// (huecos_vistos con valor, habia_sitio, no_habia_sitio). aparcado y hueco_libre
// no se aceptan aquí: solo los escriben las rutas de aparcar y liberar.
router.post("/:calleId/eventos", isAuthenticated, async (req, res, next) => {
  const { calleId } = req.params
  const { tipo, valor } = req.body ?? {}

  // un id mal formado lanza CastError → 404 en el manejador de errores
  if (!(await Calles.exists({ _id: calleId }))) {
    res.status(404).json({ errorMessage: CALLE_NO_ENCONTRADA_MSG })
    return;
  }

  if (!TIPOS_DE_VECINO.includes(tipo)) {
    res.status(400).json({ errorMessage: TIPO_EVENTO_VECINO_MSG })
    return;
  }

  // habia_sitio / no_habia_sitio no llevan valor: cualquier valor enviado
  // (también null o "") se rechaza con el mismo mensaje
  if (tipo !== "huecos_vistos" && Object.hasOwn(req.body, "valor")) {
    res.status(400).json({ errorMessage: VALOR_SOLO_HUECOS_MSG })
    return;
  }

  // usuario, fuente y fecha los pone el servidor; los del cliente se ignoran.
  // Un valor que no cumple el modelo responde 400 (ValidationError), antes que el 429.
  const evento = new Eventos({ calle: calleId, tipo, valor, usuario: req.payload._id, fuente: "vecino" })
  await evento.validate()

  // límite de abuso (S14): el mismo usuario no repite el mismo tipo en la misma calle
  // durante ESPERA_AVISO_REPETIDO_MIN; no se guarda nada. Otros usuarios y otros tipos sí pueden.
  const repetido = await Eventos.exists({
    calle: calleId,
    usuario: req.payload._id,
    tipo,
    fecha: { $gt: new Date(Date.now() - ESPERA_AVISO_REPETIDO_MIN * 60 * 1000) }
  })
  if (repetido) {
    res.status(429).json({ errorMessage: AVISO_REPETIDO_MSG })
    return;
  }

  // con la cuenta: si se borra a la vez, no queda ningún aviso suyo
  await mongoose.connection.transaction(async (session) => {
    await usarCuentaPropia(req, session)
    // un documento nuevo en cada intento: si MongoDB repite la transacción, el del
    // intento anterior ya consta como guardado y no se insertaría
    await new Eventos(evento.toObject()).save({ session })
  })

  // se devuelve el evento sin el usuario
  const { _id, calle, fuente, fecha } = evento
  const body = { _id, calle, tipo: evento.tipo, fuente, fecha }
  if (evento.valor !== undefined) body.valor = evento.valor
  res.status(201).json(body)
})

module.exports = router
