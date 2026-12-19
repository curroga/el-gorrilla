import { Link } from 'react-router-dom'
import { IconoAlerta } from '../../components/iconos'
import '../../styles/errores.css'

function Error() {
  return (
    <section className="pagina-error">
      <IconoAlerta />
      <h1>Algo ha salido mal</h1>
      <p>No se pudo completar la operación.</p>
      <Link to="/" className="boton boton-texto">Volver al mapa</Link>
    </section>
  )
}

export default Error
