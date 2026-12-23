const router = require("express").Router();
const mongoose = require("mongoose");
const User = require("../models/User.model.js");
const Cars = require("../models/Cars.models.js");
const Calles = require("../models/Calles.model.js");
const Eventos = require("../models/Eventos.model.js");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {isAuthenticated, sesionRevocada, usarCuenta} = require("../middlewares/auth.middlewares.js");
const { limitLogin, rejectInvalidCredentials } = require("../middlewares/loginThrottle.js");
const { crearLimitador } = require("../middlewares/limitador.js");

// registros por IP (req.ip) y hora: cuentan los creados y los 409
const registrosPorIp = crearLimitador({ max: 10, ventanaMs: 60 * 60_000 });

// longitudes máximas al registrarse; bcrypt solo usa los primeros 72 bytes de la contraseña
const MAX_USERNAME = 30
const MAX_EMAIL = 254
const MAX_PASSWORD_BYTES = 72

// contraseñas incorrectas al cambiar la contraseña o borrar la cuenta, por usuario
const fallosPorUsuario = crearLimitador({ max: 10, ventanaMs: 15 * 60_000 });

// Reglas de una contraseña nueva (registro y cambio): mensaje del 400, o null si vale
function errorDePasswordNueva(password) {
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    return `La contraseña es demasiado larga: máximo ${MAX_PASSWORD_BYTES} caracteres (las tildes, la ñ y los emojis ocupan más de uno)`
  }
  // validar la fuerza de la contraseña
  const passwordRegex = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[a-zA-Z]).{8,}$/gm;
  if (passwordRegex.test(password) === false) {
    return "La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número"
  }
  return null
}

const COSTE_BCRYPT = 12;
const hashDePassword = async (password) => bcrypt.hash(password, await bcrypt.genSalt(COSTE_BCRYPT))

// El registro y el cambio de contraseña usan coste 12; el simulador, 10; las pruebas, 4.
// En un fallo se recorren los tres en el mismo orden, usando un hash ficticio
// para cada coste que no corresponda al de la cuenta.
// bcrypt.compare necesita el formato completo (sal y 31 caracteres de resultado).
// Nunca se acepta el resultado ficticio, así que no hace falta calcularlo al arrancar.
const hashesFicticios = [4, COSTE_BCRYPT, 10].map((coste) => [coste, bcrypt.genSaltSync(coste) + ".".repeat(31)]);

async function passwordDeLoginValida(password, hash) {
  const costeReal = hash ? bcrypt.getRounds(hash) : null;
  // Las cuentas con otros costes conservan su verificación anterior.
  if (hash && !hashesFicticios.some(([coste]) => coste === costeReal)
      && await bcrypt.compare(password, hash)) return true;

  for (const [coste, ficticio] of hashesFicticios) {
    const esReal = coste === costeReal;
    const coincide = await bcrypt.compare(password, esReal ? hash : ficticio);
    if (esReal && coincide) return true;
  }
  return false;
}

// bcrypt no distingue lo que pasa de 72 bytes: para él son la misma contraseña
const bytesDeBcrypt = (password) => Buffer.from(password).subarray(0, MAX_PASSWORD_BYTES)
const mismaPassword = (a, b) => bytesDeBcrypt(a).equals(bytesDeBcrypt(b))

// Crea el TOKEN (algo parecido a la sesion). El usuario se lee con +sessionVersion:
// el token deja de valer cuando la cuenta cambia de versión
function crearToken(user) {
  // payload es la info del usuario dueño del TOKEN
  const payload = {
    _id: user._id,
    username: user.username,
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0
  }
  return jwt.sign(payload, process.env.TOKEN_SECRET, { algorithm: "HS256", expiresIn: "3h" })
}

// Ejecuta accion(user) solo si la contraseña es la de la cuenta de la sesión; si no,
// responde 403 o, tras demasiados fallos, 429. El intento se reserva antes de bcrypt,
// para que las peticiones simultáneas no superen el límite, y solo cuentan los fallos.
async function conPasswordActual(req, res, password, accion) {
  const intento = fallosPorUsuario.reservar(req.payload._id)
  if (!intento) {
    res.status(429).json({ errorMessage: "Demasiados intentos con la contraseña. Inténtalo de nuevo más tarde." })
    return;
  }
  try {
    const user = await User.findById(req.payload._id).select("+sessionVersion")
    // la contraseña ha cambiado (o la cuenta se ha borrado) después de comprobar la sesión
    if (!user || (user.sessionVersion ?? 0) !== req.sessionVersion) throw sesionRevocada()

    if (!(await bcrypt.compare(password, user.password))) {
      intento.contar()
      // nunca 401: el cliente cierra la sesión con un 401
      res.status(403).json({ errorMessage: "La contraseña actual no es correcta" })
      return;
    }
    await accion(user)
  } finally {
    intento.soltar()
  }
}

//POST "/api/auth/signup" => registrar a un usuario
router.post("/signup", async (req, res, next) => {
  const { username, email, password, role } =req.body

  // 1. Hacer validaciones de Backend
  // validar que todos los campos esten rellenos
  if( !username || !email || !password ){
    res.status(400).json({ errorMessage: "Debe llenar todos los campos" })
    return;
  }
  // solo se aceptan textos: un objeto como {"$gt": ""} llegaría a la consulta como filtro
  if (typeof username !== "string" || typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ errorMessage: "Formato de datos no válido" })
    return;
  }
  // el modelo guarda el username sin espacios en los extremos
  const usernameGuardado = username.trim()
  if (usernameGuardado === "") {
    res.status(400).json({ errorMessage: "El nombre de usuario es obligatorio" })
    return;
  }
  if (usernameGuardado.length > MAX_USERNAME) {
    res.status(400).json({ errorMessage: `El nombre de usuario no puede superar los ${MAX_USERNAME} caracteres` })
    return;
  }
  if (email.length > MAX_EMAIL) {
    res.status(400).json({ errorMessage: `El email no puede superar los ${MAX_EMAIL} caracteres` })
    return;
  }
  const passwordError = errorDePasswordNueva(password)
  if (passwordError) {
    res.status(400).json({ errorMessage: passwordError })
    return;
  }

  // validar formato de correo electrónico
  // el dominio de nivel superior puede tener más de 4 letras (.online, .museum)
  const emailRegex = /^[\w-\.]+@([\w-]+\.)+[\w-]{2,}$/;
  if (emailRegex.test(email) === false){
    res.status(400).json({ errorMessage: "Debe escribir el email correctamente" })
    return;
  }

  // se reserva antes de la consulta y de bcrypt: ni a la vez se superan los intentos.
  // Un error inesperado (p. ej. la base de datos caída) libera la reserva
  const intento = registrosPorIp.reservar(req.ip)
  if (!intento) {
    res.status(429).json({ errorMessage: "Demasiados registros desde esta conexión. Inténtalo de nuevo más tarde." })
    return;
  }

  try {
    // validar que el usuario sea unico, no este registrado en la db
    const foundUser = await User.findOne({ $or: [{ username }, { email }] });
    if (foundUser) {
      intento.contar()
      // Usar 409 Conflict es más apropiado aquí
      res.status(409).json({ errorMessage: "El nombre de usuario o el email ya están en uso." });
      return;
    }


    // 2. codificar la contraseña
    const hashPassword = await hashDePassword(password)
    // 3. crear el usuario
    const newUser = {
      username: username,
      email: email,
      password: hashPassword,
    }
    await User.create(newUser)
    intento.contar()

    // 4. enviar un mensaje de OK al FE    
    res.status(201).json("Usuario registrado correctamente")

  } catch (error) {
    // dos registros simultáneos pueden pasar los dos la comprobación anterior:
    // el índice único de username/email rechaza el segundo
    if (error.code === 11000) {
      intento.contar()
      res.status(409).json({ errorMessage: "El nombre de usuario o el email ya están en uso." });
      return;
    }
    next(error)        
  } finally {
    intento.soltar()
  }

})

//POST "/api/auth/login" => validar credenciales del usuario
router.post("/login", limitLogin(async (req, res) => {

  const { username, password } = req.body

  // 1. Validaciones de backend
  // validar que todos los campos esten rellenos
  if( !username || !password ){
    res.status(400).json({ errorMessage: "Debe llenar todos los campos" })
    return;
  }
  // solo se aceptan textos: un objeto como {"$gt": ""} llegaría a la consulta como filtro
  if (typeof username !== "string" || typeof password !== "string") {
    res.status(400).json({ errorMessage: "Formato de datos no válido" })
    return;
  }

  // buscar al usuario por su username
  // el esquema tiene trim: Mongoose también recorta el username al buscar,
  // así que " pepe" encuentra a "pepe" (#12, probado en auth.test.mjs)
  const foundUser = await User.findOne({ username: username }, "+sessionVersion")
  if (!(await passwordDeLoginValida(password, foundUser?.password))) {
    return rejectInvalidCredentials(req, res); // Mismo mensaje para no dar pistas
  }

  // 2. crear el TOKEN y enviarlo al cliente. Lleva la versión leída junto con la
  // contraseña: si se cambia mientras tanto, este token ya no vale
  res.status(200).json({ authToken: crearToken(foundUser) })
}))

//GET "/api/auth/verify" => para que el BE le diga al FE si el ususuario ya ha sido validado
router.get("/verify", isAuthenticated, (req, res, next) => {
  res.status(200).json(req.payload)
})

//PATCH "/api/auth/password" => cambiar la contraseña propia y cerrar las demás sesiones
router.patch("/password", isAuthenticated, async (req, res) => {
  const { passwordActual, passwordNueva } = req.body ?? {}

  if (!passwordActual || !passwordNueva) {
    res.status(400).json({ errorMessage: "Debe llenar todos los campos" })
    return;
  }
  if (typeof passwordActual !== "string" || typeof passwordNueva !== "string") {
    res.status(400).json({ errorMessage: "Formato de datos no válido" })
    return;
  }
  const passwordError = errorDePasswordNueva(passwordNueva)
  if (passwordError) {
    res.status(400).json({ errorMessage: passwordError })
    return;
  }
  if (mismaPassword(passwordActual, passwordNueva)) {
    res.status(400).json({ errorMessage: "La contraseña nueva debe ser distinta de la actual" })
    return;
  }

  await conPasswordActual(req, res, passwordActual, async (user) => {
    const password = await hashDePassword(passwordNueva)
    // el hash comprobado va en el filtro: de varios cambios simultáneos solo gana uno
    // y los demás son ya de una sesión cerrada
    const updated = await User.findOneAndUpdate(
      { _id: user._id, password: user.password },
      { $set: { password }, $inc: { sessionVersion: 1 } },
      { returnDocument: "after" }
    ).select("+sessionVersion")
    if (!updated) throw sesionRevocada()
    res.status(200).json({ authToken: crearToken(updated) })
  })
})

//DELETE "/api/auth/me" => borrar la cuenta propia con todos sus datos
router.delete("/me", isAuthenticated, async (req, res) => {
  const { password } = req.body ?? {}

  if (!password) {
    res.status(400).json({ errorMessage: "Debe llenar todos los campos" })
    return;
  }
  if (typeof password !== "string") {
    res.status(400).json({ errorMessage: "Formato de datos no válido" })
    return;
  }

  await conPasswordActual(req, res, password, async (user) => {
    // En una transacción: o se borra todo o nada. Aparcar, desaparcar, crear un coche,
    // guardar un favorito y avisar escriben el usuario en la suya (usarCuenta), así que
    // chocan con este borrado: o terminan antes (y aquí se borra lo que guardaron) o se
    // repiten y ven que la cuenta ya no existe
    const deleted = await mongoose.connection.transaction(async (session) => {
      // el hash comprobado va en el filtro: si la contraseña ha cambiado, no se borra nada
      const filtro = { _id: user._id, password: user.password }
      const cuenta = await User.findOne(filtro, "role", { session }).lean()
      if (!cuenta) throw sesionRevocada()

      // siempre queda un administrador: se escribe otro que lo sea, así que no puede
      // borrarse a la vez que este (uno de los dos se repite y ve el resultado)
      if (cuenta.role === "admin" && !await usarCuenta({ _id: { $ne: user._id }, role: "admin" }, session)) return false

      await User.deleteOne(filtro, { session })
      const coches = await Cars.distinct("_id", { owner: user._id }).session(session)
      await Cars.deleteMany({ owner: user._id }, { session })
      await Calles.updateMany({ coches: { $in: coches } }, { $pull: { coches: { $in: coches } } }, { session })
      await Eventos.deleteMany({ usuario: user._id }, { session })
      return true
    })
    if (!deleted) {
      res.status(409).json({ errorMessage: "Eres el único administrador: nombra a otro antes de borrar tu cuenta" })
      return;
    }
    res.status(200).json({ message: "Cuenta borrada" })
  })
})

module.exports = router