import { useRef } from 'react'
import L from 'leaflet'
import { MapContainer, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export const iconoCalle = L.icon({
  iconUrl: '/marker-icon.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [0, -36]
})

export default function MapaCalle({ center, zoom, seleccionar, children }) {
  const ref = useRef(null)
  const mapa = (
    <MapContainer ref={ref} center={center} zoom={zoom} scrollWheelZoom className="calles-mapa">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {children}
    </MapContainer>
  )

  if (!seleccionar) return mapa

  function seleccionarCentro() {
    if (!ref.current) return
    const { lat, lng } = ref.current.getCenter()
    seleccionar([lat, lng])
  }

  return (
    <div className="calles-selector-mapa">
      <p>Con el mapa enfocado, usa las flechas y el zoom para colocar la cruz.</p>
      <div className="calles-mapa-con-centro">
        {mapa}
        <span className="calles-mapa-centro" aria-hidden="true">+</span>
      </div>
      <button type="button" className="calles-boton" onClick={seleccionarCentro}>Usar el centro del mapa</button>
      <p className="calles-secundario" role="status">Coordenadas: {center.map((valor) => Number(valor).toFixed(6)).join(', ')}</p>
    </div>
  )
}
