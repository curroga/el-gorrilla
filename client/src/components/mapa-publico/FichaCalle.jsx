import { useEffect, useRef, useState } from 'react'
import CuentaNecesaria from '../CuentaNecesaria'
import { IconoCoche } from '../iconos'
import SelectorCoche from './SelectorCoche'
import { SimboloEstado } from './SimboloEstado'

export default function FichaCalle({ calle, autenticado, reanudar, alVolver, alAparcar }) {
  const titulo = useRef(null)
  const [cuentaAbierta, setCuentaAbierta] = useState(false)
  const [selectorAbierto, setSelectorAbierto] = useState(reanudar)
  const [confirmado, setConfirmado] = useState(false)
  const { nombre, senal, historico } = calle
  const conSelector = autenticado && selectorAbierto

  useEffect(() => {
    if (!conSelector) titulo.current.focus()
  }, [conSelector])

  const iniciar = () => {
    if (autenticado) {
      setConfirmado(false)
      setSelectorAbierto(true)
    } else {
      setCuentaAbierta(true)
    }
  }

  return (
    <section className="mapa-hoja mapa-ficha" aria-labelledby="ficha">
      <button type="button" className="boton boton-texto mapa-volver" onClick={alVolver}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        Volver a la lista de calles
      </button>
      <p className="mapa-barrio">Macarena</p>
      <h2 id="ficha" ref={titulo} tabIndex={-1}>{nombre}</h2>
      <p className={`mapa-estado-ficha mapa-estado-${senal.estado}`}><SimboloEstado estado={senal.estado} />{senal.frase}</p>
      <h3>De dónde sale el dato</h3>
      <ul className="mapa-fuentes">
        <li>{senal.fuente}</li>
        {historico && senal.fuente !== historico.fuente && <li>{historico.ficha}</li>}
      </ul>
      <p role="status">{confirmado ? 'Aparcamiento registrado.' : ''}</p>
      {conSelector ? (
        <SelectorCoche calleId={calle.id} alCancelar={() => setSelectorAbierto(false)}
          alConfirmar={() => {
            setSelectorAbierto(false)
            setConfirmado(true)
            alAparcar()
          }} />
      ) : (
        <button type="button" className="boton boton-primario" onClick={iniciar}>
          <IconoCoche tamano={20} /> Aparcar aquí
        </button>
      )}
      <CuentaNecesaria abierta={cuentaAbierta} alCerrar={() => setCuentaAbierta(false)} accionPendiente="aparcar" />
    </section>
  )
}
