import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAllCarsService } from '../../services/cars.service'
import { updateCochesEnCallesService } from '../../services/calles.service'

export default function SelectorCoche({ calleId, alCancelar, alConfirmar }) {
  const id = useId()
  const titulo = useRef(null)
  const [coches, setCoches] = useState(null)
  const [cocheId, setCocheId] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vigente = true
    titulo.current.focus({ preventScroll: true })
    getAllCarsService().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error('Lista de coches no válida')
      if (vigente) setCoches(data)
    }).catch(() => {
      if (vigente) setError('No se han podido cargar tus coches.')
    })
    return () => { vigente = false }
  }, [])

  const confirmar = async (e) => {
    e.preventDefault()
    if (enviando || !cocheId || !coches?.some(({ _id }) => _id === cocheId)) return
    const aparcadoEn = Date.now()
    setEnviando(true)
    setError('')
    let respuesta
    try {
      respuesta = await updateCochesEnCallesService(calleId, cocheId)
    } catch (error) {
      const limite = error.response?.status === 429 && error.response.data?.errorMessage
      setError(limite || 'No se ha podido confirmar el aparcamiento.')
      setEnviando(false)
      return
    }
    alConfirmar(cocheId, aparcadoEn, respuesta?.headers?.['x-preguntar-huecos'])
  }

  // Escape sale del paso en curso, no de la ficha entera.
  const alPulsarTecla = (e) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (!enviando) alCancelar()
  }

  return (
    <form className="mapa-selector" onSubmit={confirmar} onKeyDown={alPulsarTecla}>
      <h3 ref={titulo} tabIndex={-1}>Confirma dónde has aparcado</h3>
      {error && <p role="alert">{error}</p>}
      {!coches && !error && <p role="status">Cargando tus coches…</p>}
      {coches?.length === 0 && <p>No tienes coches registrados. <Link to="/cars">Ir a Mis coches</Link></p>}
      {coches?.length > 0 && (
        <>
          <label htmlFor={id}>Elige un coche</label>
          <select id={id} value={cocheId} disabled={enviando} onChange={(e) => setCocheId(e.target.value)}>
            <option value="">Selecciona un coche</option>
            {coches.map(({ _id, modelo, matricula }) =>
              <option key={_id} value={_id}>{modelo}{matricula ? ` · ${matricula}` : ''}</option>)}
          </select>
          <button type="submit" className="boton boton-primario" disabled={enviando || !cocheId}>
            {enviando ? 'Confirmando…' : 'Confirmar aparcamiento'}
          </button>
        </>
      )}
      <button type="button" className="boton boton-secundario" disabled={enviando} onClick={alCancelar}>Cancelar</button>
    </form>
  )
}
