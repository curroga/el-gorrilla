import { forwardRef } from 'react'

const TIPOS = /^(calle|avenida|avda\.?|plaza|plazuela|paseo|ronda|camino|carretera|travesía|callejón|pasaje|glorieta|cuesta|barriada|urbanización)\s+(.+)$/i

const Esquina = () => (
  <svg viewBox="0 0 22 22" aria-hidden="true" focusable="false" fill="currentColor">
    <path d="M2 2h9a9 9 0 0 1-9 9Z" />
    <path d="M13 2.5c3 .2 5.5 1.2 7 3-2.7.5-5.2-.2-7-3ZM2.5 13c.2 3 1.2 5.5 3 7 .5-2.7-.2-5.2-3-7Z" />
    <circle cx="12.5" cy="12.5" r="2.2" />
  </svg>
)

// Nombre de la calle como su rótulo cerámico: siempre claro, también de noche, como el de la pared.
const Azulejo = forwardRef(function Azulejo({ id, nombre }, titulo) {
  const [, tipo, resto] = nombre.match(TIPOS) ?? [null, '', nombre]
  return (
    <div className="azulejo">
      <Esquina /><Esquina /><Esquina /><Esquina />
      <h2 id={id} ref={titulo} tabIndex={-1}>
        {tipo && <><small>{tipo}</small>{' '}</>}<span>{resto}</span>
      </h2>
    </div>
  )
})

export default Azulejo
