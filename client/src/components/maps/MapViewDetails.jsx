import { Marker, Popup } from 'react-leaflet'
import MapaCalle, { iconoCalle } from './MapaCalle'

function MapViewDetails({ detalles, cochesPropios }) {
  return (
    <MapaCalle center={detalles.positionMarker} zoom={17}>
      <Marker position={detalles.positionMarker} icon={iconoCalle} alt={detalles.name}>
        <Popup>
          <strong>{detalles.name}</strong>
          <p>Capacidad: {detalles.numAparcamientos ?? 0} plazas</p>
          {cochesPropios.length > 0 && (
            <>
              <strong>Tus coches:</strong>
              <ul>
                {cochesPropios.map((car) => <li key={car._id}>{car.modelo}</li>)}
              </ul>
            </>
          )}
        </Popup>
      </Marker>
    </MapaCalle>
  )
}

export default MapViewDetails
