import { useEffect, useRef } from 'react'
import { DomEvent } from 'leaflet'
import { useMap } from 'react-leaflet'
import { IconoMas, IconoMenos, IconoUbicacion } from '../../iconos'

const PASO = 1

export default function Controles({ alUbicar, ubicando }) {
  const mapa = useMap()
  const caja = useRef(null)
  // Una pulsación doble en un botón no debe acercar además el mapa, ni arrastrarlo.
  useEffect(() => { DomEvent.disableClickPropagation(caja.current) }, [])

  return (
    <div ref={caja} className="mapa-controles">
      <button type="button" data-obstaculo="" aria-label="Acercar" title="Acercar" onClick={() => mapa.zoomIn(PASO)}><IconoMas tamano={20} /></button>
      <button type="button" data-obstaculo="" aria-label="Alejar" title="Alejar" onClick={() => mapa.zoomOut(PASO)}><IconoMenos tamano={20} /></button>
      {alUbicar && <button type="button" data-obstaculo="" aria-label="Mi ubicación" title="Mi ubicación" aria-busy={ubicando}
        onClick={alUbicar}><IconoUbicacion tamano={20} /></button>}
    </div>
  )
}
