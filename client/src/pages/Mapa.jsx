import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../context/auth.context'
import useUbicacion from '../hooks/useUbicacion'
import { callesParaElMapa } from '../utils/disponibilidad'
import { rutaActual } from '../utils/volverA'
import { conZona } from '../utils/zona'
import { avisoDelDato, minutosDelAviso, RESPUESTAS_LLEGADA } from '../utils/avisosMapa'
import { BarraContext } from '../components/shell/barra.context'
import AvisosAparcados from '../components/mapa-publico/AvisosAparcados'
import FichaCalle from '../components/mapa-publico/FichaCalle'
import Flota, { AvisoFlotante, SinConexion } from '../components/mapa-publico/Flota'
import HojaCalles from '../components/mapa-publico/HojaCalles'
import ListaCalles, { MEJORES } from '../components/mapa-publico/ListaCalles'
import MapaCalles from '../components/mapa-publico/MapaCalles'
import PanelCalles from '../components/mapa-publico/PanelCalles'
import { SimboloEstado } from '../components/mapa-publico/SimboloEstado'
import useEscritorio from '../components/mapa-publico/useEscritorio'
import useLectura from '../components/mapa-publico/useLectura'
import '../styles/formulario.css'
import '../styles/portada.css'
import '../styles/mapa-publico.css'

const AVISO_CERRADO = 'mapa-aviso-cerrado'
// Más lejos que esto de todas las calles, llevar allí el mapa solo enseñaría un sitio sin datos.
const CERCA_M = 5_000
const MENSAJES_UBICACION = {
  denegada: 'No tenemos permiso para ver dónde estás. Puedes darlo en los ajustes del navegador.',
  fallida: 'No hemos podido saber dónde estás. Prueba otra vez en un momento.'
}
const LADO = 8
// A la derecha, la columna de controles.
const MARGEN_ESCRITORIO = { top: 12, right: 68, bottom: 12, left: 12 }
const VISTAS = { recogida: 'mejores', minima: 'mejores', media: 'todas', total: 'completa' }

function Mapa() {
  const { isLoggedIn, user } = useContext(AuthContext)
  const { hueco, tapar } = useContext(BarraContext)
  const usuarioId = isLoggedIn ? user?._id : undefined
  const location = useLocation()
  const navigate = useNavigate()
  const escritorio = useEscritorio()
  const { datos, recibidaEn, minutos, estado, sinConexion, consulta, refrescar, reintentar, releer } = useLectura()
  const { estado: estadoUbicacion, posicion, pedir } = useUbicacion()
  const [cochesMovidos, setCochesMovidos] = useState([])
  const [mensajeCerrado, setMensajeCerrado] = useState(false)
  const [recuperada, setRecuperada] = useState(false)
  const [aviso, setAviso] = useState(() => {
    try {
      return localStorage.getItem(AVISO_CERRADO) !== '1'
    } catch {
      return true
    }
  })
  // La lista guarda su parada mientras hay una ficha abierta: al cerrarla vuelve a donde estaba.
  const [paradaLista, setParadaLista] = useState('minima')
  const [paradaFicha, setParadaFicha] = useState('media')
  const [arrastrando, setArrastrando] = useState(false)
  // Si la hoja ocupa de verdad toda la pantalla: la parada pedida puede no existir si la ficha es corta.
  const [llena, setLlena] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  // Píxeles del mapa que tapan los avisos (arriba en el móvil, al pie en el escritorio) y la hoja.
  const [arriba, setArriba] = useState(0)
  const [alPie, setAlPie] = useState(0)
  const [abajo, setAbajo] = useState(0)
  const portada = useRef(null)
  // El asa de la hoja o, en el escritorio, el panel: quien recibe el foco que se queda sin dueño.
  const controlRef = useRef(null)
  const campoRef = useRef(null)
  // Quién abrió la ficha, para devolverle el foco al cerrarla.
  const origen = useRef(null)
  const reintentado = useRef(false)

  const calles = useMemo(() => callesParaElMapa(datos, { minutos, ubicacion: posicion }), [datos, minutos, posicion])
  const calleId = new URLSearchParams(location.search).get('calle')
  const calle = calles.find(({ id }) => id === calleId)
  const disponibilidad = calle && datos.find((dato) => dato?._id === calleId)?.disponibilidad
  const pendiente = location.state?.accionPendiente
  const reanudar = calle && isLoggedIn && (pendiente === 'aparcar'
    || RESPUESTAS_LLEGADA.some(({ evento }) => evento.tipo === pendiente)) ? pendiente : null
  // La pedida también cuenta: al cerrar, el mapa deja de estar inerte antes de devolverle el foco.
  const tapada = !escritorio && llena && (calle ? paradaFicha : paradaLista) === 'total'
  const cerca = !calles.length || calles.some(({ metros }) => metros !== null && metros <= CERCA_M)

  useEffect(() => {
    // Solo se retoma la selección, nunca se envía la acción desde la navegación.
    if (reanudar) navigate(rutaActual(location), { replace: true, state: null })
  }, [reanudar, location, navigate])

  useEffect(() => {
    tapar(tapada)
    return () => tapar(false)
  }, [tapar, tapada])

  // Al desaparecer lo que tenía el foco, este cae en `body`; si está en otro sitio, no se toca.
  const enfocarSiSePerdio = (nodo) => {
    if (document.activeElement === document.body) nodo?.focus()
  }

  const fichaAbierta = calle?.id
  useEffect(() => {
    if (fichaAbierta) {
      origen.current = { ...origen.current, id: fichaAbierta }
      return
    }
    if (!origen.current) return
    const { id, enMapa } = origen.current
    origen.current = null
    const botones = [...portada.current.querySelectorAll('[data-calle]')].filter((boton) => boton.dataset.calle === id
      && getComputedStyle(boton).visibility !== 'hidden')
    enfocarSiSePerdio(botones.find((boton) => boton.matches('.mapa-pin') === Boolean(enMapa)) ?? controlRef.current)
  }, [fichaAbierta])

  useEffect(() => {
    if (sinConexion || !reintentado.current) return
    reintentado.current = false
    setRecuperada(true)
    enfocarSiSePerdio(portada.current.querySelector('#ficha') ?? controlRef.current)
  }, [sinConexion])

  const elegirCalle = (id, enMapa) => {
    if (id === calleId) return
    if (!calle) origen.current = { id, enMapa }
    setParadaFicha('media')
    navigate(`/?${new URLSearchParams({ calle: id })}#ficha`, { replace: Boolean(calle) })
  }
  const volver = () => navigate('/', { replace: true })
  const buscar = () => {
    // De una vez y sin esperar: el teclado del móvil solo se abre si el foco llega con la pulsación.
    flushSync(() => {
      if (calleId) navigate('/', { replace: true })
      setParadaLista('total')
    })
    campoRef.current?.focus({ preventScroll: true })
  }
  const alPulsarTecla = (e) => {
    // React también trae aquí las teclas de lo que se pinta fuera con un portal (el buscador de la
    // barra, junto al menú, o un diálogo): ese Escape no es para la ficha.
    if (e.key !== 'Escape' || !portada.current.contains(e.target)) return
    if (calle) volver()
    else if (tapada) {
      setParadaLista('minima')
      controlRef.current.focus()
    }
  }
  const aparcar = (cocheId) => {
    setCochesMovidos((coches) => coches.includes(cocheId) ? coches : [...coches, cocheId])
    refrescar()
  }
  const cerrarAviso = () => {
    setAviso(false)
    try {
      localStorage.setItem(AVISO_CERRADO, '1')
    } catch {
      // El aviso se cierra, aunque no se pueda recordar para la próxima visita.
    }
  }

  // Sin calles que enseñar, la hoja pequeña mide lo que ocupa el mensaje.
  const resumen = calles.length ? undefined : ''
  const mensajes = (
    <>
      {estado === 'cargando' && <p className="mapa-mensaje" role="status">Cargando calles…</p>}
      {estado === 'error' && <div className="mapa-mensaje" data-resumen={resumen}>
        <p role="alert">No se han podido cargar las calles.</p>
        <button type="button" className="boton boton-secundario" onClick={reintentar}>Reintentar</button>
      </div>}
      {estado === 'listo' && calleId && !calle && <p className="mapa-mensaje" role="status"
        data-resumen={resumen}>Esta calle ya no está disponible.</p>}
      {estado === 'listo' && !calles.length && <p className="mapa-mensaje" role="status"
        data-resumen="">Todavía no hay calles disponibles.</p>}
    </>
  )
  // El mismo contenido va en la hoja del móvil y en el panel del escritorio.
  const contenido = calle ? (
    <FichaCalle key={`${calle.id}:${usuarioId ?? (isLoggedIn ? 'sesion' : 'invitado')}`} calle={calle} autenticado={isLoggedIn}
      usuarioId={usuarioId} reanudar={reanudar} minutosAviso={minutosDelAviso(disponibilidad)}
      aviso={avisoDelDato(disponibilidad, recibidaEn)} recibidaEn={recibidaEn} alAparcar={aparcar} refrescar={refrescar} />
  ) : calles.length > 0 && (
    <ListaCalles ref={campoRef} calles={calles} busqueda={busqueda} alBuscar={setBusqueda} alElegir={(id) => elegirCalle(id, false)}
      vista={escritorio ? 'panel' : arrastrando && VISTAS[paradaLista] === 'mejores' ? 'todas' : VISTAS[paradaLista]} />
  )

  // Un mensaje pendiente no se puede recoger: nadie lo leería.
  const [mejor] = estado === 'listo' && (!calleId || calle) ? calles : []
  const franja = mejor && (
    <>
      <SimboloEstado estado={mejor.senal.estado} />
      <strong>{mejor.nombre}</strong>
      <span>· {calles.length} {calles.length === 1 ? 'calle' : 'calles'}</span>
    </>
  )

  const lejos = estadoUbicacion === 'lista' && !cerca ? 'No hay ninguna calle cerca de ti.' : null
  const mensajeUbicacion = mensajeCerrado ? null : MENSAJES_UBICACION[estadoUbicacion] ?? lejos
  const margen = escritorio ? { ...MARGEN_ESCRITORIO, aviso: alPie && alPie + LADO }
    : { top: arriba + LADO, right: LADO, bottom: abajo, left: LADO }
  const corte = sinConexion && <SinConexion minutos={minutos} alReintentar={() => {
    reintentado.current = true
    releer()
  }} />

  return (
    <section ref={portada} className="portada" aria-labelledby="portada-titulo" onKeyDown={alPulsarTecla}>
      <h1 id="portada-titulo" className="solo-lector">{conZona('Calles', 'de')}</h1>
      <p className="solo-lector" role="status">{recuperada && !sinConexion ? 'Conexión recuperada. Datos al día.' : ''}</p>
      {hueco && !escritorio && createPortal(
        <button type="button" className="barra-buscar" onClick={buscar}>{conZona('Buscar calle', 'en')}</button>, hueco)}
      {escritorio && <PanelCalles ficha={calle?.id} alCerrar={volver} banner={corte} panelRef={controlRef}>
        {mensajes}
        {contenido}
      </PanelCalles>}
      {/* El mapa ocupa siempre el mismo sitio del árbol: al cambiar de ancho no se vuelve a montar. */}
      <div className="portada-mapa" inert={tapada ? '' : undefined}
        style={escritorio ? undefined : { '--mapa-abajo': `${abajo}px` }}>
        <Flota abajo={escritorio} alMedir={escritorio ? setAlPie : setArriba}>
          {!escritorio && corte}
          {mensajeUbicacion && <AvisoFlotante cerrar="Cerrar mensaje" alCerrar={() => setMensajeCerrado(true)}>
            <p role="status">{mensajeUbicacion}</p>
          </AvisoFlotante>}
          {usuarioId && <AvisosAparcados key={usuarioId} calles={calles} cochesMovidos={cochesMovidos}
            consulta={consulta} alSalir={refrescar} />}
          {aviso && <AvisoFlotante role="complementary" aria-label="Qué es El Gorrilla" cerrar="Cerrar aviso" alCerrar={cerrarAviso}>
            <strong>Más barrio, menos vueltas</strong>
            <p>Consulta avisos de aparcamiento de tus vecinos.</p>
          </AvisoFlotante>}
        </Flota>
        {/* En el móvil la ficha ya dice el nombre; con más ancho cabe también sobre la calle. */}
        <MapaCalles calles={calles} elegida={calle?.id ?? null} nombradas={calles.slice(0, MEJORES).map(({ id }) => id)}
          nombrarElegida={escritorio} panel={escritorio} margen={margen} alElegir={(id) => elegirCalle(id, true)}
          ubicacion={posicion} irA={cerca ? posicion : null} ubicando={estadoUbicacion === 'pidiendo'} alUbicar={() => {
            setMensajeCerrado(false)
            pedir()
          }} />
      </div>
      {!escritorio && (
        <HojaCalles ficha={Boolean(calle)} parada={calle ? paradaFicha : paradaLista} alCambiar={calle ? setParadaFicha : setParadaLista}
          alCerrar={volver} arrastrando={arrastrando} alArrastrar={setArrastrando} alMedir={setAbajo} alLlenar={setLlena}
          asaRef={controlRef} franja={franja}>
          {mensajes}
          {contenido}
        </HojaCalles>
      )}
    </section>
  )
}

export default Mapa
