import { forwardRef } from 'react'
import L from 'leaflet'
import { MapContainer, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export const iconoCalle = L.icon({
  iconUrl: '/marker-icon.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [0, -36]
})

// maxZoom: una calle muy corta no debe abrirse tan cerca que no se reconozca.
export const ENCUADRE = { padding: [32, 32], maxZoom: 18 }

// El crédito obligatorio es el de OpenStreetMap; el de Leaflet y su bandera sobran.
const sinPrefijo = ({ target }) => target.attributionControl.setPrefix(false)

// Sin `center`, el mapa se abre encuadrando `limites` (una lista de puntos).
const MapaCalle = forwardRef(function MapaCalle({ center, zoom, limites, children }, ref) {
  return (
    <MapContainer ref={ref} center={center} zoom={zoom} bounds={limites} boundsOptions={ENCUADRE}
      whenReady={sinPrefijo} scrollWheelZoom className="calles-mapa">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {children}
    </MapContainer>
  )
})

export default MapaCalle
