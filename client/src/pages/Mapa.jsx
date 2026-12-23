import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../context/auth.context'
import { getCallesPublicasService } from '../services/calles.service'
import useCambiosPublicos from '../hooks/useCambiosPublicos'
import { callesParaElMapa } from '../utils/disponibilidad'
import { rutaActual } from '../utils/volverA'
import { avisoDelDato, minutosDelAviso, RESPUESTAS_LLEGADA } from '../utils/avisosMapa'
import AvisosAparcados from '../components/mapa-publico/AvisosAparcados'
import MapaCalles from '../components/mapa-publico/MapaCalles'
import HojaCalles from '../components/mapa-publico/HojaCalles'
import FichaCalle from '../components/mapa-publico/FichaCalle'
import '../styles/portada.css'
import '../styles/mapa-publico.css'

const AVISO_CERRADO = 'mapa-aviso-cerrado'
// Nada tapa todavía el mapa: la hoja y la ficha van debajo.
const MARGEN_MAPA = { top: 0, right: 0, bottom: 0, left: 0 }

function Mapa() {
  const { isLoggedIn, user } = useContext(AuthContext)
  const usuarioId = isLoggedIn ? user?._id : undefined
  const location = useLocation()
  const navigate = useNavigate()
  const [{ calles, minutos, avisos, recibidaEn }, setLectura] = useState({
    calles: [], minutos: new Map(), avisos: new Map(), recibidaEn: 0
  })
  const [cochesMovidos, setCochesMovidos] = useState([])
  const [estado, setEstado] = useState('cargando')
  const [consulta, setConsulta] = useState(0)
  // Lectura pública en curso y si llegó algún aviso en vivo mientras tanto.
  const lectura = useRef({ actual: null, otra: false })
  const hayLectura = useRef(false)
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
  const pendiente = location.state?.accionPendiente
  const reanudar = calle && isLoggedIn && (pendiente === 'aparcar'
    || RESPUESTAS_LLEGADA.some(({ evento }) => evento.tipo === pendiente)) ? pendiente : null

  // Una lectura del usuario (carga inicial, Reintentar, tras aparcar o salir) sustituye
  // a la que haya en curso y muestra su error. Una en vivo nunca aborta la que está en
  // curso: los avisos que llegan mientras tanto se juntan en una sola lectura más,
  // que empieza cuando termine la actual (con éxito o con error).
  const leer = useCallback((delUsuario) => {
    const estado = lectura.current
    estado.actual?.abort()
    estado.otra = false
    const peticion = new AbortController()
    estado.actual = peticion
    // Sin una lectura previa no hay marcadores que conservar: el fallo se muestra.
    const enSegundoPlano = !delUsuario && hayLectura.current
    getCallesPublicasService(peticion.signal).then(({ data }) => {
      if (peticion.signal.aborted) return
      const recibidaEn = Date.now()
      const lista = callesParaElMapa(data)
      const minutos = new Map(data.map((dato) => [dato?._id, minutosDelAviso(dato?.disponibilidad)]))
      const avisos = new Map(data.map((dato) => [dato?._id, avisoDelDato(dato?.disponibilidad, recibidaEn)]))
      hayLectura.current = true
      setLectura({ calles: lista, minutos, avisos, recibidaEn })
      setEstado('listo')
    }).catch(() => {
      // Un fallo en segundo plano conserva los últimos marcadores y el estado.
      if (!peticion.signal.aborted && !enSegundoPlano) setEstado('error')
    }).finally(() => {
      if (estado.actual !== peticion) return
      estado.actual = null
      if (estado.otra) leer(false)
    })
  }, [])

  useEffect(() => {
    const estado = lectura.current
    return () => {
      estado.actual?.abort()
      estado.actual = null
    }
  }, [])

  useEffect(() => {
    leer(true)
  }, [consulta, leer])

  // Las lecturas en vivo no cambian `consulta`, para no reactivar AvisosAparcados.
  useCambiosPublicos(() => {
    if (lectura.current.actual) lectura.current.otra = true
    else leer(false)
  })

  useEffect(() => {
    // Solo se retoma la selección, nunca se envía la acción desde la navegación.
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
  const refrescar = () => {
    setConsulta((valor) => valor + 1)
  }
  const aparcar = (cocheId) => {
    setCochesMovidos((coches) => coches.includes(cocheId) ? coches : [...coches, cocheId])
    refrescar()
  }

  // En el móvil la ficha ya dice el nombre; con más ancho cabe también sobre la calle.
  const nombrarElegida = window.matchMedia?.('(min-width: 48rem)').matches ?? false

  return (
    <section className="portada" aria-labelledby="portada-titulo">
      <h1 id="portada-titulo" className="solo-lector">Calles de tu barrio</h1>
      {aviso && <aside className="portada-aviso" aria-label="Qué es El Gorrilla">
        <div>
          <strong>Más barrio, menos vueltas</strong>
          <p>Consulta avisos de aparcamiento en tu barrio.</p>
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
      {usuarioId && <AvisosAparcados key={usuarioId} calles={calles} cochesMovidos={cochesMovidos}
        consulta={consulta} alSalir={refrescar} />}
      <MapaCalles calles={calles} elegida={calle?.id ?? null} nombradas={calles.slice(0, 3).map(({ id }) => id)}
        nombrarElegida={nombrarElegida} margen={MARGEN_MAPA} alElegir={elegirCalle} />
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
        <FichaCalle key={`${calle.id}:${usuarioId ?? (isLoggedIn ? 'sesion' : 'invitado')}`} calle={calle} autenticado={isLoggedIn}
          usuarioId={usuarioId} reanudar={reanudar} minutosAviso={minutos.get(calle.id) ?? null}
          aviso={avisos.get(calle.id) ?? null}
          recibidaEn={recibidaEn} alVolver={volver} alAparcar={aparcar} refrescar={refrescar} />
      ) : calles.length > 0 && (
        <HojaCalles calles={calles} abierta={abierta} alternar={() => setAbierta((valor) => !valor)}
          alElegir={elegirCalle} controlRef={controlRef} />
      )}
    </section>
  )
}

export default Mapa
