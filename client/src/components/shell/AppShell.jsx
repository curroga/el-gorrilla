import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, matchPath, useLocation, useNavigate } from 'react-router-dom'
import { AuthContext, cerrarSesion } from '../../context/auth.context'
import { esRutaDeSesion, estadoDeVuelta, rutaActual, rutaDeVuelta } from '../../utils/volverA'
import useEscritorio from '../mapa-publico/useEscritorio'
import { BarraContext } from './barra.context'
import ControlTema from './ControlTema'
import {
  IconoCalles,
  IconoCoche,
  IconoCrearCuenta,
  IconoEntrar,
  IconoMapa,
  IconoMenu,
  IconoPerfil,
  IconoSalir,
  Logo
} from '../iconos'
import '../../styles/shell.css'

const PESTANAS = [
  { to: '/', texto: 'Mapa', Icono: IconoMapa, privada: false },
  { to: '/cars', texto: 'Mis coches', Icono: IconoCoche, privada: true },
  { to: '/profile', texto: 'Perfil', Icono: IconoPerfil, privada: true }
]

// Valor de `aria-current` de una pestaña, o undefined si no es la suya. En Entrar y Crear cuenta
// es la que se pidió y a la que se volverá: 'true' y no 'page', porque aún no se está en ella.
export function actualDe(to, { pathname, state }) {
  const enSesion = esRutaDeSesion(pathname)
  const volverA = state?.volverA
  // Una vuelta que no se va a respetar tampoco marca nada.
  if (enSesion && (!volverA || rutaDeVuelta(volverA) !== volverA)) return undefined
  const ruta = enSesion ? volverA.replace(/[?#].*$/, '') : pathname
  if (!matchPath({ path: to, end: to === '/' }, ruta)) return undefined
  return enSesion ? 'true' : 'page'
}

// Estructura de la app (S2, S13): barra superior con marca y menú, contenido y barra de pestañas;
// con ancho de escritorio las secciones suben a la barra superior.
// En el móvil, sobre el mapa, la misma barra flota y hace sitio al buscador de la página.
function AppShell({ children }) {
  const { isLoggedIn, isAdminIn, user, authenticaUser } = useContext(AuthContext)
  const location = useLocation()
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [hueco, setHueco] = useState(null)
  const [tapada, setTapada] = useState(false)
  const barra = useMemo(() => ({ hueco, tapar: setTapada }), [hueco])
  const enMapa = location.pathname === '/'
  const escritorio = useEscritorio()
  const idMenu = useId()
  const botonRef = useRef(null)
  const panelRef = useRef(null)

  // Al cambiar de formulario, mantener el destino y la acción que trajeron al usuario.
  const enSesion = esRutaDeSesion(location.pathname)
  const estadoSesion = estadoDeVuelta(
    rutaDeVuelta(enSesion ? location.state?.volverA : rutaActual(location)),
    enSesion ? location.state?.accionPendiente : undefined
  )

  // Cualquier navegación cierra el menú, y también que algo tape la barra.
  useEffect(() => {
    setMenuAbierto(false)
  }, [location.pathname, tapada])

  // Tocar fuera del menú lo cierra.
  useEffect(() => {
    if (!menuAbierto) return undefined
    const alTocar = (e) => {
      if (panelRef.current?.contains(e.target) || botonRef.current?.contains(e.target)) return
      setMenuAbierto(false)
    }
    document.addEventListener('pointerdown', alTocar)
    return () => document.removeEventListener('pointerdown', alTocar)
  }, [menuAbierto])

  const cerrarMenu = () => setMenuAbierto(false)

  const alPulsarTecla = (e) => {
    if (e.key === 'Escape' && menuAbierto) {
      e.stopPropagation()
      setMenuAbierto(false)
      botonRef.current?.focus()
    }
  }

  const handleLogout = () => {
    cerrarSesion(authenticaUser)
    setMenuAbierto(false)
    navigate('/')
  }

  // Una sola navegación, en la barra superior o abajo según el ancho: nunca dos, una de ellas oculta.
  const secciones = (
    <nav className={escritorio ? 'barra-secciones' : 'barra-pestanas'} aria-label="Principal">
      <ul>
        {PESTANAS.map(({ to, texto, Icono, privada }) => (
          <li key={to}>
            <Link to={to} className={escritorio ? 'seccion' : 'pestana'} aria-current={actualDe(to, location)}>
              <Icono tamano={escritorio ? 20 : 24} />
              <span>
                {texto}
                {privada && !isLoggedIn ? (
                  <>
                    {' '}
                    <span className="solo-lector">(necesita cuenta)</span>
                  </>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )

  return (
    <div className="App app-shell">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>

      <header className={enMapa ? 'barra-superior barra-flotante' : 'barra-superior'}
        inert={tapada ? '' : undefined} onKeyDown={alPulsarTecla}>
        <Link to="/" className="marca">
          <Logo />
          <span>El Gorrilla</span>
        </Link>

        {escritorio && secciones}
        {enMapa && !escritorio && <div ref={setHueco} className="barra-hueco" />}

        <div className="barra-superior-fin">
          {isLoggedIn ? null : (
            <Link to="/login" state={estadoSesion} className="boton-enlace">
              Entrar
            </Link>
          )}
          <button
            ref={botonRef}
            type="button"
            className="boton-icono boton-menu"
            aria-label="Menú"
            aria-expanded={menuAbierto}
            aria-controls={idMenu}
            onClick={() => setMenuAbierto((abierto) => !abierto)}
          >
            <IconoMenu />
          </button>
        </div>

        <div
          ref={panelRef}
          id={idMenu}
          className="menu-panel"
          role="group"
          aria-label="Menú"
          hidden={!menuAbierto}
        >
          {isLoggedIn ? (
            <>
              <p className="menu-usuario">
                <span className="menu-avatar" aria-hidden="true">
                  {user?.username?.charAt(0).toUpperCase()}
                </span>
                <span className="menu-usuario-texto">
                  <span className="menu-usuario-etiqueta">Sesión iniciada como</span>
                  <span className="menu-usuario-nombre">{user?.username}</span>
                </span>
              </p>
              <ul className="menu-lista">
                <li>
                  <Link to="/calles" className="menu-item" onClick={cerrarMenu}>
                    <IconoCalles tamano={22} />
                    {isAdminIn ? 'Gestionar calles' : 'Mapa de calles'}
                  </Link>
                </li>
                <li>
                  <button type="button" className="menu-item" onClick={handleLogout}>
                    <IconoSalir tamano={22} />
                    Salir
                  </button>
                </li>
              </ul>
            </>
          ) : (
            <ul className="menu-lista">
              <li>
                <Link to="/login" state={estadoSesion} className="menu-item" onClick={cerrarMenu}>
                  <IconoEntrar tamano={22} />
                  Entrar
                </Link>
              </li>
              <li>
                <Link to="/signup" state={estadoSesion} className="menu-item" onClick={cerrarMenu}>
                  <IconoCrearCuenta tamano={22} />
                  Crear cuenta
                </Link>
              </li>
            </ul>
          )}
          <div className="menu-separador" aria-hidden="true" />
          <ControlTema />
        </div>
      </header>

      <main id="contenido" className="app-contenido" tabIndex={-1}>
        <BarraContext.Provider value={barra}>{children}</BarraContext.Provider>
      </main>

      {!escritorio && secciones}
    </div>
  )
}

export default AppShell
