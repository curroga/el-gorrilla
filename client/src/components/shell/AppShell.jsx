import { useContext, useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../../context/auth.context'
import { esRutaDeSesion, estadoDeVuelta, rutaActual, rutaDeVuelta } from '../../utils/volverA'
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

// Estructura de la app (S2, S13): barra superior con marca y menú, contenido y barra de pestañas.
function AppShell({ children }) {
  const { isLoggedIn, isAdminIn, user, authenticaUser } = useContext(AuthContext)
  const location = useLocation()
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const idMenu = useId()
  const botonRef = useRef(null)
  const panelRef = useRef(null)

  // Al cambiar de formulario, mantener el destino y la acción que trajeron al usuario.
  const enSesion = esRutaDeSesion(location.pathname)
  const estadoSesion = estadoDeVuelta(
    rutaDeVuelta(enSesion ? location.state?.volverA : rutaActual(location)),
    enSesion ? location.state?.accionPendiente : undefined
  )

  // Cualquier navegación cierra el menú.
  useEffect(() => {
    setMenuAbierto(false)
  }, [location.pathname])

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
    localStorage.removeItem('authToken')
    authenticaUser()
    setMenuAbierto(false)
    navigate('/')
  }

  return (
    <div className="App app-shell">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>

      <header className="barra-superior" onKeyDown={alPulsarTecla}>
        <Link to="/" className="marca">
          <Logo />
          <span>El Gorrilla</span>
        </Link>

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
        {children}
      </main>

      <nav className="barra-pestanas" aria-label="Principal">
        <ul>
          {PESTANAS.map(({ to, texto, Icono, privada }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} className="pestana">
                <Icono />
                <span>
                  {texto}
                  {privada && !isLoggedIn ? (
                    <>
                      {' '}
                      <span className="solo-lector">(necesita cuenta)</span>
                    </>
                  ) : null}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export default AppShell
