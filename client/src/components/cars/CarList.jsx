import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AddCars from './AddCars'
import InfoCard from './InfoCard'
import { IconoCerrar, IconoCoche, IconoMas } from '../iconos'
import { updateCarsService, deleteCarsService, getAllCarsService } from '../../services/cars.service'
import '../../styles/formulario.css'
import '../../styles/cars.css'

function CarList({ enPerfil = false }) {
  const navigate = useNavigate()
  const dialogo = useRef(null)
  const tituloDialogo = useId()
  const [list, setList] = useState([])
  const [isFetching, setIsFetching] = useState(true)
  const [mostrarAddCars, setMostrarAddCars] = useState(false)
  const Titulo = enPerfil ? 'h2' : 'h1'

  const getData = async () => {
    try {
      const response = await getAllCarsService()
      setList(response.data)
      setIsFetching(false)
    } catch (error) {
      console.error(error)
    }
  }

  useEffect(() => { getData() }, [])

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
      setList((coches) => coches.map((coche) => coche._id === id ? { ...coche, ...newCar } : coche))
    } catch (error) {
      console.error(error)
      navigate('/error')
    }
  }

  return (
    <section className={enPerfil ? 'coches' : 'coches coches-pagina'}>
      <header className="coches-cabecera">
        <div>
          <Titulo>{enPerfil ? 'Mis Vehículos' : 'Mis coches'}</Titulo>
          {!isFetching && <p>Vehículos registrados: {list.length}</p>}
        </div>
        {!isFetching && (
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
          <AddCars actualizarLista={getData} />
        </dialog>
      )}

      {isFetching ? (
        <p role="status">Cargando vehículos…</p>
      ) : list.length === 0 ? (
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
      )}
    </section>
  )
}

export default CarList
