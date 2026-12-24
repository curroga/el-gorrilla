import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { Marker, useMap, useMapEvents } from 'react-leaflet'
import { IconoCheck } from '../iconos'
import { puntoMedio } from '../mapa-publico/mapa/geometria'
import MapaCalle, { ENCUADRE } from './MapaCalle'
import Trazo from './Trazo'
import { MAX_PUNTOS, redondear } from './trazado'

const CENTRO_POR_DEFECTO = [37.17913079459059, -5.775956770000562]

// Constantes: con un icono nuevo en cada render, Leaflet rehace el elemento y corta el arrastre.
// 44 px es la zona que se puede agarrar; el punto visible, más pequeño, lo pinta el CSS.
const icono = (className) => L.divIcon({ className, iconSize: [44, 44] })
const ICONO_PUNTO = icono('calles-punto')
const ICONO_ULTIMO = icono('calles-punto ultimo')

function CapaDibujo({ trazado, anadir, mover, alMoverMapa }) {
  const mapa = useMap()

  useEffect(() => {
    // Para corregir un trazado hay que verlo entero.
    if (trazado.length > 1) mapa.fitBounds(trazado, ENCUADRE)
    // Dos toques seguidos son dos puntos, no un acercamiento.
    mapa.doubleClickZoom.disable()
    return () => { mapa.doubleClickZoom.enable() }
  // Solo al empezar a dibujar: después, la vista es de quien dibuja.
  }, [mapa])

  useMapEvents({
    movestart: alMoverMapa,
    // Si se toca junto a un punto ya puesto, `latlng` sería la de ese punto y no la del dedo.
    click: ({ originalEvent }) => anadir(mapa.mouseEventToLatLng(originalEvent))
  })

  return trazado.map((punto, i) => (
    <Marker
      key={i}
      position={punto}
      icon={i === trazado.length - 1 ? ICONO_ULTIMO : ICONO_PUNTO}
      title={`Punto ${i + 1}: arrástralo para corregirlo`}
      zIndexOffset={1000}
      keyboard={false}
      bubblingMouseEvents
      draggable
      eventHandlers={{ drag: ({ target }) => mover(i, target.getLatLng()) }}
    />
  ))
}

function explicar({ trazado, repetido }) {
  if (repetido) return 'Ya hay un punto ahí. Mueve el mapa antes de añadir otro.'
  if (trazado.length >= MAX_PUNTOS) return `${MAX_PUNTOS} puntos es el máximo. Para seguir, deshaz alguno.`
  if (trazado.length === 1) return 'Con un solo punto no se puede guardar: añade otro o borra el trazado.'
  return null
}

// Mapa de los formularios de alta y edición. `children(dibujando)` pinta los marcadores de cada uno:
// mientras se dibuja no deben captar los toques.
export default function EditorMapa({ posicion, zoom, seleccionar, ayuda, trazado = [], cambiarTrazado, children }) {
  const ref = useRef(null)
  const [dibujando, setDibujando] = useState(false)
  // El trazado sobre el que se repitió un punto: al cambiar, el aviso deja de valer solo. También
  // se quita al mover el mapa, que es lo que pide, y al cambiar de modo.
  const [repetidoEn, setRepetidoEn] = useState(null)
  const hayPosicion = posicion?.length === 2
  const centro = hayPosicion ? posicion : trazado.length ? puntoMedio(trazado) : CENTRO_POR_DEFECTO
  const aviso = explicar({ trazado, repetido: repetidoEn === trazado })
  const vacio = trazado.length === 0

  function anadir(latlng) {
    if (trazado.length >= MAX_PUNTOS) return
    const punto = redondear(latlng)
    if (String(punto) === String(trazado.at(-1))) setRepetidoEn(trazado)
    else cambiarTrazado([...trazado, punto])
  }

  function usarCentro() {
    if (!ref.current) return
    const latlng = ref.current.getCenter()
    if (dibujando) anadir(latlng)
    else seleccionar([latlng.lat, latlng.lng])
  }

  const modo = (valor, texto) => (
    <button type="button" className={`calles-boton${dibujando === valor ? ' principal' : ''}`}
      aria-pressed={dibujando === valor} onClick={() => {
        setDibujando(valor)
        setRepetidoEn(null)
      }}>
      {dibujando === valor && <IconoCheck tamano={18} />}{texto}
    </button>
  )
  // Sin `disabled`: al quitar el último punto, quien usa el teclado perdería el foco.
  const accion = (texto, resultado) => (
    <button type="button" className="calles-boton" aria-disabled={vacio} onClick={() => { if (!vacio) cambiarTrazado(resultado) }}>
      {texto}
    </button>
  )

  return (
    <div className="calles-selector-mapa">
      <div className="calles-modos" role="group" aria-label="Qué haces en el mapa">
        {modo(false, 'Colocar el marcador')}
        {modo(true, 'Dibujar el trazado')}
      </div>
      {dibujando ? (
        <>
          <p>
            Toca la calle de una punta a la otra.{' '}
            <strong role="status">{trazado.length} {trazado.length === 1 ? 'punto' : 'puntos'}.</strong>
          </p>
          <p className="calles-secundario">
            Arrastra un punto para corregirlo. Con el teclado, mueve el mapa con las flechas y añade el punto de la cruz.
          </p>
        </>
      ) : (
        <>
          <p>{ayuda}</p>
          <p>Con el mapa enfocado, usa las flechas y el zoom para colocar la cruz.</p>
        </>
      )}
      <div className={`calles-mapa-con-centro${dibujando ? ' dibujando' : ''}`}>
        <MapaCalle ref={ref} center={centro} zoom={zoom}>
          {trazado.length > 1 && <Trazo puntos={trazado} />}
          {children(dibujando)}
          {dibujando && (
            <CapaDibujo trazado={trazado} anadir={anadir} alMoverMapa={() => setRepetidoEn(null)}
              mover={(i, latlng) => cambiarTrazado(trazado.map((punto, j) => j === i ? redondear(latlng) : punto))} />
          )}
        </MapaCalle>
        <span className="calles-mapa-centro" aria-hidden="true">+</span>
      </div>
      <p className="calles-explicacion" role="status">{aviso}</p>
      <div className="calles-acciones">
        <button type="button" className="calles-boton" onClick={usarCentro}>
          {dibujando ? 'Añadir punto en el centro' : 'Usar el centro del mapa'}
        </button>
        {dibujando && accion('Deshacer', trazado.slice(0, -1))}
        {dibujando && accion('Borrar trazado', [])}
      </div>
      {!dibujando && hayPosicion && (
        <p className="calles-secundario" role="status">Coordenadas: {posicion.map((valor) => Number(valor).toFixed(6)).join(', ')}</p>
      )}
    </div>
  )
}
