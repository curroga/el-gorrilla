import { Marker, Popup } from 'react-leaflet'
import MapaCalle, { iconoCalle } from './MapaCalle'

function MapView({ detalles }) {
  return (
    <MapaCalle center={[37.17913079459059, -5.775956770000562]} zoom={14}>
      {detalles.map((calle) => (
        <Marker key={calle._id} position={calle.positionMarker} icon={iconoCalle} alt={calle.name}>
          <Popup>
            <strong>{calle.name}</strong>
            <p>Capacidad: {calle.numAparcamientos ?? 0} plazas</p>
          </Popup>
        </Marker>
      ))}
    </MapaCalle>
  )
}

export default MapView
