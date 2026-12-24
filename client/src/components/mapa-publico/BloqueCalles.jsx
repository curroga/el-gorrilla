import { useId } from 'react'
import { IconoVolver } from '../iconos'
import { Leyenda } from './ListaCalles'

// Marco del escritorio para la lista y la ficha, debajo del mapa, hasta que llegue su panel.
export default function BloqueCalles({ ficha, abierta, alternar, alCerrar, controlRef, children }) {
  const id = useId()
  return (
    <div className="mapa-bloque">
      {ficha ? (
        <button type="button" className="boton boton-texto mapa-volver" onClick={alCerrar}>
          <IconoVolver tamano={20} />Volver a la lista de calles
        </button>
      ) : <>
        <button ref={controlRef} type="button" className="boton boton-texto mapa-alternar" aria-expanded={abierta}
          aria-controls={id} onClick={alternar}>{abierta ? 'Ocultar calles' : 'Ver calles'}</button>
        {!abierta && <Leyenda />}
      </>}
      <div id={id} className="mapa-bloque-contenido" hidden={!ficha && !abierta}>{children}</div>
    </div>
  )
}
