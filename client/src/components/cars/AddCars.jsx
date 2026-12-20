import { useId, useRef, useState } from 'react'
import { createCarsService } from '../../services/cars.service'
import { carFormError } from '../../utils/carValidation'
import { IconoAlerta, IconoCheck } from '../iconos'
import { AYUDA_MATRICULA } from './matricula'

function AddCars({ actualizarLista }) {
  const id = useId()
  const [modelo, setModelo] = useState('')
  const [matricula, setMatricula] = useState('')
  const [color, setColor] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitting = useRef(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting.current) return
    const newCar = { modelo, matricula, color }
    const formError = carFormError(newCar)
    setErrorMessage(formError)
    if (formError) return

    submitting.current = true
    setIsSubmitting(true)
    try {
      await createCarsService(newCar)
      actualizarLista()
    } catch (error) {
      console.error(error)
      setErrorMessage(error.response?.data?.errorMessage || 'No se pudo agregar el vehículo')
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <form className="coches-formulario" onSubmit={handleSubmit}>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-modelo`}>Modelo del Vehículo</label>
        <input className="campo-entrada" id={`${id}-modelo`} name="modelo" type="text"
          value={modelo} onChange={(event) => setModelo(event.target.value)} />
      </div>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-matricula`}>Matrícula</label>
        <input className="campo-entrada" id={`${id}-matricula`} name="matricula" type="text"
          aria-describedby={`${id}-matricula-ayuda`} autoCapitalize="characters"
          value={matricula} onChange={(event) => setMatricula(event.target.value)} />
        <p id={`${id}-matricula-ayuda`} className="campo-ayuda">{AYUDA_MATRICULA}</p>
      </div>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-color`}>Color</label>
        <input className="campo-entrada" id={`${id}-color`} name="color" type="text"
          value={color} onChange={(event) => setColor(event.target.value)} />
      </div>
      {errorMessage && (
        <p className="formulario-error" role="alert"><IconoAlerta tamano={20} /> {errorMessage}</p>
      )}
      <button className="boton boton-primario" type="submit" disabled={isSubmitting}>
        <IconoCheck tamano={18} /> Agregar Vehículo
      </button>
    </form>
  )
}

export default AddCars
