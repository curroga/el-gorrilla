import { Polyline } from 'react-leaflet'

// Va en el color de acción: es un dibujo, no un estado de aparcamiento. El borde lo separa
// de las teselas. No capta toques, para que los reciba el mapa.
export default function Trazo({ puntos }) {
  return (
    <>
      <Polyline className="calles-trazo-borde" positions={puntos} interactive={false} />
      <Polyline className="calles-trazo" positions={puntos} interactive={false} />
    </>
  )
}
