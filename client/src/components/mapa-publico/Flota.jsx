import { useLayoutEffect, useRef } from 'react'
import { IconoAlerta, IconoCerrar } from '../iconos'
import { haceCuanto } from '../../utils/avisosMapa'

// Avisos que flotan sobre el mapa, bajo el buscador. `alMedir(px)`: hasta dónde lo tapan.
export default function Flota({ alMedir, children }) {
  const caja = useRef(null)
  useLayoutEffect(() => {
    const medir = () => alMedir(caja.current.offsetTop + caja.current.offsetHeight)
    medir()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(medir)
    observador.observe(caja.current)
    return () => observador.disconnect()
  }, [alMedir])
  return <div ref={caja} className="mapa-flota">{children}</div>
}

export function AvisoFlotante({ alCerrar, cerrar, children, ...resto }) {
  return (
    <div className="mapa-aviso" {...resto}>
      <div>{children}</div>
      <button type="button" className="boton-icono" aria-label={cerrar} onClick={alCerrar}><IconoCerrar tamano={20} /></button>
    </div>
  )
}

export function SinConexion({ minutos, alReintentar }) {
  return (
    <div className="mapa-aviso mapa-sin-conexion">
      <IconoAlerta tamano={20} />
      {/* Solo se anuncia el corte: leer en voz alta cada minuto que pasa sería un incordio. */}
      <p><span role="status">Sin conexión</span> · datos de {haceCuanto(minutos)}</p>
      <button type="button" className="boton boton-texto" onClick={alReintentar}>Reintentar</button>
    </div>
  )
}
