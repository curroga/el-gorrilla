import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, screen, waitFor, fireEvent } from '@testing-library/react'
import { render, crearAuthContext } from '../../test/utils'
import CallesEdit from './CallesEdit'

const navigate = vi.fn()

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useParams: () => ({ calleId: 'calle123' }),
    useNavigate: () => navigate
  }
})

vi.mock('../../services/calles.service', () => ({
  getCallesDetailsService: vi.fn(),
  updateCallesService: vi.fn()
}))

vi.mock('../../components/maps/MapWithDrag', () => ({
  default: () => <div data-testid="map-with-drag" />
}))

import { getCallesDetailsService, updateCallesService } from '../../services/calles.service'

const calle = {
  _id: 'calle123',
  name: 'Gran Vía',
  numAparcamientos: 10,
  ocupadosExternos: 3,
  numOcupados: 5,
  numLibres: 5,
  positionMarker: [40.42, -3.7]
}

const field = (name) => document.querySelector(`input[name="${name}"]`)

describe('CallesEdit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCallesDetailsService.mockResolvedValue({ data: calle })
    updateCallesService.mockResolvedValue({})
  })

  it('shows the admin adjustment and no manual occupied/free counters', async () => {
    render(<CallesEdit />)

    await waitFor(() => expect(field('ocupadosExternos')).toBeInTheDocument())
    expect(field('ocupadosExternos')).toHaveValue(3)
    expect(screen.getByText('Ocupados por coches fuera de la app:')).toBeInTheDocument()
    expect(field('numOcupados')).toBeNull()
    expect(field('numLibres')).toBeNull()
  })

  it('sends the adjustment and never the computed counters', async () => {
    render(<CallesEdit />)
    await waitFor(() => expect(field('ocupadosExternos')).toBeInTheDocument())

    fireEvent.change(field('ocupadosExternos'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Editar Calle' }))

    await waitFor(() => expect(updateCallesService).toHaveBeenCalledTimes(1))
    expect(updateCallesService).toHaveBeenCalledWith('calle123', {
      name: 'Gran Vía',
      numAparcamientos: 10,
      ocupadosExternos: '4',
      positionMarker: [40.42, -3.7]
    })
    expect(navigate).toHaveBeenCalledWith('/calles/calle123/details')
  })

  it('each label is tied to its own input', async () => {
    render(<CallesEdit />)
    await waitFor(() => expect(field('ocupadosExternos')).toBeInTheDocument())

    expect(screen.getByLabelText('Nombre:')).toBe(field('name'))
    expect(screen.getByLabelText('Nº Aparcamientos:')).toBe(field('numAparcamientos'))
    expect(screen.getByLabelText('Ocupados por coches fuera de la app:')).toBe(field('ocupadosExternos'))
  })

  describe('S10 #6 solo admin y errores del servidor', () => {
    const rechazo = (status, data) => Object.assign(new Error('fallo'), { response: { status, data } })

    async function guardarCon(error) {
      updateCallesService.mockRejectedValueOnce(error)
      render(<CallesEdit />)
      await waitFor(() => expect(field('name')).toBeInTheDocument())
      fireEvent.change(field('name'), { target: { value: 'Calle Escrita' } })
      fireEvent.click(screen.getByRole('button', { name: 'Editar Calle' }))
      await waitFor(() => expect(updateCallesService).toHaveBeenCalledTimes(1))
    }

    it('redirects a non-admin to the details page without loading the calle or showing the form', async () => {
      render(<CallesEdit />, {
        authContext: crearAuthContext({ isAdminIn: false }),
        route: '/calles/calle123/edit'
      })

      await waitFor(() => expect(window.location.pathname).toBe('/calles/calle123/details'))
      expect(getCallesDetailsService).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Editar Calle' })).toBeNull()
      expect(field('name')).toBeNull()
    })

    it('an admin stays on the edit page and loads the calle', async () => {
      render(<CallesEdit />, { route: '/calles/calle123/edit' })

      await waitFor(() => expect(field('name')).toHaveValue('Gran Vía'))
      expect(getCallesDetailsService).toHaveBeenCalledWith('calle123')
      expect(window.location.pathname).toBe('/calles/calle123/edit')
    })

    it('shows the errorMessage of a 400 inline and keeps the typed values', async () => {
      await guardarCon(rechazo(400, { errorMessage: 'Los ocupados externos no pueden superar las plazas' }))

      const aviso = await screen.findByRole('alert')
      expect(aviso).toHaveTextContent('Los ocupados externos no pueden superar las plazas')
      expect(aviso).toHaveClass('calles-aviso')
      expect(navigate).not.toHaveBeenCalled()
      expect(field('name')).toHaveValue('Calle Escrita')
    })

    it('shows a generic Spanish fallback for a 400 without errorMessage', async () => {
      await guardarCon(rechazo(400, {}))

      expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar la calle. Revisa los datos.')
      expect(navigate).not.toHaveBeenCalled()
    })

    it('redirects to the details page on a 403', async () => {
      await guardarCon(rechazo(403, { errorMessage: 'Solo admin' }))

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/calles/calle123/details'))
      expect(navigate).not.toHaveBeenCalledWith('/error')
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('keeps navigating to /error on other errors', async () => {
      await guardarCon(rechazo(500, { errorMessage: 'Error interno' }))

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/error'))
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('sends one update while saving, then allows a retry after rejection', async () => {
      const intento = Promise.withResolvers()
      const reintento = Promise.withResolvers()
      updateCallesService.mockReturnValueOnce(intento.promise).mockReturnValueOnce(reintento.promise)
      render(<CallesEdit />)
      const boton = await screen.findByRole('button', { name: 'Editar Calle' })
      fireEvent.change(field('name'), { target: { value: 'Calle Escrita' } })

      act(() => {
        fireEvent.click(boton)
        fireEvent.submit(boton.form)
      })

      expect(updateCallesService).toHaveBeenCalledTimes(1)
      expect(boton).toBeDisabled()
      expect(navigate).not.toHaveBeenCalled()

      await act(async () => intento.reject(rechazo(400, { errorMessage: 'Nombre no válido' })))
      expect(screen.getByRole('alert')).toHaveTextContent('Nombre no válido')
      expect(field('name')).toHaveValue('Calle Escrita')
      expect(boton).toBeEnabled()
      expect(navigate).not.toHaveBeenCalled()

      fireEvent.click(boton)
      expect(updateCallesService).toHaveBeenCalledTimes(2)
      expect(boton).toBeDisabled()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(navigate).not.toHaveBeenCalled()
      await act(async () => reintento.resolve({}))
      expect(navigate).toHaveBeenCalledExactlyOnceWith('/calles/calle123/details')
    })
  })
})
