import { IconoMapa } from '../components/iconos'
import '../styles/portada.css'

// Portada pública (S2): sin sesión se ve directamente. El mapa y la hoja de calles llegan en T8.
function Mapa() {
  return (
    <section className="portada" aria-labelledby="portada-titulo">
      <div className="portada-tarjeta">
        <span className="portada-icono" aria-hidden="true">
          <IconoMapa tamano={28} />
        </span>
        <h1 id="portada-titulo" className="portada-titulo">Calles de la Macarena</h1>
        <p className="portada-texto">
          Tu gorrilla digital: mira dónde suele haber sitio antes de dar vueltas. El Gorrilla funciona
          de momento en estas calles de la Macarena y muy pronto verás aquí su mapa.
        </p>
      </div>
    </section>
  )
}

export default Mapa
