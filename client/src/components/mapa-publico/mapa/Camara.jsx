import { useEffect, useRef } from 'react'
import { latLngBounds, point } from 'leaflet'
import { useMap } from 'react-leaflet'
import { areaLibre } from './geometria'

// Aire alrededor de las calles encuadradas, para que quepan sus símbolos y nombres.
const AIRE = [64, 48]
const ZOOM_INICIAL = 17
const ZOOM_ELEGIDA = 16

const puntosDe = ({ trazado, posicion }) => trazado ?? (posicion ? [posicion] : [])
const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

function centrar(mapa, puntos, margen, animate) {
  const limites = latLngBounds(puntos)
  const tamano = mapa.getSize()
  const area = areaLibre(tamano, margen)
  const relleno = point(tamano.x - area.w + 2 * AIRE[0], tamano.y - area.h + 2 * AIRE[1])
  // Solo se aleja si la calle no cabe y solo se acerca si estaba demasiado lejos para distinguirla.
  const zoom = Math.min(mapa.getBoundsZoom(limites, false, relleno), Math.max(mapa.getZoom(), ZOOM_ELEGIDA))
  const centro = mapa.project(limites.getCenter(), zoom)
    .add(tamano.divideBy(2)).subtract([area.x + area.w / 2, area.y + area.h / 2])
  mapa.setView(mapa.unproject(centro, zoom), zoom, { animate, duration: 0.25 })
}

// Mueve el mapa solo en dos momentos: la primera vez que hay calles y al elegir una.
export default function Camara({ calles, elegida, margen }) {
  const mapa = useMap()
  const encuadrado = useRef(false)
  const centrada = useRef(null)
  const { top, right, bottom, left } = margen

  useEffect(() => {
    const calle = calles.find(({ id }) => id === elegida)
    const puntos = calle ? puntosDe(calle) : []
    // La hoja puede haber cambiado de alto en este mismo render: Leaflet aún tiene el tamaño anterior.
    if (puntos.length) {
      const clave = [elegida, top, right, bottom, left].join()
      if (centrada.current === clave) return
      mapa.invalidateSize({ pan: false })
      centrar(mapa, puntos, { top, right, bottom, left }, encuadrado.current && !sinMovimiento())
      centrada.current = clave
      encuadrado.current = true
      return
    }
    centrada.current = null
    if (encuadrado.current) return
    const mejores = calles.filter(({ posicion }) => posicion).slice(0, 3).flatMap(puntosDe)
    if (!mejores.length) return
    mapa.invalidateSize({ pan: false })
    mapa.fitBounds(mejores, {
      paddingTopLeft: [left + AIRE[0], top + AIRE[1]],
      paddingBottomRight: [right + AIRE[0], bottom + AIRE[1]],
      maxZoom: ZOOM_INICIAL,
      animate: false
    })
    encuadrado.current = true
  }, [calles, elegida, top, right, bottom, left, mapa])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(() => mapa.invalidateSize())
    observador.observe(mapa.getContainer())
    return () => observador.disconnect()
  }, [mapa])

  return null
}
