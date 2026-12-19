import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState } from 'react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { AuthContext } from './context/auth.context'
import { ThemeWrapper } from './context/theme.context'
import { mockUser } from './test/mocks/handlers'
import { mockSistemaOscuro } from './test/matchMedia'
import App from './App'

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

import { loginService, signupService } from './services/auth.service'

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

const montar = (ruta, { conSesion = false } = {}) =>
  render(
    <ThemeWrapper>
      <MemoryRouter initialEntries={[ruta]}>
        <AuthFalso inicial={conSesion}>
          <App />
          <Ruta />
        </AuthFalso>
      </MemoryRouter>
    </ThemeWrapper>
  )

const rutaActual = () => screen.getByTestId('ruta-actual').textContent

describe('Rutas (S2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mockSistemaOscuro(false)
  })

  it('/ es el mapa público, sin sesión', () => {
    montar('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Calles de la Macarena' })).toBeInTheDocument()
    expect(rutaActual()).toBe('/')
    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument()
  })

  it('/ con sesión también es el mapa', () => {
    montar('/', { conSesion: true })
    expect(screen.getByRole('heading', { level: 1, name: 'Calles de la Macarena' })).toBeInTheDocument()
  })

  it('/login muestra el formulario de entrar', () => {
    montar('/login')
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
  })

  it.each(['/cars', '/profile', '/calles', '/calles/abc/details', '/calles/abc/edit'])(
    'la ruta privada %s sin sesión lleva a /login',
    (ruta) => {
      montar(ruta)
      expect(rutaActual()).toBe('/login')
      expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    }
  )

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

  it('una ruta desconocida muestra NotFound', () => {
    montar('/no-existe')
    expect(screen.getByText('NotFound')).toBeInTheDocument()
  })
})

describe('Pantallas antiguas en claro (transición)', () => {
  beforeEach(() => {
    localStorage.clear()
    mockSistemaOscuro(false)
  })

  it('las privadas antiguas van dentro de .pantalla-antigua', async () => {
    const { container } = montar('/cars', { conSesion: true })
    const envoltorio = container.querySelector('.pantalla-antigua')
    expect(envoltorio).not.toBeNull()
    await waitFor(() => expect(within(envoltorio).getByText(/Mis Vehículos/)).toBeInTheDocument())
  })

  it.each(['/error', '/no-existe'])('la página de error %s va dentro de .pantalla-antigua', (ruta) => {
    const { container } = montar(ruta)
    expect(container.querySelector('.pantalla-antigua')).not.toBeNull()
  })

  it.each(['/', '/login', '/signup'])('%s y la barra de la app siguen el tema (sin .pantalla-antigua)', (ruta) => {
    const { container } = montar(ruta)
    expect(container.querySelector('.pantalla-antigua')).toBeNull()
    expect(container.querySelector('.App')).not.toHaveClass('pantalla-antigua')
  })

  it('tokens.css da a .pantalla-antigua los valores del tema claro y App.css ya no fuerza .App', () => {
    const tokens = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
    const selectorClaro = tokens.slice(tokens.indexOf(':root,'), tokens.indexOf('{', tokens.indexOf(':root,')))
    expect(selectorClaro).toContain("[data-theme='light']")
    expect(selectorClaro).toContain('.pantalla-antigua')
    const appCss = readFileSync(resolve(process.cwd(), 'src/App.css'), 'utf8')
    const reglaApp = appCss.match(/\.App\s*\{[^}]*\}/)
    expect(reglaApp?.[0] ?? '').not.toMatch(/color-scheme|paleta/)
  })
})
