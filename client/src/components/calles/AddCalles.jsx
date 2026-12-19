import { useState } from 'react'
import { createCallesService } from '../../services/calles.service'
import MapWithClickable from '../maps/MapWithClickable'

const posicionInicial = [37.17913079459059, -5.775956770000562]

function AddCalles({ actualizarLista, detalles }) {
  const [nameInput, setNameInput] = useState('')
  const [numAparcamientosInput, setNumAparcamientosInput] = useState(0)
  const [positionMarkerInput, setPositionMarkerInput] = useState(posicionInicial)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)

  const datosValidos = () => nameInput.trim() && numAparcamientosInput > 0

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (currentStep === 1) {
      if (!datosValidos()) {
        alert('Por favor, completa los datos básicos antes de continuar')
        return
      }
      setCurrentStep(2)
      return
    }

    if (!datosValidos()) {
      alert('Por favor, completa todos los campos correctamente')
      return
    }
    setIsSubmitting(true)
    try {
      await createCallesService({
        name: nameInput.trim(),
        numAparcamientos: parseInt(numAparcamientosInput, 10),
        positionMarker: positionMarkerInput
      })
      actualizarLista()
      setNameInput('')
      setNumAparcamientosInput(0)
      setPositionMarkerInput(posicionInicial)
      setCurrentStep(1)
    } catch (error) {
      console.error('Error al crear la calle:', error)
      alert('Error al crear la calle. Inténtalo nuevamente.')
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
          <div className="calles-acciones">
            <button type="submit" className="calles-boton principal">Continuar</button>
          </div>
        </>
      ) : (
        <>
          <p>Toca el mapa para seleccionar la ubicación de la calle.</p>
          <MapWithClickable detalles={detalles} posicionInicial={positionMarkerInput} updatePosition={setPositionMarkerInput} />
          <div className="calles-acciones">
            <button type="button" className="calles-boton" onClick={() => setCurrentStep(1)}>Anterior</button>
            <button type="submit" className="calles-boton principal" disabled={isSubmitting}>
              {isSubmitting ? 'Creando…' : 'Crear calle'}
            </button>
          </div>
        </>
      )}
    </form>
  )
}

export default AddCalles
