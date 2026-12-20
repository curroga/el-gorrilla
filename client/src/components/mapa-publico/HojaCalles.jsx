import { useId, useRef, useState } from 'react'
import { SimboloEstado } from './SimboloEstado'

const LEYENDA = [
  ['libre', 'Más probable'], ['pocas', 'Posible'], ['dificil', 'Difícil'], ['sin-datos', 'Sin datos']
]

export default function HojaCalles({ calles, abierta, alternar, alElegir, controlRef }) {
  const id = useId()
  const inicio = useRef(null)
  const [busqueda, setBusqueda] = useState('')
  const texto = busqueda.trim().toLocaleLowerCase('es')
  const visibles = calles.filter(({ nombre }) => nombre.toLocaleLowerCase('es').includes(texto))
  const tocar = (e) => { inicio.current = e.touches[0]?.clientY ?? null }
  const deslizar = (e) => {
    if (inicio.current === null) return
    const distancia = (e.changedTouches[0]?.clientY ?? inicio.current) - inicio.current
    inicio.current = null
    if (abierta ? distancia > 35 : distancia < -35) alternar()
  }

  return (
    <section className="mapa-hoja" aria-label="Calles">
      <button ref={controlRef} type="button" className="mapa-asa" aria-expanded={abierta} aria-controls={id}
        aria-label={abierta ? 'Ocultar calles' : 'Ver calles'}
        onClick={alternar} onTouchStart={tocar} onTouchEnd={deslizar}>
        <span aria-hidden="true" />
        {abierta ? 'Ocultar calles' : `${calles.length} ${calles.length === 1 ? 'calle' : 'calles'} · desliza para ver`}
      </button>
      {!abierta && (
        <>
          <p className="mapa-leyenda-titulo" id={`${id}-leyenda`}>Posibilidad de encontrar aparcamiento</p>
          <ul className="mapa-leyenda" aria-labelledby={`${id}-leyenda`}>
            {LEYENDA.map(([estado, nombre]) => <li key={estado}><SimboloEstado estado={estado} />{nombre}</li>)}
          </ul>
        </>
      )}
      <div id={id} hidden={!abierta} className="mapa-lista-contenido">
        <h2>Calles de la Macarena</h2>
        <p>Ordenadas por probabilidad de encontrar sitio</p>
        <label htmlFor={`${id}-buscar`} className="solo-lector">Buscar calle</label>
        <input id={`${id}-buscar`} type="search" placeholder="Buscar calle"
          value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        {visibles.length ? (
          <ul className="mapa-lista" aria-label="Calles por disponibilidad">
            {visibles.map(({ id: calleId, nombre, senal }) => (
              <li key={calleId}>
                <button type="button" onClick={() => alElegir(calleId)}>
                  <SimboloEstado estado={senal.estado} />
                  <span>
                    <strong>{nombre}</strong>
                    <span className={`mapa-estado-${senal.estado}`}>{senal.frase}</span>
                    <small>{senal.fuente}</small>
                  </span>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                </button>
              </li>
            ))}
          </ul>
        ) : <p role="status">No hay calles que coincidan con la búsqueda.</p>}
      </div>
    </section>
  )
}
