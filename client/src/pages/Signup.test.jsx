import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Routes, Route, useLocation } from 'react-router-dom'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { render, authAnonimo } from '../test/utils'
import Signup from './Signup'

vi.mock('../services/auth.service', () => ({
  loginService: vi.fn(),
  signupService: vi.fn(),
  verifyService: vi.fn()
}))

import { loginService, signupService } from '../services/auth.service'

function Sonda() {
  const location = useLocation()
  return (
    <div>
      <output data-testid="ruta">{location.pathname}</output>
      <output data-testid="estado">{JSON.stringify(location.state)}</output>
    </div>
  )
}

const montar = (estado) =>
  render(
    <Routes>
      <Route path="/signup" element={<Signup />} />
      <Route path="*" element={<Sonda />} />
    </Routes>,
    { authContext: authAnonimo(), initialEntries: [{ pathname: '/signup', state: estado }] }
  )

const rellenarYEnviar = () => {
  fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'ana' } })
  fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@example.com' } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
}

describe('Signup en /signup (S2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('tiene título Crear cuenta, campos en español y enlace a entrar', () => {
    montar()
    expect(screen.getByRole('heading', { level: 1, name: 'Crear cuenta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Usuario')).toBeInTheDocument()
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'new-password')
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
  })

  it('al crear la cuenta entra con ella y vuelve a donde estaba con la acción pendiente', async () => {
    signupService.mockResolvedValue({ status: 201, data: {} })
    loginService.mockResolvedValue({ data: { authToken: 'tok-2' } })
    const { authContext } = montar({ volverA: '/calles/abc/details', accionPendiente: 'aparcar' })
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/calles/abc/details'))
    expect(signupService).toHaveBeenCalledWith({ username: 'ana', email: 'ana@example.com', password: 'Secreta123' })
    expect(loginService).toHaveBeenCalledWith({ username: 'ana', password: 'Secreta123' })
    expect(localStorage.getItem('authToken')).toBe('tok-2')
    expect(authContext.authenticaUser).toHaveBeenCalledTimes(1)
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({ accionPendiente: 'aparcar' })
  })

  it('sin ruta de vuelta va al mapa', async () => {
    signupService.mockResolvedValue({ status: 201, data: {} })
    loginService.mockResolvedValue({ data: { authToken: 'tok-2' } })
    montar()
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/$/))
  })

  it('si la cuenta se crea pero no puede entrar, lleva a /login conservando la vuelta', async () => {
    signupService.mockResolvedValue({ status: 201, data: {} })
    loginService.mockRejectedValue({ response: { status: 500 } })
    const { authContext } = montar({ volverA: '/cars' })
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/login'))
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({ volverA: '/cars' })
    expect(authContext.authenticaUser).not.toHaveBeenCalled()
  })

  it.each([[400, 'La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número'], [409, 'El nombre de usuario o el email ya están en uso.'], [429, 'Demasiados registros desde esta conexión. Inténtalo de nuevo más tarde.']])(
    'un %s muestra el mensaje del servidor como alerta y no entra',
    async (status, errorMessage) => {
      signupService.mockRejectedValue({ response: { status, data: { errorMessage } } })
      montar({ volverA: '/cars' })
      rellenarYEnviar()
      expect(await screen.findByRole('alert')).toHaveTextContent(errorMessage)
      expect(loginService).not.toHaveBeenCalled()
      expect(screen.queryByTestId('ruta')).not.toBeInTheDocument()
    }
  )

  it('otro error lleva a /error', async () => {
    signupService.mockRejectedValue({ response: { status: 500, data: {} } })
    montar()
    rellenarYEnviar()
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/error'))
  })
})
