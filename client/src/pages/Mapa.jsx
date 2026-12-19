import { useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../context/auth.context'
import { getCallesPublicasService } from '../services/calles.service'
import { callesParaElMapa } from '../utils/disponibilidad'
import { rutaActual } from '../utils/volverA'
import MapaCalles from '../components/mapa-publico/MapaCalles'
import HojaCalles from '../components/mapa-publico/HojaCalles'
import FichaCalle from '../components/mapa-publico/FichaCalle'
import '../styles/portada.css'
import '../styles/mapa-publico.css'

const AVISO_CERRADO = 'mapa-aviso-cerrado'

function Mapa() {
  const { isLoggedIn } = useContext(AuthContext)
  const location = useLocation()
  const navigate = useNavigate()
  const [calles, setCalles] = useState([])
  const [estado, setEstado] = useState('cargando')
  const [consulta, setConsulta] = useState(0)
  const [abierta, setAbierta] = useState(false)
  const [aviso, setAviso] = useState(() => {
    try {
      return localStorage.getItem(AVISO_CERRADO) !== '1'
    } catch {
      return true
    }
  })
  const controlRef = useRef(null)
  const devolverFoco = useRef(false)
  const calleId = new URLSearchParams(location.search).get('calle')
  const calle = calles.find(({ id }) => id === calleId)
  const reanudar = Boolean(calle && isLoggedIn && location.state?.accionPendiente === 'aparcar')

  useEffect(() => {
    const peticion = new AbortController()
    getCallesPublicasService(peticion.signal).then(({ data }) => {
      if (peticion.signal.aborted) return
      const lista = callesParaElMapa(data)
      setCalles(lista)
      setEstado('listo')
    }).catch(() => {
      if (!peticion.signal.aborted) setEstado('error')
    })
    return () => peticion.abort()
  }, [consulta])

  useEffect(() => {
    // Solo se retoma la selección. La ficha nunca confirma un aparcamiento desde la navegación.
    if (reanudar) navigate(rutaActual(location), { replace: true, state: null })
  }, [reanudar, location, navigate])

  useEffect(() => {
    if (!calle && devolverFoco.current) {
      controlRef.current?.focus()
      devolverFoco.current = false
    }
  }, [calle])

  const elegirCalle = (id) => {
    if (id !== calleId) navigate(`/?${new URLSearchParams({ calle: id })}#ficha`, { replace: Boolean(calle) })
  }
  const volver = () => {
    setAbierta(true)
    devolverFoco.current = true
    navigate('/', { replace: true })
  }
  const refrescar = () => setConsulta((valor) => valor + 1)

  return (
    <section className="portada" aria-labelledby="portada-titulo">
      <h1 id="portada-titulo" className="solo-lector">Calles de la Macarena</h1>
      {aviso && <aside className="portada-aviso" aria-label="Qué es El Gorrilla">
        <div>
          <strong>Tu gorrilla digital: mira dónde hay sitio antes de dar vueltas</strong>
          <p>El Gorrilla funciona de momento en estas calles de la Macarena</p>
        </div>
        <button type="button" className="boton-icono" aria-label="Cerrar aviso" onClick={() => {
          setAviso(false)
          try {
            localStorage.setItem(AVISO_CERRADO, '1')
          } catch {
            // El aviso se cierra, aunque no se pueda recordar para la próxima visita.
          }
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </aside>}
      <MapaCalles calles={calles} alElegir={elegirCalle} />
      {estado === 'cargando' && <p className="mapa-mensaje" role="status">Cargando calles…</p>}
      {estado === 'error' && <div className="mapa-mensaje">
        <p role="alert">No se han podido cargar las calles.</p>
        <button type="button" className="boton boton-secundario" onClick={() => {
          setEstado('cargando')
          refrescar()
        }}>Reintentar</button>
      </div>}
      {estado === 'listo' && calleId && !calle && <p className="mapa-mensaje" role="status">Esta calle ya no está disponible.</p>}
      {estado === 'listo' && !calles.length && <p className="mapa-mensaje" role="status">Todavía no hay calles disponibles.</p>}
      {calle ? (
        <FichaCalle key={calle.id} calle={calle} autenticado={isLoggedIn} reanudar={reanudar}
          alVolver={volver} alAparcar={refrescar} />
      ) : calles.length > 0 && (
        <HojaCalles calles={calles} abierta={abierta} alternar={() => setAbierta((valor) => !valor)}
          alElegir={elegirCalle} controlRef={controlRef} />
      )}
    </section>
  )
}

export default Mapa
