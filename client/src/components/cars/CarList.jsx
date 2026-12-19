import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AddCars from './AddCars'
import InfoCard from './InfoCard'
import { IconoCerrar, IconoCoche, IconoMas } from '../iconos'
import { updateCarsService, deleteCarsService, getAllCarsService } from '../../services/cars.service'
import useCargaLista from '../../hooks/useCargaLista'
import EstadoCargaLista from '../EstadoCargaLista'
import { normalizarMatricula } from './matricula'
import '../../styles/formulario.css'
import '../../styles/cars.css'

function CarList({ enPerfil = false }) {
  const navigate = useNavigate()
  const dialogo = useRef(null)
  const tituloDialogo = useId()
  const { lista: list, setLista: setList, estado, cargar } = useCargaLista(getAllCarsService)
  const [mostrarAddCars, setMostrarAddCars] = useState(false)
  const Titulo = enPerfil ? 'h2' : 'h1'
  const estadoCarga = <EstadoCargaLista estado={estado} mensajeCarga="Cargando vehículos…"
    mensajeError="No se han podido cargar tus vehículos." reintentar={cargar} />

  useLayoutEffect(() => {
    if (!mostrarAddCars) return undefined
    const modal = dialogo.current
    modal.showModal()
    return () => { if (modal.open) modal.close() }
  }, [mostrarAddCars])

  const cerrar = () => setMostrarAddCars(false)
  const abrir = () => setMostrarAddCars(true)

  const handleDelete = async (id) => {
    try {
      await deleteCarsService(id)
      setList((coches) => coches.filter((coche) => coche._id !== id))
    } catch (error) {
      console.error(error)
      navigate('/error')
    }
  }

  const handleUpdate = async (id, newCar) => {
    try {
      await updateCarsService(id, newCar)
      const guardado = { ...newCar, matricula: normalizarMatricula(newCar.matricula) }
      setList((coches) => coches.map((coche) => coche._id === id ? { ...coche, ...guardado } : coche))
    } catch (error) {
      console.error(error)
      // datos rechazados (400) o matrícula repetida (409): el formulario muestra el mensaje
      const { status, data } = error.response ?? {}
      if ((status === 400 || status === 409) && data?.errorMessage) throw error
      navigate('/error')
    }
  }

  return (
    <section className={enPerfil ? 'coches' : 'coches coches-pagina'}>
      <header className="coches-cabecera">
        <div>
          <Titulo>{enPerfil ? 'Mis Vehículos' : 'Mis coches'}</Titulo>
          {list && <p>Vehículos registrados: {list.length}</p>}
        </div>
        {list && (
          <button type="button" className="boton boton-primario" onClick={abrir} aria-haspopup="dialog">
            <IconoMas tamano={20} /> Agregar Vehículo
          </button>
        )}
      </header>

      {mostrarAddCars && (
        <dialog ref={dialogo} className="coches-dialogo" aria-labelledby={tituloDialogo}
          onCancel={(event) => {
            event.preventDefault()
            cerrar()
          }}>
          <div className="coches-dialogo-cabecera">
            <h2 id={tituloDialogo}>Agregar Nuevo Vehículo</h2>
            <button type="button" className="boton-icono" aria-label="Cerrar" onClick={cerrar}>
              <IconoCerrar />
            </button>
          </div>
          <AddCars actualizarLista={cargar} />
          {estadoCarga}
        </dialog>
      )}

      {!mostrarAddCars && estadoCarga}
      {list && (list.length === 0 ? (
        <div className="coches-vacio">
          <IconoCoche />
          <p>No tienes vehículos registrados</p>
          <button type="button" className="boton boton-secundario" onClick={abrir} aria-haspopup="dialog">
            Agregar Mi Primer Vehículo
          </button>
        </div>
      ) : (
        <ul className="coches-lista">
          {list.map((coche) => (
            <li key={coche._id}>
              <InfoCard item={coche} onUpdate={handleUpdate} onDelete={handleDelete} enPerfil={enPerfil} />
            </li>
          ))}
        </ul>
      ))}
    </section>
  )
}

export default CarList
