import { Marker } from 'react-leaflet'
import EditorMapa from './EditorMapa'
import { iconoCalle } from './MapaCalle'

function MapWithDrag({ coordinates, setCoordinates, trazado, cambiarTrazado }) {
  const handleDragMarker = (event) => {
    const { lat, lng } = event.target.getLatLng()
    setCoordinates([lat, lng])
  }

  return (
    <EditorMapa posicion={coordinates} zoom={18} seleccionar={setCoordinates}
      ayuda="Arrastra el marcador para cambiar la ubicación de la calle." trazado={trazado} cambiarTrazado={cambiarTrazado}>
      {(dibujando) => coordinates?.length === 2 && (
        // Leaflet solo lee `interactive` al crear el marcador: la clave lo rehace al cambiar de modo.
        <Marker
          key={String(dibujando)}
          position={coordinates}
          icon={iconoCalle}
          alt="Ubicación de la calle"
          interactive={!dibujando}
          keyboard={!dibujando}
          draggable={!dibujando}
          eventHandlers={{ dragend: handleDragMarker }}
        />
      )}
    </EditorMapa>
  )
}

export default MapWithDrag
