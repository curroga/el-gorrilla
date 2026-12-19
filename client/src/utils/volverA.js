import { matchRoutes } from 'react-router-dom'

// Ruta de vuelta tras entrar o crear cuenta (S2). Viaja en el `state` de la navegación:
// `{ volverA, accionPendiente }`. Solo se aceptan rutas internas de la app.

const RUTAS_DE_SESION = [{ path: '/login' }, { path: '/signup' }]

export function esRutaDeSesion(pathname) {
  return matchRoutes(RUTAS_DE_SESION, { pathname }) !== null
}

export function rutaActual(location) {
  return `${location.pathname}${location.search ?? ''}${location.hash ?? ''}`
}

export function rutaDeVuelta(valor) {
  if (typeof valor !== 'string' || !valor.startsWith('/') || valor.startsWith('//') || valor.includes('\\')) {
    return '/'
  }
  // Comprobar la ruta que verá el navegador, sin modificar el destino original.
  const { pathname } = new URL(`https://interno.invalid${valor}`)
  return esRutaDeSesion(pathname) ? '/' : valor
}

// Estado que se pasa a /login o /signup para volver luego aquí.
export function estadoDeVuelta(volverA, accionPendiente) {
  const estado = { volverA }
  if (accionPendiente) estado.accionPendiente = accionPendiente
  return estado
}

// A dónde ir y con qué estado tras una sesión correcta.
export function destinoTrasEntrar(estado) {
  const accionPendiente = estado?.accionPendiente
  return {
    to: rutaDeVuelta(estado?.volverA),
    state: accionPendiente ? { accionPendiente } : null
  }
}
