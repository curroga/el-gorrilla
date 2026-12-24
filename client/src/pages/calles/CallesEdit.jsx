import { useContext, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AuthContext } from '../../context/auth.context'
import { getCallesDetailsService, updateCallesService } from '../../services/calles.service'
import MapWithDrag from '../../components/maps/MapWithDrag'
import { cambioDeTrazado, UN_SOLO_PUNTO_MSG } from '../../components/maps/trazado'
import '../../styles/calles.css'

function CallesEdit() {
  const { calleId } = useParams()
  const navigate = useNavigate()
  const { isAdminIn } = useContext(AuthContext)

  const [nameInput, setNameInput] = useState('')
  const [numAparcamientosInput, setNumAparcamientosInput] = useState(0)
  const [ocupadosExternosInput, setOcupadosExternosInput] = useState(0)
  const [isFetching, setIsFetching] = useState(true)
  const [coordinates, setCoordinates] = useState([0, 0])
  const [trazado, setTrazado] = useState([])
  const [trazadoGuardado, setTrazadoGuardado] = useState([])
  const [errorMessage, setErrorMessage] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    if (isAdminIn) getData()
  }, [])

  async function getData() {
    try {
      const { data } = await getCallesDetailsService(calleId)
      setNameInput(data.name)
      setNumAparcamientosInput(data.numAparcamientos)
      setOcupadosExternosInput(data.ocupadosExternos ?? 0)
      setCoordinates(data.positionMarker)
      setTrazado(data.trazado ?? [])
      setTrazadoGuardado(data.trazado ?? [])
      setIsFetching(false)
    } catch (error) {
      console.log(error)
      navigate('/error')
    }
  }

  function cambiarTrazado(puntos) {
    setTrazado(puntos)
    setErrorMessage(null)
  }

  async function handleUpdate(event) {
    event.preventDefault()
    if (submitting.current) return
    if (trazado.length === 1) {
      setErrorMessage(UN_SOLO_PUNTO_MSG)
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await updateCallesService(calleId, {
        name: nameInput,
        numAparcamientos: numAparcamientosInput,
        ocupadosExternos: ocupadosExternosInput,
        positionMarker: coordinates,
        ...cambioDeTrazado(trazado, trazadoGuardado)
      })
      navigate(`/calles/${calleId}/details`)
    } catch (error) {
      const status = error.response?.status
      if (status === 400) {
        setErrorMessage(error.response.data?.errorMessage || 'No se pudo guardar la calle. Revisa los datos.')
      } else if (status === 403) {
        navigate(`/calles/${calleId}/details`)
      } else {
        navigate('/error')
      }
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  if (!isAdminIn) {
    return <Navigate to={`/calles/${calleId}/details`} replace />
  }

  if (isFetching) {
    return <div className="calles-pagina"><p role="status">Cargando calle…</p></div>
  }

  return (
    <div className="calles-pagina">
      <header className="calles-cabecera">
        <h1>Edita la calle</h1>
        <Link className="calles-boton" to={`/calles/${calleId}/details`}>Volver al detalle</Link>
      </header>
      <form className="calles-formulario" onSubmit={handleUpdate} noValidate>
        <div className="calles-columnas">
          <section className="calles-tarjeta">
            <h2>Datos de la calle</h2>
            <div className="calles-campo">
              <label htmlFor="calle-nombre">Nombre:</label>
              <input id="calle-nombre" value={nameInput} name="name" onChange={(event) => setNameInput(event.target.value)} />
            </div>
            <div className="calles-campo">
              <label htmlFor="calle-num-aparcamientos">Nº Aparcamientos:</label>
              <input id="calle-num-aparcamientos" value={numAparcamientosInput} type="number" name="numAparcamientos" aria-describedby="calle-capacidad-ayuda" onChange={(event) => setNumAparcamientosInput(event.target.value)} />
              <small id="calle-capacidad-ayuda">Capacidad de la calle, no disponibilidad.</small>
            </div>
            <div className="calles-campo">
              <label htmlFor="calle-ocupados-externos">Ocupados por coches fuera de la app:</label>
              <input id="calle-ocupados-externos" value={ocupadosExternosInput} type="number" min="0" step="1" name="ocupadosExternos" onChange={(event) => setOcupadosExternosInput(event.target.value)} />
            </div>
          </section>
          <section className="calles-tarjeta">
            <h2>Ubicación</h2>
            <MapWithDrag coordinates={coordinates} setCoordinates={setCoordinates}
              trazado={trazado} cambiarTrazado={cambiarTrazado} />
          </section>
        </div>
        {errorMessage && <p className="calles-aviso" role="alert">{errorMessage}</p>}
        <div className="calles-acciones">
          <button type="submit" className="calles-boton principal" disabled={isSubmitting}>Editar Calle</button>
        </div>
      </form>
    </div>
  )
}

export default CallesEdit
