import { AttributionControl, MapContainer, Pane, TileLayer } from 'react-leaflet'
import { conZona } from '../../utils/zona'
import Camara from './mapa/Camara'
import CapaCalles from './mapa/CapaCalles'
import Controles from './mapa/Controles'
import Rueda from './mapa/Rueda'
import 'leaflet/dist/leaflet.css'

const CENTRO_MACARENA = [37.402, -5.989]
// Lo máximo que sirve OpenStreetMap. También va en la capa: si no, Leaflet la corta en 18 y el fondo se vacía.
const ZOOM_MAXIMO = 19
const ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
const SIN_NOMBRADAS = []
const SIN_MARGEN = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * calles: salida de `callesParaElMapa`, de mejor a peor.
 * margen: píxeles del mapa que tapan otras piezas (hoja, buscador, panel). El de abajo llega además
 * al CSS como `--mapa-abajo`, que pone quien coloca la hoja. Lo que flote dentro
 * del propio mapa se marca con `data-obstaculo` para que ningún nombre ni símbolo lo pise.
 * `margen.aviso` es lo que tapa por abajo un aviso que no llega de lado a lado: aparta a la calle
 * elegida, pero alrededor de él se siguen poniendo símbolos.
 * panel: la lista y la ficha van a un lado (escritorio) y no encima del mapa; entonces la rueda acerca y aleja.
 * ubicacion: [lat, lng] de la persona, para pintar su punto; `irA` es la misma posición cuando
 * además hay que llevar el mapa hasta ella.
 */
export default function MapaCalles({
  calles, elegida = null, nombradas = SIN_NOMBRADAS, nombrarElegida = true, margen = SIN_MARGEN, alElegir,
  ubicacion = null, irA = null, alUbicar, ubicando = false, panel = false
}) {
  return (
    <section className="mapa-superficie" aria-label={conZona('Mapa', 'de', 'Mapa de calles')}
      style={{ '--mapa-arriba': `${margen.top}px` }}>
      <MapContainer center={CENTRO_MACARENA} zoom={15} zoomSnap={0.25} maxZoom={ZOOM_MAXIMO} scrollWheelZoom={false}
        zoomControl={false} attributionControl={false} style={{ position: 'absolute', inset: 0 }}>
        <AttributionControl prefix={false} position="bottomleft" />
        <TileLayer
          attribution={ATRIBUCION}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={ZOOM_MAXIMO}
          className="mapa-teselas"
        />
        <Camara calles={calles} elegida={elegida} margen={margen} panel={panel} ubicacion={irA} />
        <Rueda activa={panel} />
        <Controles alUbicar={alUbicar} ubicando={ubicando} />
        <Pane name="calles">
          <CapaCalles calles={calles} elegida={elegida} nombradas={nombradas} nombrarElegida={nombrarElegida}
            margen={margen} panel={panel} ubicacion={ubicacion} alElegir={alElegir} />
        </Pane>
      </MapContainer>
    </section>
  )
}
