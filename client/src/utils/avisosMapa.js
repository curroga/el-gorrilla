const MINUTO = 60_000
const DOCE_HORAS = 12 * 60 * MINUTO

// Minutos que cuenta un aviso: es `ventanaAvisosMin` de server/services/disponibilidad.js.
// Se repite aquí para que caduque también sin conexión, cuando el servidor no puede decirlo.
export const VENTANA_AVISOS_MIN = 15

export const RESPUESTAS_LLEGADA = [
  { texto: 'Sí, había', evento: { tipo: 'habia_sitio' } },
  { texto: 'No había', evento: { tipo: 'no_habia_sitio' } }
]

export function minutosDelAviso(dato) {
  const reciente = (dato?.nivel === '1' && dato.tipo === 'hueco_avisado')
    || (dato?.nivel === '1b' && dato.tipo === 'huecos_vistos')
  return reciente && Number.isInteger(dato.minutos) && dato.minutos >= 0 ? dato.minutos : null
}

// Edad de un aviso `transcurridos` minutos después de leerlo, o null si el dato no es un aviso.
export function edadDelAviso(dato, transcurridos) {
  const leidos = minutosDelAviso(dato)
  if (leidos === null) return null
  const minutos = leidos + transcurridos
  return { minutos, caducado: minutos >= VENTANA_AVISOS_MIN }
}

export function haceCuanto(minutos) {
  if (minutos < 1) return 'hace un momento'
  return minutos < 60 ? `hace ${minutos} min` : `hace ${Math.floor(minutos / 60)} h`
}

// Identifica un aviso reciente por su clase y su momento estimado (la API da minutos redondeados).
export function avisoDelDato(dato, recibidaEn) {
  const minutos = minutosDelAviso(dato)
  if (minutos === null) return null
  return { clase: `${dato.nivel}:${dato.tipo}:${dato.valor ?? ''}`, momento: recibidaEn - minutos * MINUTO }
}

export function mismoAviso(a, b) {
  return Boolean(a && b) && a.clase === b.clase && Math.abs(a.momento - b.momento) <= 2 * MINUTO
}

const clavePreguntaHuecos = (usuarioId) => `mapa-pregunta-huecos:${usuarioId}`

// Al borrar la cuenta: es el único dato local con el id del usuario, aparte del token.
export function olvidarPreguntaHuecos(usuarioId) {
  try {
    localStorage.removeItem(clavePreguntaHuecos(usuarioId))
  } catch {
    // Sin acceso al almacenamiento tampoco hay nada guardado.
  }
}

export function reservarPreguntaHuecos(usuarioId, minutos, recibidaEn, aparcadoEn) {
  if (!usuarioId) return false
  // La API redondea hacia abajo; se usa la edad conocida más el tiempo desde que se recibió.
  if (minutos !== null && minutos * MINUTO + Math.max(0, aparcadoEn - recibidaEn) < 10 * MINUTO) return false
  const clave = clavePreguntaHuecos(usuarioId)
  const dia = new Date(Date.now()).toDateString()
  try {
    if (localStorage.getItem(clave) === dia) return false
    localStorage.setItem(clave, dia)
    return true
  } catch {
    // Si no podemos garantizar el límite, omitimos la pregunta opcional.
    return false
  }
}

export function aparcadosPropios(coches, calles) {
  if (!Array.isArray(calles)) return []
  const ahora = Date.now()
  return coches.flatMap(({ _id, modelo, matricula, aparcadoDesde }) => {
    if (typeof _id !== 'string') return []
    const calle = calles.find(({ coches }) => Array.isArray(coches)
      && coches.some((miembro) => (typeof miembro === 'string' ? miembro : miembro?._id) === _id))
    if (typeof calle?._id !== 'string') return []
    const desde = typeof aparcadoDesde === 'string' ? Date.parse(aparcadoDesde) : NaN
    return [{ cocheId: _id, calleId: calle._id, modelo, matricula, antiguo: ahora - desde > DOCE_HORAS }]
  })
}
