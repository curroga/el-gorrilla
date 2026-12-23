import service from './config.service'

const signupService = (newUser) => {
  return service.post("/auth/signup", newUser)
}

const loginService = (userCredentials) =>{
  return service.post("/auth/login", userCredentials)
}

const verifyService = () => {
  return service.get("/auth/verify")
}

// Devuelve un token nuevo: el anterior deja de valer.
const cambiarContrasenaService = ({ passwordActual, passwordNueva }) => {
  return service.patch("/auth/password", { passwordActual, passwordNueva })
}

const borrarCuentaService = (password) => {
  return service.delete("/auth/me", { data: { password } })
}

export {
  signupService,
  loginService,
  verifyService,
  cambiarContrasenaService,
  borrarCuentaService
}