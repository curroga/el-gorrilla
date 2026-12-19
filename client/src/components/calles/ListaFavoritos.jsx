import { Link } from 'react-router-dom'
import { getCallesFavoritas } from '../../services/calles.service'
import useCargaLista from '../../hooks/useCargaLista'
import EstadoCargaLista from '../EstadoCargaLista'
import '../../styles/favoritos.css'

function ListaFavoritos() {
  const { lista, estado, cargar } = useCargaLista(getCallesFavoritas)

  return (
    <section className="favoritos" aria-labelledby="favoritos-titulo">
      <h3 id="favoritos-titulo" className="favoritos-titulo">Lista de Calles favoritas</h3>
      <EstadoCargaLista estado={estado} mensajeCarga="Cargando calles favoritas…"
        mensajeError="No se han podido cargar tus calles favoritas." reintentar={cargar} />
      {lista && (
        <ul className="favoritos-lista">
          {lista.map((calle) => (
            <li key={calle._id} className="favoritos-item">
              <Link className="favoritos-enlace" to={`/calles/${calle._id}/details`}>
                {calle.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default ListaFavoritos
