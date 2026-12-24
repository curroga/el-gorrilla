import { distanciaATramo } from '../components/mapa-publico/mapa/geometria'

const METROS_POR_GRADO = 111_320

// Metros desde `origen` hasta el punto más cercano de una calle: su trazado o su único punto.
// A la escala de un pueblo basta con aplanar el suelo alrededor de la persona.
export function metrosHasta([lat, lng], puntos) {
  const porLongitud = METROS_POR_GRADO * Math.cos(lat * Math.PI / 180)
  const plano = puntos.map(([a, b]) => [(b - lng) * porLongitud, (a - lat) * METROS_POR_GRADO])
  if (plano.length === 1) return Math.hypot(...plano[0])
  return Math.min(...plano.slice(1).map((punto, i) => distanciaATramo([0, 0], plano[i], punto)))
}

// El móvil no afina más de unos metros: se redondea para no prometer una precisión que no hay.
export function textoDistancia(metros) {
  const redondos = Math.max(10, Math.round(metros / 10) * 10)
  if (redondos < 1000) return `a ${redondos} m`
  const km = metros / 1000
  return `a ${km.toLocaleString('es', { maximumFractionDigits: km < 9.95 ? 1 : 0 })} km`
}
