import { puntoMedio } from '../components/mapa-publico/mapa/geometria'
import { edadDelAviso } from './avisosMapa'
import { metrosHasta } from './distancia'

const HISTORICO = new Map([
  ['normalmente', { orden: 3, estado: 'libre', frase: 'Normalmente hay sitio a esta hora' }],
  ['a_veces', { orden: 4, estado: 'pocas', frase: 'A veces hay sitio' }],
  ['dificil', { orden: 5, estado: 'dificil', frase: 'Suele estar difícil' }]
])

const SIN_DATOS = { orden: 7, estado: 'sin-datos', frase: 'Sin datos todavía · ¿nos ayudas?' }

function historicoValido(dato) {
  const categoria = HISTORICO.get(dato?.categoria)
  return categoria && Number.isInteger(dato.llegadas) && dato.llegadas >= 3
    ? { senal: categoria, texto: `${categoria.frase} · basado en ${dato.llegadas} llegadas` } : null
}

// Señal de un aviso reciente con los minutos que tiene ahora, o null si no se reconoce.
function senalDelAviso({ tipo, valor }, minutos) {
  const ahora = minutos === 0 ? 'ahora mismo' : null
  const conTiempo = (texto) => ({ frase: `${texto} hace ${minutos} min`, fraseFicha: ahora && `${texto} ${ahora}` })
  if (tipo === 'hueco_avisado') {
    return { orden: 0, estado: 'libre', ...conTiempo('Hueco avisado'), fuente: 'Avisado por un vecino' }
  }
  const fuente = 'Respuesta de un vecino al aparcar'
  if (valor === 'varios') return { orden: 1, estado: 'pocas', ...conTiempo('Un vecino vio varios huecos'), fuente }
  if (valor === 'pocos') return { orden: 2, estado: 'pocas', ...conTiempo('Un vecino vio 1-2 huecos'), fuente }
  if (valor === 'ninguno') {
    return { orden: 6, estado: 'dificil', frase: `Hace ${minutos} min no había sitio`,
      fraseFicha: ahora && `Un vecino no vio huecos ${ahora}`, fuente }
  }
  return null
}

function posicionValida(posicion) {
  return Array.isArray(posicion) && posicion.length === 2 && posicion.every(Number.isFinite)
    && Math.abs(posicion[0]) <= 90 && Math.abs(posicion[1]) <= 180
}

// Un trazado roto no debe romper el mapa: la calle se queda como si no lo tuviera.
function trazadoValido(trazado) {
  return Array.isArray(trazado) && trazado.length >= 2 && trazado.every(posicionValida)
}

/**
 * Calles listas para pintar, de más a menos posibilidad de encontrar sitio.
 * minutos: los pasados desde que se leyeron los datos; los avisos envejecen y caducan con ellos.
 * ubicacion: [lat, lng] de la persona, si la ha dado; a igual posibilidad van antes las cercanas.
 */
export function callesParaElMapa(datos, { minutos = 0, ubicacion = null } = {}) {
  return datos.flatMap((calle) => {
    if (typeof calle?._id !== 'string' || typeof calle.name !== 'string') return []
    const { disponibilidad } = calle
    const trazado = trazadoValido(calle.trazado) ? calle.trazado : null
    const posicion = posicionValida(calle.positionMarker) ? calle.positionMarker : trazado && puntoMedio(trazado)
    const historico = historicoValido(calle.historico)
      ?? (disponibilidad?.nivel === '2' ? historicoValido(disponibilidad) : null)
    const edad = edadDelAviso(disponibilidad, minutos)
    const aviso = edad && !edad.caducado ? senalDelAviso(disponibilidad, edad.minutos) : null
    return [{
      id: calle._id,
      nombre: calle.name,
      posicion,
      trazado,
      metros: ubicacion && posicion ? metrosHasta(ubicacion, trazado ?? [posicion]) : null,
      senal: aviso ?? historico?.senal ?? SIN_DATOS,
      historico: historico?.texto ?? null,
      vivo: aviso !== null,
      caducado: edad?.caducado ?? false
    }]
  }).sort((a, b) => a.senal.orden - b.senal.orden
    || (a.metros ?? Infinity) - (b.metros ?? Infinity) || a.nombre.localeCompare(b.nombre, 'es'))
}
