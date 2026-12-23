import { useContext } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { verifyService } from '../services/auth.service'
import { AuthContext, AuthWrapper } from './auth.context'

vi.mock('../services/auth.service', () => ({ verifyService: vi.fn() }))

function Sesion() {
  const { isLoggedIn, isAdminIn, user, authenticaUser } = useContext(AuthContext)
  return <>
    <p>{isLoggedIn ? `${user.username} · ${isAdminIn ? 'Admin' : 'Vecino'}` : 'Sin sesión'}</p>
    <p>{user ? 'Usuario cargado' : 'Sin usuario'} · {isAdminIn ? 'Con permisos' : 'Sin permisos'}</p>
    <button onClick={() => {
      localStorage.removeItem('authToken')
      authenticaUser()
    }}>Salir</button>
    <button onClick={authenticaUser}>Comprobar sesión</button>
  </>
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

function montar() {
  return render(<AuthWrapper><Sesion /></AuthWrapper>)
}

it('sin token muestra el contenido de invitado sin verificar', async () => {
  verifyService.mockRejectedValue(new Error('Sin token'))
  montar()
  expect(await screen.findByText('Sin sesión')).toBeVisible()
  expect(screen.getByText('Sin usuario · Sin permisos')).toBeVisible()
  expect(verifyService).not.toHaveBeenCalled()
})

it('mientras comprueba la sesión lo dice con un texto de estado y no enseña el contenido', async () => {
  localStorage.setItem('authToken', 'token-de-prueba')
  const verificacion = Promise.withResolvers()
  verifyService.mockReturnValue(verificacion.promise)
  montar()
  expect(screen.getByRole('status')).toHaveTextContent('Comprobando tu sesión…')
  expect(screen.queryByText('Sin sesión')).not.toBeInTheDocument()
  verificacion.resolve({ data: { username: 'vecino-prueba', role: 'user' } })
  expect(await screen.findByText('vecino-prueba · Vecino')).toBeVisible()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('restaura una sesión válida y al salir limpia usuario y permisos sin verificar otra vez', async () => {
  localStorage.setItem('authToken', 'token-de-prueba')
  verifyService.mockResolvedValueOnce({ data: { username: 'admin-prueba', role: 'admin' } })
    .mockRejectedValue(new Error('Sin token'))
  montar()
  expect(await screen.findByText('admin-prueba · Admin')).toBeVisible()
  expect(verifyService).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Salir' }))
  expect(await screen.findByText('Sin sesión')).toBeVisible()
  expect(screen.getByText('Sin usuario · Sin permisos')).toBeVisible()
  expect(verifyService).toHaveBeenCalledTimes(1)
})

it('una verificación fallida deja la sesión de invitado', async () => {
  localStorage.setItem('authToken', 'token-de-prueba')
  verifyService.mockResolvedValueOnce({ data: { username: 'admin-prueba', role: 'admin' } })
    .mockRejectedValueOnce(new Error('Token caducado'))
  montar()
  expect(await screen.findByText('admin-prueba · Admin')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Comprobar sesión' }))
  expect(await screen.findByText('Sin sesión')).toBeVisible()
  expect(screen.getByText('Sin usuario · Sin permisos')).toBeVisible()
  expect(verifyService).toHaveBeenCalledTimes(2)
})
