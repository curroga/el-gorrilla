import { Marker, Popup, useMapEvents } from 'react-leaflet'
import MapaCalle, { iconoCalle } from './MapaCalle'

function LocationDetector({ updatePosition }) {
  useMapEvents({
    click: ({ latlng: { lat, lng } }) => updatePosition([lat, lng])
  })
  return null
}

function MapWithClickable({ detalles, posicionInicial, updatePosition }) {
  return (
    <MapaCalle center={posicionInicial} zoom={15} seleccionar={updatePosition}>
      <LocationDetector updatePosition={updatePosition} />
      {detalles.map((calle) => (
        <Marker key={calle._id} position={calle.positionMarker} icon={iconoCalle} alt={calle.name}>
          <Popup>{calle.name}</Popup>
        </Marker>
      ))}
      <Marker position={posicionInicial} icon={iconoCalle} alt="Ubicación seleccionada" />
    </MapaCalle>
  )
}

export default MapWithClickable
