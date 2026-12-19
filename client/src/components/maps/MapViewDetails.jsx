import { useContext } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { AuthContext } from '../../context/auth.context'
import MapaCalle, { iconoCalle } from './MapaCalle'

function MapViewDetails({ detalles }) {
  const { user } = useContext(AuthContext)
  const misCoches = detalles.coches?.filter((car) => car.owner === user?._id) ?? []

  return (
    <MapaCalle center={detalles.positionMarker} zoom={17}>
      <Marker position={detalles.positionMarker} icon={iconoCalle} alt={detalles.name}>
        <Popup>
          <strong>{detalles.name}</strong>
          <p>Capacidad: {detalles.numAparcamientos ?? 0} plazas</p>
          {misCoches.length > 0 && (
            <>
              <strong>Tus coches:</strong>
              <ul>
                {misCoches.map((car) => <li key={car._id}>{car.modelo}</li>)}
              </ul>
            </>
          )}
        </Popup>
      </Marker>
    </MapaCalle>
  )
}

export default MapViewDetails
