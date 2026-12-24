import { Marker, Popup } from 'react-leaflet'
import MapaCalle, { iconoCalle } from './MapaCalle'
import Trazo from './Trazo'

function MapViewDetails({ detalles, cochesPropios }) {
  const { trazado, positionMarker } = detalles
  const conTrazado = trazado?.length > 1

  return (
    <MapaCalle center={conTrazado ? undefined : positionMarker} zoom={17} limites={trazado}>
      {conTrazado && <Trazo puntos={trazado} />}
      {/* con trazado, la calle se ve aunque nadie le haya puesto marcador */}
      {(!conTrazado || positionMarker?.length === 2) && (
        <Marker position={positionMarker} icon={iconoCalle} alt={detalles.name}>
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
      )}
    </MapaCalle>
  )
}

export default MapViewDetails
