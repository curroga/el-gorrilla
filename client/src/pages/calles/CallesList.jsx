import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../context/auth.context'
import { getAllCallesService } from '../../services/calles.service'
import AddCalles from '../../components/calles/AddCalles'
import DialogoCalle from '../../components/calles/DialogoCalle'
import Search from '../../components/calles/Search'
import { IconoCalles, IconoMapa } from '../../components/iconos'
import MapView from '../../components/maps/MapView'
import '../../styles/calles.css'

function CallesList() {
  const { isAdminIn } = useContext(AuthContext)
  const [list, setList] = useState([])
  const [query, setQuery] = useState('')
  const [isFetching, setIsFetching] = useState(true)
  const [mostrarAddCalles, setMostrarAddCalles] = useState(false)
  const [mostrarMapa, setMostrarMapa] = useState(false)

  useEffect(() => {
    getData()
  }, [])

  async function getData() {
    try {
      const response = await getAllCallesService()
      setList(response.data)
      setIsFetching(false)
    } catch (error) {
      console.log(error)
    }
  }

  if (isFetching) {
    return <div className="calles-pagina"><p role="status">Cargando calles…</p></div>
  }

  const filterList = list.filter((calle) => calle.name.startsWith(query))
  const cerrarAlta = () => setMostrarAddCalles(false)

  return (
    <div className="calles-pagina">
      <header className="calles-cabecera">
        <h1>{isAdminIn ? 'Gestión de calles' : 'Calles'}</h1>
        <p>Consulta las calles y su ubicación.</p>
        <div className="calles-acciones">
          {isAdminIn && (
            <button type="button" className="calles-boton principal" onClick={() => setMostrarAddCalles(true)}>
              <IconoCalles tamano={20} /> Añadir calle
            </button>
          )}
          <button
            type="button"
            className="calles-boton"
            aria-expanded={mostrarMapa}
            aria-controls="calles-mapa-lista"
            onClick={() => setMostrarMapa(!mostrarMapa)}
          >
            <IconoMapa tamano={20} /> {mostrarMapa ? 'Ocultar mapa' : 'Ver mapa'}
          </button>
        </div>
      </header>

      {isAdminIn && mostrarAddCalles && (
        <DialogoCalle tituloId="calles-titulo-alta" onClose={cerrarAlta}>
          <div className="calles-dialogo-cabecera">
            <h2 id="calles-titulo-alta">Añadir calle</h2>
            <button type="button" className="calles-boton" onClick={cerrarAlta}>Cerrar</button>
          </div>
          <AddCalles actualizarLista={getData} detalles={filterList} />
        </DialogoCalle>
      )}

      <div className={mostrarMapa ? 'calles-columnas' : undefined}>
        <section className="calles-tarjeta">
          <div className="calles-lista-cabecera">
            <h2>Lista de calles</h2>
            <span className="count-badge">{filterList.length} {filterList.length === 1 ? 'calle' : 'calles'}</span>
          </div>
          <Search filterCalles={setQuery} />
          {filterList.length === 0 ? (
            <p>No se encontraron calles.</p>
          ) : (
            <ul className="calles-lista">
              {filterList.map((calle) => (
                <li key={calle._id}>
                  <Link to={`/calles/${calle._id}/details`} className="calles-fila">
                    <IconoCalles tamano={22} />
                    <span>
                      <strong>{calle.name}</strong>
                      <small>Capacidad: {calle.numAparcamientos ?? 0} plazas</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="calles-mapa-lista" className="calles-tarjeta" hidden={!mostrarMapa}>
          {mostrarMapa && (
            <>
              <h2>Mapa de calles</h2>
              <MapView detalles={filterList} />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

export default CallesList
