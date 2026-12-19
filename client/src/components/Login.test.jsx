import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Routes, Route, useLocation } from 'react-router-dom'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { render, authAnonimo } from '../test/utils'
import Login from './Login'

vi.mock('../services/auth.service', () => ({
  loginService: vi.fn(),
  signupService: vi.fn(),
  verifyService: vi.fn()
}))

import { loginService } from '../services/auth.service'

function Sonda() {
  const location = useLocation()
  return (
    <div>
      <output data-testid="ruta">{location.pathname + location.search + location.hash}</output>
      <output data-testid="estado">{JSON.stringify(location.state)}</output>
    </div>
  )
}

const montar = (estado) =>
  render(
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<Sonda />} />
    </Routes>,
    { authContext: authAnonimo(), initialEntries: [{ pathname: '/login', state: estado }] }
  )

const rellenarYEnviar = () => {
  fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('Login en /login (S2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('tiene título, campos Usuario y Contraseña y enlace a crear cuenta', () => {
    montar({ volverA: '/cars' })
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByLabelText('Usuario')).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    const enlace = screen.getByRole('link', { name: 'Crear cuenta' })
    expect(enlace).toHaveAttribute('href', '/signup')
    // un enlace no contiene botones (HTML válido)
    expect(enlace.querySelector('button')).toBeNull()
  })

  it('el enlace a crear cuenta conserva la ruta de vuelta', () => {
    montar({ volverA: '/cars', accionPendiente: 'aparcar' })
    fireEvent.click(screen.getByRole('link', { name: 'Crear cuenta' }))
    expect(screen.getByTestId('ruta')).toHaveTextContent('/signup')
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({ volverA: '/cars', accionPendiente: 'aparcar' })
  })

  it('al entrar guarda el token, valida la sesión y vuelve a donde estaba', async () => {
    loginService.mockResolvedValue({ data: { authToken: 'tok-1' } })
    const { authContext } = montar({ volverA: '/calles/abc/details?x=1' })
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/calles/abc/details?x=1'))
    expect(loginService).toHaveBeenCalledWith({ username: 'ana', password: 'Secreta123' })
    expect(localStorage.getItem('authToken')).toBe('tok-1')
    expect(authContext.authenticaUser).toHaveBeenCalledTimes(1)
  })

  it('sin ruta de vuelta va al mapa', async () => {
    loginService.mockResolvedValue({ data: { authToken: 'tok-1' } })
    montar(undefined)
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/$/))
  })

  it('pasa la acción pendiente a la ruta de vuelta', async () => {
    loginService.mockResolvedValue({ data: { authToken: 'tok-1' } })
    montar({ volverA: '/calles/abc/details', accionPendiente: 'aparcar' })
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/calles/abc/details'))
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({ accionPendiente: 'aparcar' })
  })

  it.each([
    '//malo.example.com', 'https://malo.example.com', '/\\malo.example.com', 42,
    '/login', '/signup', '/LOGIN', '/signup/', '/SiGnUp///?paso=2#cuenta', '/%6cogin', '/cars/../LOGIN'
  ])(
    'ignora una ruta de vuelta no válida (%s) y va al mapa',
    async (volverA) => {
      loginService.mockResolvedValue({ data: { authToken: 'tok-1' } })
      montar({ volverA })
      rellenarYEnviar()
      await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/$/))
      expect(JSON.parse(screen.getByTestId('estado').textContent)).toBeNull()
    }
  )

  it('si el servidor rechaza las credenciales muestra el error como alerta y no navega', async () => {
    loginService.mockRejectedValue({ response: { status: 401, data: { errorMessage: 'Credenciales no válidas' } } })
    const { authContext } = montar({ volverA: '/cars' })
    rellenarYEnviar()
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales no válidas')
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument()
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(authContext.authenticaUser).not.toHaveBeenCalled()
  })

  it('muestra el bloqueo temporal como alerta sin iniciar sesión ni navegar (S3)', async () => {
    const errorMessage = 'Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde.'
    loginService.mockRejectedValue({ response: { status: 429, data: { errorMessage } } })
    const { authContext } = montar({ volverA: '/cars' })
    rellenarYEnviar()
    expect((await screen.findByRole('alert')).textContent).toBe(errorMessage)
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(authContext.authenticaUser).not.toHaveBeenCalled()
  })

  it('un error del servidor lleva a /error', async () => {
    loginService.mockRejectedValue({ response: { status: 500, data: {} } })
    montar({ volverA: '/cars' })
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/error'))
  })
})
