// Paradas de la hoja del móvil, en píxeles. Puro: entran las medidas, sale dónde se queda.
// Siempre van de menor a mayor, y solo están las que se distinguen entre sí.

const RESUMEN = 272
// El asa y una línea: se ve todo el mapa que se puede sin que la lista parezca haber desaparecido.
const RECOGIDA = 84
const MEDIANA = 460
// Mapa que queda siempre a la vista sobre la ficha y sobre la hoja mediana.
export const MAPA_VISIBLE = 170
// La barra flotante y su separación (`.mapa-flota` empieza ahí): sin estar completa, la hoja no se
// mete debajo, que taparía el asa.
const BARRA = 72
// Píxeles por milisegundo a partir de los que soltar es lanzar.
const LANZAMIENTO = 0.4

/**
 * resumen: alto de la hoja con las tres mejores; todo: alto con todas las calles (0 = sin medir).
 * recogible: hay una línea que enseñar con la hoja recogida.
 */
export function paradasDeLista({ alto, resumen, todo, recogible = false }) {
  const minima = Math.min(resumen || RESUMEN, Math.floor(alto * 0.6))
  const tope = Math.max(Math.min(MEDIANA, alto - MAPA_VISIBLE), Math.round(minima + (alto - minima) / 4))
  const media = Math.min(tope, todo || MEDIANA)
  return {
    ...(recogible && minima > RECOGIDA * 1.5 && { recogida: RECOGIDA }),
    minima,
    ...(media > minima && { media }),
    total: alto
  }
}

/**
 * La ficha se abre al alto de su contenido; solo crece si no cabe entero.
 * resumen: alto hasta sus acciones (0 = sin medir). En un móvil apaisado ceden antes los píxeles de
 * mapa que el rótulo y los botones; si ni así caben, asoma algo de mapa y se llega desplazando.
 */
export function paradasDeFicha({ alto, todo, resumen }) {
  const tope = Math.max(alto - MAPA_VISIBLE, Math.min(resumen || RESUMEN, Math.max(alto - BARRA, Math.floor(alto * 0.6))))
  return !todo || todo <= tope ? { media: Math.min(tope, todo || MEDIANA) } : { media: tope, total: alto }
}

/**
 * Parada al soltar el asa; velocidad en px/ms, positiva al crecer.
 * Devuelve null cuando el gesto cierra la hoja (solo si es `cerrable`).
 */
export function alSoltar({ paradas, altura, velocidad, cerrable = false }) {
  const nombres = Object.keys(paradas)
  if (velocidad > LANZAMIENTO) return nombres.find((nombre) => paradas[nombre] > altura) ?? nombres.at(-1)
  if (velocidad < -LANZAMIENTO) {
    return nombres.findLast((nombre) => paradas[nombre] < altura) ?? (cerrable ? null : nombres[0])
  }
  if (cerrable && altura < paradas[nombres[0]] / 2) return null
  return nombres.reduce((a, b) => Math.abs(paradas[b] - altura) < Math.abs(paradas[a] - altura) ? b : a)
}

export function contigua(paradas, actual, paso) {
  const nombres = Object.keys(paradas)
  return nombres[Math.max(0, Math.min(nombres.length - 1, nombres.indexOf(actual) + paso))]
}
