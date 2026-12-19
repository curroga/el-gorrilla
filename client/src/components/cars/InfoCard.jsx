import { useId, useState } from 'react'
import { carFormError } from '../../utils/carValidation'
import { IconoAlerta, IconoCheck, IconoCoche } from '../iconos'

function FormEdit({ item, onUpdate, cancelar }) {
  const id = useId()
  const [modelo, setModelo] = useState(item.modelo)
  const [matricula, setMatricula] = useState(item.matricula)
  const [color, setColor] = useState(item.color ?? '')
  const [errorMessage, setErrorMessage] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    const newCar = { modelo, matricula, color }
    const formError = carFormError(newCar)
    setErrorMessage(formError)
    if (formError) return
    onUpdate(item._id, newCar)
    cancelar()
  }

  return (
    <form className="coches-formulario" aria-label={`Editar ${item.modelo}`} onSubmit={handleSubmit}>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-modelo`}>Modelo</label>
        <input className="campo-entrada" id={`${id}-modelo`} name="modelo" type="text"
          value={modelo} onChange={(event) => setModelo(event.target.value)} />
      </div>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-color`}>Color</label>
        <input className="campo-entrada" id={`${id}-color`} name="color" type="text"
          value={color} onChange={(event) => setColor(event.target.value)} />
      </div>
      <div className="campo">
        <label className="campo-etiqueta" htmlFor={`${id}-matricula`}>Matrícula</label>
        <input className="campo-entrada" id={`${id}-matricula`} name="matricula" type="text"
          value={matricula} onChange={(event) => setMatricula(event.target.value)} />
      </div>
      {errorMessage && (
        <p className="formulario-error" role="alert"><IconoAlerta tamano={20} /> {errorMessage}</p>
      )}
      <div className="coches-acciones">
        <button type="submit" className="boton boton-primario"><IconoCheck tamano={18} /> Guardar Cambios</button>
        <button type="button" className="boton boton-secundario" onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  )
}

function InfoCard({ item, onUpdate, onDelete, enPerfil = false }) {
  const [isEdit, setIsEdit] = useState(false)
  const Titulo = enPerfil ? 'h3' : 'h2'
  return (
    <article className="coches-tarjeta">
      <header className="coches-tarjeta-cabecera">
        <IconoCoche />
        <Titulo>{item.modelo}</Titulo>
      </header>
      {isEdit ? (
        <FormEdit item={item} onUpdate={onUpdate} cancelar={() => setIsEdit(false)} />
      ) : (
        <>
          <dl className="coches-datos">
            <div><dt>Matrícula</dt><dd>{item.matricula}</dd></div>
            <div><dt>Color</dt><dd>{item.color || 'Sin indicar'}</dd></div>
          </dl>
          <div className="coches-acciones">
            <button type="button" className="boton boton-secundario" onClick={() => setIsEdit(true)}
              aria-label={`Editar ${item.modelo}, ${item.matricula}`}>Editar</button>
            <button type="button" className="boton boton-secundario coches-eliminar" onClick={() => onDelete(item._id)}
              aria-label={`Eliminar ${item.modelo}, ${item.matricula}`}>Eliminar</button>
          </div>
        </>
      )}
    </article>
  )
}

export default InfoCard
