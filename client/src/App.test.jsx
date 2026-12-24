import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState } from 'react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { AuthContext, AuthWrapper } from './context/auth.context'
import { ThemeWrapper } from './context/theme.context'
import { mockUser } from './test/mocks/handlers'
import { mockSistemaOscuro } from './test/matchMedia'
import App from './App'
import { OPCIONES_ROUTER } from './utils/router'

vi.mock('./services/auth.service', () => ({
  loginService: vi.fn(),
  signupService: vi.fn(),
  verifyService: vi.fn()
}))
vi.mock('./services/cars.service', () => ({
  getAllCarsService: vi.fn(() => Promise.resolve({ data: [] })),
  createCarsService: vi.fn(),
  getCarsDetailsService: vi.fn(),
  deleteCarsService: vi.fn(),
  updateCarsService: vi.fn()
}))
vi.mock('./services/calles.service', () => ({
  getCallesPublicasService: vi.fn(() => new Promise(() => {})),
  registrarEventoVecinalService: vi.fn(),
  getAllCallesService: vi.fn(() => Promise.resolve({ data: [] })),
  getCallesFavoritas: vi.fn(() => Promise.resolve({ data: [] })),
  createCallesService: vi.fn(),
  getCallesDetailsService: vi.fn(),
  deleteCallesService: vi.fn(),
  updateCallesService: vi.fn(),
  updateCochesEnCallesService: vi.fn(),
  deleteCochesEnCallesService: vi.fn(),
  updateCallesFavoritasService: vi.fn(),
  deleteCallesFavoritasService: vi.fn()
}))

import { loginService, signupService, verifyService } from './services/auth.service'
import { getAllCallesService, getCallesPublicasService, registrarEventoVecinalService, updateCochesEnCallesService } from './services/calles.service'
import { getAllCarsService } from './services/cars.service'

// AuthContext con estado: authenticaUser mira el token como haría /auth/verify.
function AuthFalso({ children, inicial }) {
  const [isLoggedIn, setLogged] = useState(inicial)
  const authenticaUser = () => setLogged(Boolean(localStorage.getItem('authToken')))
  const value = { isLoggedIn, user: isLoggedIn ? mockUser : null, isAdminIn: false, authenticaUser }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function Ruta() {
  const location = useLocation()
  return (
    <>
      <output data-testid="ruta-actual">{location.pathname + location.search + location.hash}</output>
      <output data-testid="estado-ruta">{JSON.stringify(location.state)}</output>
    </>
  )
}

const montar = (ruta, { conSesion = false, sesionReal = false } = {}) => {
  const Sesion = sesionReal ? AuthWrapper : AuthFalso
  return render(
    <ThemeWrapper>
      <MemoryRouter {...OPCIONES_ROUTER} initialEntries={[ruta]}>
        <Sesion inicial={conSesion}>
          <App />
          <Ruta />
        </Sesion>
      </MemoryRouter>
    </ThemeWrapper>
  )
}

const rutaActual = () => screen.getByTestId('ruta-actual').textContent

describe('Rutas (S2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCallesPublicasService.mockReset().mockImplementation(() => new Promise(() => {}))
    getAllCarsService.mockReset().mockResolvedValue({ data: [] })
    localStorage.clear()
    mockSistemaOscuro(false)
  })

  it('/ es el mapa público, sin sesión', () => {
    montar('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Calles' })).toBeInTheDocument()
    expect(rutaActual()).toBe('/')
    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument()
  })

  it('/ con sesión también es el mapa', () => {
    montar('/', { conSesion: true })
    expect(screen.getByRole('heading', { level: 1, name: 'Calles' })).toBeInTheDocument()
  })

  it('/login muestra el formulario de entrar', () => {
    montar('/login')
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
  })

  it.each(['/cars', '/profile', '/profile/apariencia', '/calles', '/calles/abc/details', '/calles/abc/edit'])(
    'la ruta privada %s sin sesión lleva a /login y conserva el destino',
    (ruta) => {
      montar(ruta)
      expect(rutaActual()).toBe('/login')
      expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
      expect(JSON.parse(screen.getByTestId('estado-ruta').textContent)).toMatchObject({ volverA: ruta })
      expect(getAllCarsService).not.toHaveBeenCalled()
    }
  )

  it.each([['Mis coches', '/cars'], ['Perfil', '/profile']])('sin sesión, pulsar %s deja marcada esa pestaña', (nombre, href) => {
    montar('/')
    const nav = within(screen.getByRole('navigation', { name: 'Principal' }))
    fireEvent.click(nav.getByRole('link', { name: new RegExp(`^${nombre}`) }))
    expect(rutaActual()).toBe('/login')
    expect(nav.getAllByRole('link').filter((a) => a.hasAttribute('aria-current'))
      .map((a) => [a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([[href, 'true']])
  })

  it.each(['/cars', '/profile'])('Salir desde %s lleva al mapa y no a Entrar', async (ruta) => {
    montar(ruta, { conSesion: true })
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Menú' })).getByRole('button', { name: 'Salir' }))
    expect(rutaActual()).toBe('/')
    expect(screen.getByTestId('estado-ruta').textContent).toBe('null')
    expect(screen.getByRole('heading', { level: 1, name: 'Calles' })).toBeInTheDocument()
  })

  it('tras entrar vuelve a la ruta privada que pedía', async () => {
    loginService.mockResolvedValue({ data: { authToken: 'tok' } })
    montar('/cars')
    expect(rutaActual()).toBe('/login')
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(rutaActual()).toBe('/cars'))
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getByRole('link', { name: /^Mis coches/ })).toHaveAttribute('aria-current', 'page')
  })

  it('Mis coches conserva /cars al pasar de Entrar a Crear cuenta por el menú', async () => {
    signupService.mockResolvedValue({ data: {} })
    loginService.mockResolvedValue({ data: { authToken: 'tok' } })
    montar('/')
    fireEvent.click(screen.getByRole('link', { name: /^Mis coches/ }))
    expect(rutaActual()).toBe('/login')
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const menu = within(screen.getByRole('group', { name: 'Menú' }))
    fireEvent.click(menu.getByRole('link', { name: 'Crear cuenta' }))
    expect(rutaActual()).toBe('/signup')
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@example.test' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    await waitFor(() => expect(rutaActual()).toBe('/cars'))
    expect(screen.getByRole('link', { name: 'Mis coches' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['cabecera', 'menú'])('Entrar desde Crear cuenta conserva la ficha y la acción por %s', async (origen) => {
    loginService.mockResolvedValue({ data: { authToken: 'tok' } })
    montar({ pathname: '/signup', state: { volverA: '/?calle=feria#ficha', accionPendiente: 'aparcar' } })
    if (origen === 'menú') fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const ambito = origen === 'menú' ? screen.getByRole('group', { name: 'Menú' }) : screen.getByRole('banner')
    fireEvent.click(within(ambito).getByRole('link', { name: 'Entrar' }))
    expect(rutaActual()).toBe('/login')
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(rutaActual()).toBe('/?calle=feria#ficha'))
    expect(JSON.parse(screen.getByTestId('estado-ruta').textContent)).toEqual({ accionPendiente: 'aparcar' })
  })

  it('el enlace Entrar de la barra superior devuelve a la página actual', async () => {
    loginService.mockResolvedValue({ data: { authToken: 'tok' } })
    montar('/?calle=feria#ficha')
    fireEvent.click(within(screen.getByRole('banner')).getAllByRole('link', { name: 'Entrar' })[0])
    expect(rutaActual()).toBe('/login')
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(rutaActual()).toBe('/?calle=feria#ficha'))
  })

  it.each(['Ya tengo cuenta', 'Crear cuenta'])('%s vuelve a la ficha y al selector, sin aparcar', async (opcion) => {
    getCallesPublicasService.mockResolvedValue({ data: [{
      _id: 'feria', name: 'Calle Feria', positionMarker: [37.4, -5.99],
      disponibilidad: { nivel: '3', tipo: 'sin_datos' }, historico: null
    }] })
    signupService.mockResolvedValue({ data: {} })
    loginService.mockResolvedValue({ data: { authToken: 'token-de-prueba' } })
    verifyService.mockResolvedValue({ data: mockUser })
    getAllCarsService.mockResolvedValue({ data: [{ _id: 'car1', modelo: 'Ibiza' }] })
    updateCochesEnCallesService.mockResolvedValue({})

    montar('/', { sesionReal: true })
    fireEvent.click(await screen.findByRole('button', { name: /^Cambiar tamaño de la lista/ }))
    const lista = screen.getByRole('list', { name: 'Calles por disponibilidad' })
    fireEvent.click(within(lista).getByRole('button', { name: /^Calle Feria/ }))
    expect(verifyService).not.toHaveBeenCalled()
    expect(getAllCarsService).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: opcion }))
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
    if (opcion === 'Crear cuenta') {
      fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@example.test' } })
    }
    fireEvent.click(screen.getByRole('button', { name: opcion === 'Crear cuenta' ? opcion : 'Entrar' }))

    const selector = await screen.findByRole('combobox', { name: 'Elige un coche' })
    expect(rutaActual()).toBe('/?calle=feria#ficha')
    expect(screen.getByRole('heading', { name: 'Calle Feria' })).toBeVisible()
    expect(selector).toHaveValue('')
    expect(updateCochesEnCallesService).not.toHaveBeenCalled()
    fireEvent.change(selector, { target: { value: 'car1' } })
    expect(updateCochesEnCallesService).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar aparcamiento' }))
    expect(await screen.findByText('Aparcamiento registrado.')).toBeVisible()
    expect(updateCochesEnCallesService.mock.calls).toEqual([['feria', 'car1']])
    expect(screen.getByText('¿Viste más sitios libres en Calle Feria?')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    expect(screen.getByRole('link', { name: 'Gestionar calles' })).toHaveAttribute('href', '/calles')
  })

  it.each([['Sí, había', 'habia_sitio', 'Ya tengo cuenta'], ['No había', 'no_habia_sitio', 'Crear cuenta']])(
    'S2/S9: %s regresa como respuesta elegida al pasar por %s (%s)', async (respuesta, tipo, opcion) => {
      getCallesPublicasService.mockResolvedValue({ data: [{
        _id: 'feria', name: 'Calle Feria', positionMarker: [],
        disponibilidad: { nivel: '1', tipo: 'hueco_avisado', minutos: 1 }, historico: null
      }] })
      signupService.mockResolvedValue({ data: {} })
      loginService.mockResolvedValue({ data: { authToken: 'token-de-prueba' } })
      verifyService.mockResolvedValue({ data: mockUser })
      registrarEventoVecinalService.mockResolvedValue({})

      montar('/?calle=feria#ficha', { sesionReal: true })
      fireEvent.click(await screen.findByRole('button', { name: respuesta }))
      expect(verifyService).not.toHaveBeenCalled()
      expect(getAllCarsService).not.toHaveBeenCalled()
      expect(getAllCallesService).not.toHaveBeenCalled()
      expect(registrarEventoVecinalService).not.toHaveBeenCalled()
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: opcion }))
      fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
      fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
      if (opcion === 'Crear cuenta') {
        fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@example.test' } })
      }
      fireEvent.click(screen.getByRole('button', { name: opcion === 'Crear cuenta' ? opcion : 'Entrar' }))
      const confirmar = await screen.findByRole('button', { name: 'Confirmar respuesta' })
      expect(rutaActual()).toBe('/?calle=feria#ficha')
      expect(screen.getByText(`Respuesta elegida: ${respuesta}`)).toBeVisible()
      expect(registrarEventoVecinalService).not.toHaveBeenCalled()
      expect(updateCochesEnCallesService).not.toHaveBeenCalled()
      fireEvent.click(confirmar)
      expect(await screen.findByText('Respuesta registrada.')).toBeVisible()
      expect(registrarEventoVecinalService.mock.calls).toEqual([['feria', { tipo }]])
      expect(updateCochesEnCallesService).not.toHaveBeenCalled()
    }
  )

  it('S10: el tema conserva las teselas de OpenStreetMap y solo filtra su capa', async () => {
    getCallesPublicasService.mockResolvedValue({ data: [{
      _id: 'feria', name: 'Calle Feria', positionMarker: [37.4, -5.99],
      disponibilidad: { nivel: '1', tipo: 'hueco_avisado', minutos: 0 }, historico: null
    }] })
    const css = ['tokens.css', 'mapa-publico.css'].map((archivo) =>
      readFileSync(resolve(process.cwd(), 'src/styles', archivo), 'utf8')).join('\n')
    const { container: estilos } = render(<style>{css}</style>)
    const reglas = Array.from(estilos.querySelector('style').sheet.cssRules)
    const declaracion = (selector, propiedad) => reglas.find((regla) => regla.selectorText === selector)
      ?.style.getPropertyValue(propiedad)
    const color = (valor) => {
      const token = valor?.match(/^var\((--[\w-]+)\)$/)
      return token ? color(getComputedStyle(document.documentElement).getPropertyValue(token[1]).trim()) : valor
    }
    const luminancia = (valor) => {
      const hex = color(valor)
      expect(hex).toMatch(/^#[a-f\d]{6}$/i)
      return [0.2126, 0.7152, 0.0722].reduce((total, peso, i) => {
        const v = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
        return total + peso * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      }, 0)
    }
    const fondo = () => luminancia(declaracion('.mapa-pin i', 'background'))
    const contraste = (texto) => (Math.max(fondo(), texto) + 0.05) / (Math.min(fondo(), texto) + 0.05)
    const filtro = (elemento) => getComputedStyle(elemento).filter || 'none'

    montar('/')
    const mapa = screen.getByRole('region', { name: 'Mapa de calles' })
    const marcador = await within(mapa).findByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })
    const teselas = () => [...mapa.querySelectorAll('.leaflet-tile')]
    const [primera] = teselas()
    const urls = teselas().map(({ src }) => src)
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) expect(url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/)
    expect(primera).not.toHaveAttribute('referrerpolicy')
    const capa = primera.closest('.leaflet-layer')
    const atribucion = within(mapa).getByRole('link', { name: 'OpenStreetMap' })
    expect(atribucion).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
    const zoom = within(mapa).getByRole('button', { name: 'Acercar' })
    const comprobarCapas = () => {
      for (const elemento of [marcador, zoom, atribucion]) {
        for (let nodo = elemento; nodo && nodo !== mapa.parentElement; nodo = nodo.parentElement) {
          expect(filtro(nodo)).toBe('none')
        }
      }
      expect(atribucion).toBeVisible()
      expect(contraste(luminancia(declaracion('.mapa-pin', 'color')))).toBeGreaterThanOrEqual(4.5)
      expect(contraste(luminancia(declaracion('.mapa-estado-libre', 'color')))).toBeGreaterThanOrEqual(3)
    }
    expect(filtro(capa)).toMatch(/saturate\(/)
    expect(filtro(capa)).not.toMatch(/invert\(/)
    comprobarCapas()

    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Oscuro' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(filtro(capa)).toMatch(/invert\(/)
    expect(teselas().map(({ src }) => src)).toEqual(urls)
    expect(teselas()[0]).toBe(primera)
    comprobarCapas()
  })
})

describe('Las pantallas siguen el tema elegido (S10)', () => {
  beforeEach(() => {
    localStorage.clear()
    mockSistemaOscuro(false)
  })

  const elegirOscuro = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const tema = within(screen.getByRole('group', { name: 'Menú' })).getByRole('radio', { name: 'Oscuro' })
    fireEvent.click(tema)
    expect(tema).toBeChecked()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  }

  const comprobarTemaHeredado = (elemento) => {
    expect(elemento.closest('[data-theme]')).toBe(document.documentElement)
    expect(elemento.closest('.pantalla-antigua')).toBeNull()
  }

  it('Mis coches conserva la sesión y hereda el tema oscuro elegido', async () => {
    montar('/cars', { conSesion: true })
    const contenido = within(screen.getByRole('main'))
    expect(await contenido.findByText('No tienes coches registrados')).toBeVisible()
    elegirOscuro()
    comprobarTemaHeredado(contenido.getByRole('heading', { level: 1, name: 'Mis coches' }))
    expect(rutaActual()).toBe('/cars')
  })

  it.each([
    ['/error', 'Algo ha salido mal'],
    ['/no-existe', 'Página no encontrada']
  ])('%s muestra «%s», hereda el tema y enlaza al mapa', (ruta, nombre) => {
    montar(ruta)
    elegirOscuro()
    const contenido = within(screen.getByRole('main'))
    const titulo = contenido.getByRole('heading', { level: 1, name: nombre })
    expect(titulo).toBeVisible()
    comprobarTemaHeredado(titulo)
    expect(contenido.getByRole('link', { name: 'Volver al mapa' })).toHaveAttribute('href', '/')
    expect(rutaActual()).toBe(ruta)
  })

  it.each(['/', '/login', '/signup'])('%s y la barra de la app heredan el tema elegido', (ruta) => {
    montar(ruta)
    elegirOscuro()
    comprobarTemaHeredado(screen.getByRole('main'))
    comprobarTemaHeredado(screen.getByRole('banner'))
  })

  it('los estilos no conservan la excepción de tema claro', () => {
    for (const archivo of ['styles/tokens.css', 'styles/calles.css', 'App.css']) {
      const css = readFileSync(resolve(process.cwd(), 'src', archivo), 'utf8')
      expect(css.includes('.pantalla-antigua'), archivo).toBe(false)
    }
  })
})
