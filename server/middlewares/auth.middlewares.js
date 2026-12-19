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

const isAuthenticated = [validateToken, async (req, res, next) => {
  const user = await User.findById(req.payload._id).select("role")
  if (!user) {
    throw new UnauthorizedError("revoked_token", { message: "La cuenta ya no existe" })
  }

  req.payload.role = user.role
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
  isAdmin    
} 
