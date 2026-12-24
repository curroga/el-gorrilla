import { useState } from 'react'
import { createCallesService } from '../../services/calles.service'
import MapWithClickable from '../maps/MapWithClickable'
import { cambioDeTrazado, redondear, UN_SOLO_PUNTO_MSG } from '../maps/trazado'
import { puntoMedio } from '../mapa-publico/mapa/geometria'
import { IconoAlerta } from '../iconos'
import '../../styles/formulario.css'

const posicionInicial = [37.17913079459059, -5.775956770000562]

function AddCalles({ actualizarLista, detalles }) {
  const [nameInput, setNameInput] = useState('')
  const [numAparcamientosInput, setNumAparcamientosInput] = useState(0)
  // opcional: vacío no se envía (S7)
  const [ocupadosExternosInput, setOcupadosExternosInput] = useState('')
  const [errorMessage, setErrorMessage] = useState(null)
  const [positionMarkerInput, setPositionMarkerInput] = useState(posicionInicial)
  const [trazado, setTrazado] = useState([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)

  const datosValidos = () => nameInput.trim() && numAparcamientosInput > 0

  const cambiarTrazado = (puntos) => {
    setTrazado(puntos)
    setErrorMessage(null)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    // los datos solo se pueden cambiar en el paso 1: al 2 se llega con ellos ya válidos
    if (currentStep === 1) {
      if (!datosValidos()) {
        setErrorMessage('Por favor, completa los datos básicos antes de continuar')
        return
      }
      setErrorMessage(null)
      setCurrentStep(2)
      return
    }

    if (trazado.length === 1) {
      setErrorMessage(UN_SOLO_PUNTO_MSG)
      return
    }
    setIsSubmitting(true)
    setErrorMessage(null)
    const newCalle = {
      name: nameInput.trim(),
      numAparcamientos: parseInt(numAparcamientosInput, 10),
      ...cambioDeTrazado(trazado)
    }
    // se envía tal cual: el servidor lo valida y responde 400 con el motivo
    if (ocupadosExternosInput.trim() !== '') newCalle.ocupadosExternos = ocupadosExternosInput.trim()
    // Si solo se ha dibujado, el sitio por defecto dejaría la calle lejos de su trazado.
    const sinColocar = positionMarkerInput === posicionInicial && trazado.length > 0
    if (sinColocar) {
      const [lat, lng] = puntoMedio(trazado)
      newCalle.positionMarker = redondear({ lat, lng })
    } else {
      newCalle.positionMarker = positionMarkerInput
    }
    try {
      await createCallesService(newCalle)
      actualizarLista()
      setNameInput('')
      setNumAparcamientosInput(0)
      setOcupadosExternosInput('')
      setPositionMarkerInput(posicionInicial)
      setTrazado([])
      setCurrentStep(1)
    } catch (error) {
      const mensajeServidor = error.response?.status === 400 && error.response.data?.errorMessage
      if (mensajeServidor) {
        setErrorMessage(mensajeServidor)
        return
      }
      console.error('Error al crear la calle:', error)
      setErrorMessage('Error al crear la calle. Inténtalo nuevamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="calles-formulario" onSubmit={handleSubmit} noValidate>
      <p className="calles-secundario" role="status">
        Paso {currentStep} de 2 · {currentStep === 1 ? 'Datos de la calle' : 'Ubicación'}
      </p>
      {currentStep === 1 ? (
        <>
          <div className="calles-campo">
            <label htmlFor="alta-calle-nombre">Nombre de la calle</label>
            <input id="alta-calle-nombre" name="name" value={nameInput} onChange={(event) => setNameInput(event.target.value)} required />
          </div>
          <div className="calles-campo">
            <label htmlFor="alta-calle-capacidad">Capacidad de la calle</label>
            <input id="alta-calle-capacidad" name="numAparcamientos" type="number" min="1" max="1000" value={numAparcamientosInput} onChange={(event) => setNumAparcamientosInput(event.target.value)} required />
          </div>
          <div className="calles-campo">
            <label htmlFor="alta-calle-externos">Ocupados por coches de fuera de la app (opcional)</label>
            <input id="alta-calle-externos" name="ocupadosExternos" type="number" min="0" step="1" inputMode="numeric" value={ocupadosExternosInput} onChange={(event) => setOcupadosExternosInput(event.target.value)} aria-describedby="alta-calle-externos-ayuda" />
            <small id="alta-calle-externos-ayuda">No puede superar la capacidad de la calle.</small>
          </div>
          <div className="calles-acciones">
            <button type="submit" className="calles-boton principal">Continuar</button>
          </div>
        </>
      ) : (
        <>
          <MapWithClickable detalles={detalles} posicionInicial={positionMarkerInput} updatePosition={setPositionMarkerInput}
            trazado={trazado} cambiarTrazado={cambiarTrazado} />
          <div className="calles-acciones">
            <button type="button" className="calles-boton" onClick={() => setCurrentStep(1)}>Anterior</button>
            <button type="submit" className="calles-boton principal" disabled={isSubmitting}>
              {isSubmitting ? 'Creando…' : 'Crear calle'}
            </button>
          </div>
        </>
      )}
      {errorMessage && (
        <p className="formulario-error" role="alert"><IconoAlerta tamano={20} /> {errorMessage}</p>
      )}
    </form>
  )
}

export default AddCalles
