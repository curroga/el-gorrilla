import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, renderListaPrivada, screen } from '../../test/utils'
import { verifyService } from '../../services/auth.service'
import ListaFavoritos from './ListaFavoritos'

vi.mock('../../services/auth.service', () => ({ verifyService: vi.fn() }))
vi.mock('../../services/calles.service', () => ({
  getCallesFavoritas: vi.fn()
}))

import { getCallesFavoritas } from '../../services/calles.service'

describe('ListaFavoritos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCallesFavoritas.mockResolvedValue({
      data: [
        { _id: 'c1', name: 'Feria' },
        { _id: 'c2', name: 'Relator' }
      ]
    })
  })

  afterEach(() => localStorage.removeItem('authToken'))

  it('S1: muestra un fallo de favoritos y permite reintentar sin salir del perfil', async () => {
    localStorage.setItem('authToken', 'sesion-de-prueba')
    getCallesFavoritas.mockRejectedValueOnce({ response: { status: 503 } })
    render(<ListaFavoritos />, { route: '/profile' })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido cargar tus calles favoritas.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(getCallesFavoritas).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('authToken')).toBe('sesion-de-prueba')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('link', { name: 'Feria' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/profile')
    expect(getCallesFavoritas).toHaveBeenCalledTimes(2)
  })

  it('S1: el 401 de favoritos cierra sesión y abre Entrar', async () => {
    localStorage.setItem('authToken', 'sesion-caducada')
    verifyService.mockResolvedValue({ data: { _id: 'usuario' } })
    getCallesFavoritas.mockRejectedValueOnce({ response: { status: 401 } })
    renderListaPrivada(<ListaFavoritos />, '/profile')

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeVisible()
    expect(window.location.pathname).toBe('/login')
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    expect(getCallesFavoritas).toHaveBeenCalledTimes(1)
  })

  it('lists each favourite calle as a link to its details', async () => {
    render(<ListaFavoritos />)

    const lista = await screen.findByRole('list')
    expect(screen.getByRole('heading', { name: 'Lista de Calles favoritas' })).toBeInTheDocument()
    expect(lista.querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Feria' })).toHaveAttribute('href', '/calles/c1/details')
    expect(screen.getByRole('link', { name: 'Relator' })).toHaveAttribute('href', '/calles/c2/details')
  })
})
