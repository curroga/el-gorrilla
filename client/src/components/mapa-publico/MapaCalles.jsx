import { MapContainer, Pane, TileLayer } from 'react-leaflet'
import Camara from './mapa/Camara'
import CapaCalles from './mapa/CapaCalles'
import 'leaflet/dist/leaflet.css'

const CENTRO_MACARENA = [37.402, -5.989]
const ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const SIN_NOMBRADAS = []
const SIN_MARGEN = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * calles: salida de `callesParaElMapa`, de mejor a peor.
 * margen: píxeles del mapa que tapan otras piezas (hoja, buscador, panel). Lo que flote dentro
 * del propio mapa se marca con `data-obstaculo` para que ningún nombre ni símbolo lo pise.
 */
export default function MapaCalles({
  calles, elegida = null, nombradas = SIN_NOMBRADAS, nombrarElegida = true, margen = SIN_MARGEN, alElegir
}) {
  return (
    <section className="mapa-superficie" aria-label="Mapa de tu barrio">
      <MapContainer center={CENTRO_MACARENA} zoom={15} zoomSnap={0.25} maxZoom={19} scrollWheelZoom={false}
        style={{ position: 'absolute', inset: 0 }}>
        <TileLayer
          attribution={ATRIBUCION}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="mapa-teselas"
        />
        <Camara calles={calles} elegida={elegida} margen={margen} />
        <Pane name="calles">
          <CapaCalles calles={calles} elegida={elegida} nombradas={nombradas} nombrarElegida={nombrarElegida}
            margen={margen} alElegir={alElegir} />
        </Pane>
      </MapContainer>
    </section>
  )
}
