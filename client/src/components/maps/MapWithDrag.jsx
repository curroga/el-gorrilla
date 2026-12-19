import { Marker } from 'react-leaflet'
import MapaCalle, { iconoCalle } from './MapaCalle'

function MapWithDrag({ coordinates, setCoordinates }) {
  const handleDragMarker = (event) => {
    const { lat, lng } = event.target.getLatLng()
    setCoordinates([lat, lng])
  }

  return (
    <MapaCalle center={coordinates} zoom={18} seleccionar={setCoordinates}>
      <Marker
        position={coordinates}
        icon={iconoCalle}
        alt="Ubicación de la calle"
        draggable
        eventHandlers={{ dragend: handleDragMarker }}
      />
    </MapaCalle>
  )
}

export default MapWithDrag
