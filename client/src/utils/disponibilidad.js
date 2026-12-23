import { puntoMedio } from '../components/mapa-publico/mapa/geometria'

const HISTORICO = new Map([
  ['normalmente', { orden: 3, estado: 'libre', frase: 'Normalmente hay sitio a esta hora' }],
  ['a_veces', { orden: 4, estado: 'pocas', frase: 'A veces hay sitio' }],
  ['dificil', { orden: 5, estado: 'dificil', frase: 'Suele estar difícil' }]
])

const SIN_DATOS = {
  orden: 7, estado: 'sin-datos', frase: 'Sin datos todavía · ¿nos ayudas?', fuente: 'Nadie ha avisado todavía'
}

function resumenHistorico(dato) {
  const categoria = HISTORICO.get(dato?.categoria)
  return categoria && Number.isInteger(dato.llegadas) && dato.llegadas >= 3
    ? { ...categoria, fuente: `Histórico de esta franja · basado en ${dato.llegadas} llegadas`,
        ficha: `${categoria.frase} · basado en ${dato.llegadas} llegadas` }
    : null
}

function senalPublica(dato) {
  if (dato?.nivel === '2' && dato.tipo === 'historico') return resumenHistorico(dato) ?? SIN_DATOS
  if (!Number.isInteger(dato?.minutos) || dato.minutos < 0) return SIN_DATOS

  const hace = `hace ${dato.minutos} min`
  const ahora = dato.minutos === 0 ? 'ahora mismo' : null
  const fraseReciente = (texto) => ({
    frase: `${texto} ${hace}`,
    fraseFicha: ahora && `${texto} ${ahora}`
  })
  if (dato.nivel === '1' && dato.tipo === 'hueco_avisado') {
    const fuenteFicha = 'Avisado por un vecino'
    return { orden: 0, estado: 'libre', ...fraseReciente('Hueco avisado'),
      fuente: `${fuenteFicha} · ${dato.minutos} min`, fuenteFicha }
  }
  if (dato.nivel === '1b' && dato.tipo === 'huecos_vistos') {
    const fuente = 'Respuesta de un vecino al aparcar'
    if (dato.valor === 'varios') {
      return { orden: 1, estado: 'pocas', ...fraseReciente('Un vecino vio varios huecos'), fuente }
    }
    if (dato.valor === 'pocos') {
      return { orden: 2, estado: 'pocas', ...fraseReciente('Un vecino vio 1-2 huecos'), fuente }
    }
    if (dato.valor === 'ninguno') {
      return { orden: 6, estado: 'dificil', frase: `Hace ${dato.minutos} min no había sitio`,
        fraseFicha: ahora && `Un vecino no vio huecos ${ahora}`, fuente }
    }
  }
  return SIN_DATOS
}

function posicionValida(posicion) {
  return Array.isArray(posicion) && posicion.length === 2 && posicion.every(Number.isFinite)
    && Math.abs(posicion[0]) <= 90 && Math.abs(posicion[1]) <= 180
}

// Un trazado roto no debe romper el mapa: la calle se queda como si no lo tuviera.
function trazadoValido(trazado) {
  return Array.isArray(trazado) && trazado.length >= 2 && trazado.every(posicionValida)
}

export function callesParaElMapa(datos) {
  return datos.flatMap((calle) => {
    if (typeof calle?._id !== 'string' || typeof calle.name !== 'string') return []
    const trazado = trazadoValido(calle.trazado) ? calle.trazado : null
    return [{
      id: calle._id,
      nombre: calle.name,
      posicion: posicionValida(calle.positionMarker) ? calle.positionMarker : trazado && puntoMedio(trazado),
      trazado,
      senal: senalPublica(calle.disponibilidad),
      historico: resumenHistorico(calle.historico)
    }]
  }).sort((a, b) => a.senal.orden - b.senal.orden || a.nombre.localeCompare(b.nombre, 'es'))
}
