import { useEffect, useRef } from 'react'
import { latLngBounds, point } from 'leaflet'
import { useMap } from 'react-leaflet'
import { areaLibre } from './geometria'

// Aire alrededor de las calles encuadradas, para que quepan sus símbolos y nombres.
const AIRE = [64, 48]
// Una pantalla casi tapada también necesita un hueco con el que calcular el encuadre.
const HUECO_MINIMO = 60
const ZOOM_INICIAL = 17
const ZOOM_ELEGIDA = 16

const puntosDe = ({ trazado, posicion }) => trazado ?? (posicion ? [posicion] : [])
const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

// Área que queda a la vista y píxeles que hay que dejar a cada lado al encuadrar en ella.
function encuadre(mapa, margen) {
  const tamano = mapa.getSize()
  const libre = areaLibre(tamano, margen)
  const area = { ...libre, w: Math.max(HUECO_MINIMO, libre.w), h: Math.max(HUECO_MINIMO, libre.h) }
  // Con poco sitio el aire también encoge: nunca puede comerse el área entera.
  const [x, y] = [Math.min(AIRE[0], area.w / 4), Math.min(AIRE[1], area.h / 4)]
  return { tamano, area, relleno: point(tamano.x - area.w + 2 * x, tamano.y - area.h + 2 * y) }
}

function centrar(mapa, puntos, margen, { minimo, maximo = Infinity, animate }) {
  const limites = latLngBounds(puntos)
  const { tamano, area, relleno } = encuadre(mapa, margen)
  const zoom = Math.min(mapa.getBoundsZoom(limites, false, relleno), Math.max(mapa.getZoom(), minimo), maximo)
  const centro = mapa.project(limites.getCenter(), zoom)
    .add(tamano.divideBy(2)).subtract([area.x + area.w / 2, area.y + area.h / 2])
  mapa.setView(mapa.unproject(centro, zoom), zoom, { animate, duration: 0.25 })
}

/**
 * Mueve el mapa solo por algo que ha hecho la persona o la primera vez que hay calles: al elegir
 * una, al cambiar el alto de su ficha (la taparía) y al pedir su ubicación. Ni un refresco, ni las
 * paradas de la hoja, ni un aviso que aparece arriba deshacen la vista que tenga.
 */
export default function Camara({ calles, elegida, margen, ubicacion }) {
  const mapa = useMap()
  const encuadrado = useRef(false)
  const centrada = useRef(null)
  const { top, right, bottom, left } = margen

  useEffect(() => {
    const calle = calles.find(({ id }) => id === elegida)
    const puntos = calle ? puntosDe(calle) : []
    if (puntos.length) {
      const clave = `${elegida},${bottom}`
      if (centrada.current === clave) return
      // El hueco del mapa puede haber cambiado en este mismo render: Leaflet aún tiene el tamaño anterior.
      mapa.invalidateSize({ pan: false })
      // Solo se aleja si la calle no cabe y solo se acerca si estaba demasiado lejos para distinguirla.
      centrar(mapa, puntos, { top, right, bottom, left },
        { minimo: ZOOM_ELEGIDA, animate: encuadrado.current && !sinMovimiento() })
      centrada.current = clave
      encuadrado.current = true
      return
    }
    centrada.current = null
    if (encuadrado.current) return
    const mejores = calles.filter(({ posicion }) => posicion).slice(0, 3).flatMap(puntosDe)
    if (!mejores.length) return
    mapa.invalidateSize({ pan: false })
    centrar(mapa, mejores, { top, right, bottom, left }, { minimo: ZOOM_INICIAL, maximo: ZOOM_INICIAL, animate: false })
    encuadrado.current = true
  }, [calles, elegida, top, right, bottom, left, mapa])

  // Cada lectura trae una posición nueva, aunque sea el mismo sitio: pulsar otra vez vuelve a centrar.
  useEffect(() => {
    if (!ubicacion) return
    centrar(mapa, [ubicacion], margen, { minimo: ZOOM_ELEGIDA, animate: !sinMovimiento() })
  // `margen` solo se lee: que cambie no vuelve a llevar el mapa a la persona.
  }, [mapa, ubicacion])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(() => mapa.invalidateSize())
    observador.observe(mapa.getContainer())
    return () => observador.disconnect()
  }, [mapa])

  return null
}
