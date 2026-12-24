export const MAX_PUNTOS = 100
export const UN_SOLO_PUNTO_MSG = 'No se ha guardado: el trazado tiene un solo punto.'

// 6 decimales son unos 10 cm: de sobra para una calle.
export const redondear = ({ lat, lng }) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))]

const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// La parte de la petición que habla del trazado: vacía si no ha cambiado, para no reescribir
// lo guardado, y null si se ha borrado.
export function cambioDeTrazado(trazado, guardado = []) {
  if (iguales(trazado, guardado)) return {}
  return { trazado: trazado.length ? trazado.map(([lat, lng]) => redondear({ lat, lng })) : null }
}
