const MINUTO = 60_000
const DOCE_HORAS = 12 * 60 * MINUTO

export const RESPUESTAS_LLEGADA = [
  { texto: 'Había sitio', evento: { tipo: 'habia_sitio' } },
  { texto: 'No había sitio', evento: { tipo: 'no_habia_sitio' } }
]

export function minutosDelAviso(dato) {
  const reciente = (dato?.nivel === '1' && dato.tipo === 'hueco_avisado')
    || (dato?.nivel === '1b' && dato.tipo === 'huecos_vistos')
  return reciente && Number.isInteger(dato.minutos) && dato.minutos >= 0 ? dato.minutos : null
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
