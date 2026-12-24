import { useLayoutEffect, useRef } from 'react'
import { IconoVolver } from '../iconos'

/**
 * Panel lateral del escritorio: sirve de marco a la lista y a la ficha, que no saben dónde están.
 * ficha: id de la calle abierta, o undefined con la lista. `banner` se queda arriba en los dos casos.
 */
export default function PanelCalles({ ficha, alCerrar, banner, panelRef, children }) {
  const lista = useRef(0)

  // La ficha empieza por arriba y la lista vuelve a donde estaba. Antes de pintar y de devolver
  // el foco a la fila, para que nada salte.
  useLayoutEffect(() => {
    panelRef.current.scrollTop = ficha ? 0 : lista.current
  }, [ficha, panelRef])

  // Se apunta al desplazar y no al abrir la ficha: también la abren el mapa y el botón «adelante».
  const alDesplazar = (e) => {
    if (!ficha) lista.current = e.currentTarget.scrollTop
  }

  return (
    <section ref={panelRef} className="mapa-panel" aria-label="Lista y ficha" tabIndex={-1} onScroll={alDesplazar}>
      {banner}
      {ficha && <button type="button" className="boton boton-texto mapa-volver" onClick={alCerrar}>
        <IconoVolver tamano={20} />Volver a las calles
      </button>}
      {children}
    </section>
  )
}
