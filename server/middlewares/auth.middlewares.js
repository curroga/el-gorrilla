const { expressjwt: jwt, UnauthorizedError } = require("express-jwt")
const User = require("../models/User.model.js")

const validateToken = jwt({
  secret: process.env.TOKEN_SECRET,
  algorithms: ["HS256"],
  requestProperty: "payload",
  getToken: (req) => { // esto es donde va a venir la info TOKEN
    if(req.headers === undefined || req.headers.authorization === undefined){
      return null
    }

    const tokenArr = req.headers.authorization.split(" ")
    const tokenType = tokenArr[0]
    const token = tokenArr[1]
    if(tokenType !== "Bearer"){
      return null;
    }
    return token
  }
})

// 401 de una sesión que ya no vale: cuenta borrada o contraseña cambiada
const sesionRevocada = () => new UnauthorizedError("revoked_token", { message: "La sesión ya no es válida" })

// Escribe la cuenta dentro de la transacción (un contador interno, sin cambiar nada
// visible), para que choque con cualquier otra que también la escriba o la borre:
// MongoDB repite una de las dos, que ve el resultado de la otra. Devuelve false si
// ninguna cuenta cumple el filtro.
async function usarCuenta(filtro, session) {
  const { matchedCount } = await User.updateOne(filtro, { $inc: { carsVersion: 1 } }, { session, timestamps: false })
  return matchedCount > 0
}

// Para lo que guarda un usuario con sesión: si su cuenta se ha borrado mientras tanto,
// 401 y la transacción no guarda nada
async function usarCuentaPropia(req, session) {
  if (!await usarCuenta({ _id: req.payload._id }, session)) throw sesionRevocada()
}

const isAuthenticated = [validateToken, async (req, res, next) => {
  // la versión de sesión es interna: sale del payload, que GET /verify devuelve entero.
  // Los tokens emitidos antes de existir este dato no la llevan: cuentan como 0
  const { sessionVersion = 0, ...payload } = req.payload
  const user = await User.findById(payload._id).select("role +sessionVersion")
  if (!user || (user.sessionVersion ?? 0) !== sessionVersion) throw sesionRevocada()

  req.sessionVersion = sessionVersion
  req.payload = { ...payload, role: user.role }
  next()
}]

const isAdmin = (req, res, next) => {
  if(req.payload.role !== "admin"){
    res.status(403).json({errorMessage: "No eres Admin"})
    return;
  } else {
    next()
  }
}
module.exports = {
  isAuthenticated,
  isAdmin,
  sesionRevocada,
  usarCuenta,
  usarCuentaPropia
} 
