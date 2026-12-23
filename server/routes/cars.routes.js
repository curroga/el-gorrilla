const router = require("express").Router();
const mongoose = require("mongoose");
const Cars = require("../models/Cars.models")
const Calles = require("../models/Calles.model")
const User = require("../models/User.model")
const { MAX_MODELO, MAX_COLOR } = require("../models/Cars.models")

const {isAuthenticated} = require("../middlewares/auth.middlewares.js");
const { COCHE_NO_ENCONTRADO_MSG } = require("../models/messages")

const MATRICULA_MSG = "La matrícula debe tener de 4 a 10 letras y números, con al menos un número."
const MATRICULA_DUPLICADA_MSG = "Ya tienes un coche con esa matrícula."
const MAX_COCHES = 10
const MAX_COCHES_MSG = `Ya tienes ${MAX_COCHES} coches, el máximo por usuario. Borra uno para añadir otro.`
// de 4 a 10 letras y números, con al menos un número (ya normalizada)
const MATRICULA_REGEX = /^(?=.*[0-9])[A-Z0-9]{4,10}$/

// mayúsculas, sin espacios ni guiones. Otros tipos se dejan a Mongoose (400 genérico)
const normalizarMatricula = (matricula) =>
  typeof matricula === "string" || typeof matricula === "number"
    ? String(matricula).toUpperCase().replace(/[\s-]/g, "")
    : matricula

// una matrícula enviada con contenido que no cumple el formato. Vacía o ausente
// la sigue rechazando el esquema ("La matrícula es obligatoria")
const matriculaConFormatoInvalido = (matricula) =>
  typeof matricula === "string" && matricula !== "" && !MATRICULA_REGEX.test(matricula)

const tieneMatricula = (matricula) => typeof matricula === "string" && MATRICULA_REGEX.test(matricula)

const hayMatriculaEquivalente = async (owner, matricula, carId) => {
  // Las matrículas marcadas ya son canónicas; las antiguas se comparan sin reescribirlas.
  const coches = await Cars.find({
    owner,
    ...(carId && { _id: { $ne: carId } }),
    $or: [{ matricula }, { matriculaNormalizada: { $ne: true } }]
  }).select("matricula -_id").lean()
  return coches.some((coche) => normalizarMatricula(coche.matricula) === matricula)
}

// índice único { owner, matricula } violado por una escritura simultánea
const esMatriculaDuplicada = (error) => error?.code === 11000

// GET "/api/car" => enviar el modelo de todos los coches
router.get("/", isAuthenticated, async (req, res, next) => {
  //1. buscar en la base de datos todos los coches del usuario
  const response = await Cars.find({owner: req.payload._id}).select("+aparcadoDesde")

  //2. enviarlos al cliente
  res.status(200).json(response)
})

// POST "/api/car" => recibe detalles de un nuevo coche y lo crea en la BD
router.post("/", isAuthenticated, async (req, res, next) => {
  // recopilar la info del cliente
  const { modelo, color } = req.body
  const matricula = normalizarMatricula(req.body.matricula)
  const owner = req.payload._id

  if (matriculaConFormatoInvalido(matricula)) {
    res.status(400).json({ errorMessage: MATRICULA_MSG })
    return;
  }
  if (tieneMatricula(matricula) && await hayMatriculaEquivalente(owner, matricula)) {
    res.status(409).json({ errorMessage: MATRICULA_DUPLICADA_MSG })
    return;
  }

  const newCoche = {
    modelo,
    matricula,
    color,
    owner
  }
  if (tieneMatricula(matricula)) newCoche.matriculaNormalizada = true

  // primero los requisitos del modelo: 400 antes que el máximo de coches
  await new Cars(newCoche).validate()

  // usar la informacion para crear, en una transacción que también escribe el
  // usuario: dos altas simultáneas chocan y se ejecutan una tras otra, así que
  // cada una cuenta los coches ya guardados y nunca se supera el máximo
  let created
  try {
    created = await mongoose.connection.transaction(async (session) => {
      await User.updateOne({ _id: owner }, { $inc: { carsVersion: 1 } }, { session, timestamps: false })
      if (await Cars.countDocuments({ owner }).session(session) >= MAX_COCHES) return false
      await Cars.create([newCoche], { session })
      return true
    })
  } catch (error) {
    // alta simultánea con la misma matrícula: el índice único deja pasar solo una
    if (!esMatriculaDuplicada(error)) throw error
    res.status(409).json({ errorMessage: MATRICULA_DUPLICADA_MSG })
    return;
  }
  if (!created) {
    res.status(409).json({ errorMessage: MAX_COCHES_MSG })
    return;
  }
  res.status(201).json("Coche creado en la BD")
})

// GET "/api/car/:carId" => enviar todos los detalles de un coche por su Id
router.get("/:carId", isAuthenticated, async (req, res, next) => {
  const {carId} = req.params

  //1. buscar un documento por su Id
  const response = await Cars.findById(carId)
  //2. solo el dueño puede ver el coche (si no existe, es ajeno o no tiene dueño, 404)
  if (!response || response.owner?.toString() !== req.payload._id) {
    res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
    return;
  }
  //3. enviar el documento al cliente
  res.status(200).json(response)
})

// DELETE "/api/car/:carId" => borrar un documento de Coche de la BD por su Id
router.delete("/:carId", isAuthenticated, async (req, res, next) => {
  const { carId } = req.params

  // en una transacción: el coche se borra y se saca de las calles a la vez.
  // Como aparcar también escribe el coche, un aparcamiento simultáneo choca con
  // este borrado y se reintenta: o aparca antes (y aquí se saca) o ve que el
  // coche ya no existe (404). Nunca queda en una calle un coche que no existe
  const deleted = await mongoose.connection.transaction(async (session) => {
    //1. solo el dueño puede borrar el coche
    const car = await Cars.findOneAndDelete({ _id: carId, owner: req.payload._id }, { session })
    if (!car) {
      return false
    }
    //2. sacar el coche de las calles donde esté aparcado para que su plaza quede libre
    await Calles.updateMany({ coches: carId }, { $pull: { coches: carId } }, { session })
    return true
  })
  if (!deleted) {
    res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
    return;
  }
  //3. enviar respuesta al FE
  res.status(200).json("Coche borrado")
})

// Patch "/api/car/:carId" => editar un documento de Coche de la Bd por su Id
router.patch("/:carId", isAuthenticated, async (req, res, next) => {
  const { carId } = req.params
  const { modelo, color } = req.body
  const matricula = normalizarMatricula(req.body.matricula)

  const carUpdate = {
    modelo,
    matricula,
    color
  }

  const filter = { _id: carId, owner: req.payload._id }
  // una matrícula nueva se valida solo para un coche propio: 404 antes que 400 o 409
  if (typeof matricula === "string" && matricula !== "") {
    if (!await Cars.exists(filter)) {
      res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
      return;
    }
    if (matriculaConFormatoInvalido(matricula)) {
      res.status(400).json({ errorMessage: MATRICULA_MSG })
      return;
    }
    if (await hayMatriculaEquivalente(filter.owner, matricula, carId)) {
      res.status(409).json({ errorMessage: MATRICULA_DUPLICADA_MSG })
      return;
    }
    carUpdate.matriculaNormalizada = true
  }

  // un coche antiguo puede superar las longitudes máximas y el formulario reenvía
  // todos los campos: un texto largo que no cambia no se valida ni se escribe
  const largos = Object.entries({ modelo: MAX_MODELO, color: MAX_COLOR })
    .filter(([campo, max]) => typeof carUpdate[campo] === "string" && carUpdate[campo].length > max)
  if (largos.length > 0) {
    const guardado = await Cars.findOne(filter).select("modelo color").lean()
    for (const [campo] of largos) {
      if (guardado?.[campo] === carUpdate[campo]) delete carUpdate[campo]
    }
  }

  let car
  try {
    car = await Cars.findOneAndUpdate(filter, carUpdate, { runValidators: true })
  } catch (error) {
    // edición simultánea que toma la misma matrícula: el índice único deja pasar solo una
    if (esMatriculaDuplicada(error)) {
      res.status(409).json({ errorMessage: MATRICULA_DUPLICADA_MSG })
      return;
    }
    // Mongoose valida antes de enviar la escritura. Solo si rechaza el body
    // localmente, comprobar la propiedad para mantener el 404 antes del 400.
    const invalidUpdate = error instanceof mongoose.Error.ValidationError ||
      (error instanceof mongoose.Error.CastError && Object.hasOwn(carUpdate, error.path))
    if (!invalidUpdate || await Cars.exists(filter)) throw error
  }
  if (!car) {
    res.status(404).json({ errorMessage: COCHE_NO_ENCONTRADO_MSG })
    return;
  }

  res.status(200).json("Coche actualizado")
})

module.exports = router
