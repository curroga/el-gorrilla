import { useEffect } from 'react'
import { useMap } from 'react-leaflet'

// Acercar con la rueda solo con el panel al lado: ahí la página no se desplaza. Sin él, el mapa
// se quedaría con el gesto de quien solo quiere bajar.
export default function Rueda({ activa }) {
  const mapa = useMap()
  useEffect(() => {
    if (!activa) return undefined
    mapa.scrollWheelZoom.enable()
    return () => { mapa.scrollWheelZoom.disable() }
  }, [mapa, activa])
  return null
}
