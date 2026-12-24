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

function areaVisible(mapa, margen) {
  const libre = areaLibre(mapa.getSize(), margen)
  return { ...libre, w: Math.max(HUECO_MINIMO, libre.w), h: Math.max(HUECO_MINIMO, libre.h) }
}

// Con poco alto los controles pasan a varias columnas y ocupan medio mapa: hay que apartarse de ellos.
function anchoDeControles(mapa) {
  const contenedor = mapa.getContainer()
  const lados = [...contenedor.querySelectorAll('.mapa-controles button')].map((boton) => boton.getBoundingClientRect().left)
  const izquierda = Math.min(...lados)
  return lados.every((lado) => lado === izquierda) ? 0
    : mapa.getSize().x - (izquierda - contenedor.getBoundingClientRect().left)
}

const centroDe = ({ x, y, w, h }) => [x + w / 2, y + h / 2]

// Lleva `punto` al centro del área visible.
function llevar(mapa, punto, zoom, area, opciones) {
  const centro = mapa.project(punto, zoom).add(mapa.getSize().divideBy(2)).subtract(centroDe(area))
  mapa.setView(mapa.unproject(centro, zoom), zoom, opciones)
}

function centrar(mapa, puntos, margen, { minimo, maximo = Infinity, animate }) {
  const limites = latLngBounds(puntos)
  const tamano = mapa.getSize()
  const area = areaVisible(mapa, margen)
  // Con poco sitio el aire también encoge: nunca puede comerse el área entera.
  const aire = [Math.min(AIRE[0], area.w / 4), Math.min(AIRE[1], area.h / 4)]
  // Píxeles que hay que dejar libres en total a lo ancho y a lo alto.
  const relleno = point(tamano.x - area.w + 2 * aire[0], tamano.y - area.h + 2 * aire[1])
  const zoom = Math.min(mapa.getBoundsZoom(limites, false, relleno), Math.max(mapa.getZoom(), minimo), maximo)
  llevar(mapa, limites.getCenter(), zoom, area, { animate, duration: 0.25 })
}

/**
 * Mueve el mapa solo por algo que ha hecho la persona o la primera vez que hay calles: al elegir
 * una, al cambiar el alto de su ficha (la taparía) y al pedir su ubicación. Ni un refresco, ni las
 * paradas de la hoja, ni un aviso que aparece arriba deshacen la vista que tenga. Con el panel, donde
 * los avisos salen abajo, solo la aparta el que podría tapar la calle elegida, no el que se cierra.
 */
export default function Camara({ calles, elegida, margen, panel, ubicacion }) {
  const mapa = useMap()
  const encuadrado = useRef(false)
  // Cómo se colocó la elegida: { elegida, panel, margen, cruzada } o null.
  const vista = useRef(null)
  const { top, right, left } = margen
  const bottom = Math.max(margen.bottom, margen.aviso ?? 0)

  useEffect(() => {
    const calle = calles.find(({ id }) => id === elegida)
    const puntos = calle ? puntosDe(calle) : []
    if (puntos.length) {
      const antes = vista.current
      const misma = antes?.elegida === elegida
      const mismoAncho = misma && antes.panel === panel
      if (mismoAncho && antes.margen.bottom === bottom) return
      // Lo que tapa el mapa se mide después de cambiar de ancho: esos ajustes también son del cruce.
      const cruzada = misma && (antes.cruzada || !mismoAncho)
      const centro = misma && mapa.containerPointToLatLng(centroDe(areaVisible(mapa, antes.margen)))
      // El hueco del mapa puede haber cambiado en este mismo render: Leaflet aún tiene el tamaño anterior.
      mapa.invalidateSize({ pan: false })
      const despejado = { top, right: Math.max(right, anchoDeControles(mapa)), bottom, left }
      vista.current = { elegida, panel, margen: despejado, cruzada }
      if (mismoAncho && panel && bottom < antes.margen.bottom) return
      if (cruzada) {
        // Al pasar de móvil a escritorio, o al revés, sigue en el centro lo que ya estaba en él.
        llevar(mapa, centro, mapa.getZoom(), areaVisible(mapa, despejado), { animate: false })
        return
      }
      // Solo se aleja si la calle no cabe y solo se acerca si estaba demasiado lejos para distinguirla.
      centrar(mapa, puntos, despejado, { minimo: ZOOM_ELEGIDA, animate: encuadrado.current && !sinMovimiento() })
      encuadrado.current = true
      return
    }
    vista.current = null
    if (encuadrado.current) return
    const mejores = calles.filter(({ posicion }) => posicion).slice(0, 3).flatMap(puntosDe)
    if (!mejores.length) return
    mapa.invalidateSize({ pan: false })
    centrar(mapa, mejores, { top, right, bottom, left }, { minimo: ZOOM_INICIAL, maximo: ZOOM_INICIAL, animate: false })
    encuadrado.current = true
  }, [calles, elegida, panel, top, right, bottom, left, mapa])

  // Cada lectura trae una posición nueva, aunque sea el mismo sitio: pulsar otra vez vuelve a centrar.
  useEffect(() => {
    if (!ubicacion) return
    centrar(mapa, [ubicacion], { top, right, bottom, left }, { minimo: ZOOM_ELEGIDA, animate: !sinMovimiento() })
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
