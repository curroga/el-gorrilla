import { Link } from 'react-router-dom'
import { IconoAlerta } from '../../components/iconos'
import '../../styles/errores.css'

function NotFound() {
  return (
    <section className="pagina-error">
      <IconoAlerta />
      <h1>Página no encontrada</h1>
      <p>La dirección solicitada no existe.</p>
      <Link to="/" className="boton boton-texto">Volver al mapa</Link>
    </section>
  )
}

export default NotFound
