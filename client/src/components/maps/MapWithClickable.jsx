import { Marker, Popup, useMapEvents } from 'react-leaflet'
import EditorMapa from './EditorMapa'
import { iconoCalle } from './MapaCalle'

function LocationDetector({ updatePosition }) {
  useMapEvents({
    click: ({ latlng: { lat, lng } }) => updatePosition([lat, lng])
  })
  return null
}

function MapWithClickable({ detalles, posicionInicial, updatePosition, trazado, cambiarTrazado }) {
  return (
    <EditorMapa posicion={posicionInicial} zoom={15} seleccionar={updatePosition}
      ayuda="Toca el mapa para seleccionar la ubicación de la calle." trazado={trazado} cambiarTrazado={cambiarTrazado}>
      {(dibujando) => (
        <>
          {!dibujando && <LocationDetector updatePosition={updatePosition} />}
          {/* Leaflet solo lee `interactive` al crear el marcador: la clave lo rehace al cambiar de modo. */}
          {detalles.map((calle) => (
            <Marker key={`${calle._id}-${dibujando}`} position={calle.positionMarker} icon={iconoCalle} alt={calle.name}
              interactive={!dibujando} keyboard={!dibujando}>
              <Popup>{calle.name}</Popup>
            </Marker>
          ))}
          <Marker key={`elegida-${dibujando}`} position={posicionInicial} icon={iconoCalle} alt="Ubicación seleccionada"
            interactive={!dibujando} keyboard={!dibujando} />
        </>
      )}
    </EditorMapa>
  )
}

export default MapWithClickable
