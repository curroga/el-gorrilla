import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import { render } from '../../test/utils'
import ListaFavoritos from './ListaFavoritos'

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

  it('lists each favourite calle as a link to its details', async () => {
    render(<ListaFavoritos />)

    const lista = await screen.findByRole('list')
    expect(screen.getByRole('heading', { name: 'Lista de Calles favoritas' })).toBeInTheDocument()
    expect(lista.querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Feria' })).toHaveAttribute('href', '/calles/c1/details')
    expect(screen.getByRole('link', { name: 'Relator' })).toHaveAttribute('href', '/calles/c2/details')
  })
})
