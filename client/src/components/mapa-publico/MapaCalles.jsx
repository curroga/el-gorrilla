import { useEffect, useMemo, useRef } from 'react'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'
import { divIcon } from 'leaflet'
import { trazos } from './SimboloEstado'
import 'leaflet/dist/leaflet.css'

const CENTRO_MACARENA = [37.402, -5.989]
const ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

function Encuadre({ calles }) {
  const mapa = useMap()
  const ajustado = useRef(false)

  useEffect(() => {
    const posiciones = calles.flatMap(({ posicion }) => posicion ? [posicion] : [])
    if (!ajustado.current && posiciones.length > 0) {
      ajustado.current = true
      mapa.fitBounds(posiciones, { padding: [42, 42], maxZoom: 16, animate: false })
    }
  }, [calles, mapa])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(() => mapa.invalidateSize())
    observador.observe(mapa.getContainer())
    return () => observador.disconnect()
  }, [mapa])

  return null
}

function MarcadorCalle({ calle: { id, nombre, posicion, senal: { frase, estado } }, alElegir }) {
  const icono = useMemo(() => {
    const boton = document.createElement('button')
    boton.type = 'button'
    boton.setAttribute('aria-label', `${nombre}: ${frase}`)
    // Solo SVG propio. El nombre del servidor no entra en el HTML.
    boton.innerHTML = `<svg class="mapa-simbolo" width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path class="mapa-estado-${estado}" d="${trazos[estado]}"/></svg>`
    boton.append(document.createTextNode(nombre))
    return divIcon({ html: boton, className: 'mapa-pin', iconSize: [44, 44] })
  }, [nombre, frase, estado])

  return <Marker position={posicion} icon={icono} keyboard={false} eventHandlers={{ click: () => alElegir(id) }} />
}

export default function MapaCalles({ calles, alElegir }) {
  return (
    <section className="mapa-superficie" aria-label="Mapa de la Macarena">
      <MapContainer center={CENTRO_MACARENA} zoom={15} zoomSnap={0.25} maxZoom={19} scrollWheelZoom={false}
        style={{ position: 'absolute', inset: 0 }}>
        <TileLayer
          attribution={ATRIBUCION}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="mapa-teselas"
        />
        <Encuadre calles={calles} />
        {calles.map((calle) => calle.posicion &&
          <MarcadorCalle key={calle.id} calle={calle} alElegir={alElegir} />)}
      </MapContainer>
    </section>
  )
}
