const router = require("express").Router();
const User = require("../models/User.model.js");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {isAuthenticated} = require("../middlewares/auth.middlewares.js");
const { limitLogin, rejectInvalidCredentials } = require("../middlewares/loginThrottle.js");
const { crearLimitador } = require("../middlewares/limitador.js");

// registros por IP (req.ip) y hora: cuentan los creados y los 409
const registrosPorIp = crearLimitador({ max: 10, ventanaMs: 60 * 60_000 });

// longitudes máximas al registrarse; bcrypt solo usa los primeros 72 bytes de la contraseña
const MAX_USERNAME = 30
const MAX_EMAIL = 254
const MAX_PASSWORD_BYTES = 72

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
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    res.status(400).json({ errorMessage: `La contraseña es demasiado larga: máximo ${MAX_PASSWORD_BYTES} caracteres (las tildes, la ñ y los emojis ocupan más de uno)` })
    return;
  }
  // validar la fuerza de la contraseña
  const passwordRegex = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[a-zA-Z]).{8,}$/gm;
  if (passwordRegex.test(password) === false) {
    res.status(400).json({ errorMessage: "La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número" })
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
    const salt = await bcrypt.genSalt(12)
    const hashPassword = await bcrypt.hash(password, salt)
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
  const foundUser = await User.findOne({ username: username })
  if (foundUser === null || !(await bcrypt.compare(password, foundUser.password))) {
    return rejectInvalidCredentials(req, res); // Mismo mensaje para no dar pistas
  }

  // 2. crear el TOKEN (algo parecido a la sesion) y enviarlo al cliente

  // payload es la info del usuario dueño del TOKEN
  const payload = {
    _id: foundUser._id,
    username: foundUser.username,
    email: foundUser.email,
    role: foundUser.role
  }

  const authToken = jwt.sign(
    payload,
    process.env.TOKEN_SECRET,
    { algorithm: "HS256", expiresIn: "3h"}
  )

  // enviar el token al cliente
  res.status(200).json({ authToken: authToken})
}))

//GET "/api/auth/verify" => para que el BE le diga al FE si el ususuario ya ha sido validado
router.get("/verify", isAuthenticated, (req, res, next) => {
  res.status(200).json(req.payload)
})


module.exports = router