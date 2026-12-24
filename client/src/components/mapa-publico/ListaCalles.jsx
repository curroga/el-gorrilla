import { forwardRef, useId } from 'react'
import { textoDistancia } from '../../utils/distancia'
import { conZona } from '../../utils/zona'
import { PALABRAS, SimboloEstado } from './SimboloEstado'

export const MEJORES = 3
const sinTildes = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')

function Leyenda() {
  return (
    <ul className="mapa-leyenda" aria-label="Posibilidad de encontrar aparcamiento">
      {Object.entries(PALABRAS).map(([estado, palabra]) =>
        <li key={estado}><SimboloEstado estado={estado} />{palabra}</li>)}
    </ul>
  )
}

/**
 * Lista de calles, la misma para la hoja del móvil y para el panel del escritorio.
 * vista: 'mejores' (las tres primeras), 'todas', o con buscador y leyenda: 'completa' (hoja) y 'panel'.
 * El `ref` es el campo de búsqueda.
 */
const ListaCalles = forwardRef(function ListaCalles({ calles, vista, busqueda, alBuscar, alElegir }, campo) {
  const id = useId()
  const completa = vista === 'completa'
  const panel = vista === 'panel'
  const texto = completa || panel ? sinTildes(busqueda.trim()) : ''
  const visibles = calles.filter(({ nombre }) => sinTildes(nombre).includes(texto))
  const buscar = conZona('Buscar calle', 'en')
  const orden = calles.some(({ metros }) => metros !== null) ? 'por probabilidad y cercanía' : 'por probabilidad'

  return (
    <div className="mapa-calles">
      {(completa || panel) && <>
        <label htmlFor={`${id}-buscar`} className="solo-lector">{buscar}</label>
        <input ref={campo} id={`${id}-buscar`} type="search" placeholder={buscar} autoComplete="off" enterKeyHint="search"
          value={busqueda} onChange={(e) => alBuscar(e.target.value)} />
      </>}
      {panel && <Leyenda />}
      <h2>{completa ? conZona('Calles', 'de') : 'Lo mejor ahora'}</h2>
      {completa && <>
        <p>{orden.replace('p', 'P')}</p>
        <Leyenda />
      </>}
      {panel && <p>{conZona(`${calles.length} ${calles.length === 1 ? 'calle' : 'calles'}`, 'de')}, {orden}</p>}
      {visibles.length ? (
        <ul className="mapa-lista" aria-label="Calles por disponibilidad">
          {visibles.map(({ id: calleId, nombre, senal: { estado, frase }, metros }, i) => (
            // Las que no caben en la hoja pequeña se esconden sin quitarlas: así se conoce su alto
            // antes de abrirla y ya están ahí al empezar a arrastrar.
            <li key={calleId} style={vista === 'mejores' && i >= MEJORES ? { visibility: 'hidden' } : undefined}
              data-resumen={i < MEJORES ? '' : undefined}>
              <button type="button" data-calle={calleId} onClick={() => alElegir(calleId)}>
                <SimboloEstado estado={estado} />
                <span>
                  <strong>{nombre}</strong>
                  <span className={`mapa-estado-${estado}`}>{frase}</span>
                  <span className="solo-lector">{PALABRAS[estado]}</span>
                </span>
                {metros !== null && <span className="mapa-distancia">{textoDistancia(metros)}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : <p role="status">No hay calles que coincidan. Prueba con otro nombre.</p>}
    </div>
  )
})

export default ListaCalles
