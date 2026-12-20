import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, fireEvent, within } from '@testing-library/react'
import { render } from '../../test/utils'
import { simularDialogoNativo } from './simularDialogoNativo.test-utils'
import CallesDetails from './CallesDetails'
import { mockCalle, mockCalleWithCars, mockCars, mockUser } from '../../test/mocks/handlers'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))

// Mock react-router-dom hooks
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useParams: () => ({ calleId: 'calle123' }),
    useNavigate: () => navigate
  }
})

// Mock the services
vi.mock('../../services/calles.service', () => ({
  getCallesDetailsService: vi.fn(),
  deleteCallesService: vi.fn(),
  deleteCochesEnCallesService: vi.fn(),
  updateCochesEnCallesService: vi.fn(),
  getCallesFavoritas: vi.fn(),
  updateCallesFavoritasService: vi.fn(),
  deleteCallesFavoritasService: vi.fn()
}))

// Exercise the real parking and withdrawal controls.
vi.mock('../../services/cars.service', () => ({
  getAllCarsService: vi.fn()
}))

// Exercise the real map popup without Leaflet.
vi.mock('../../components/maps/MapaCalle', () => ({
  default: ({ children }) => <div data-testid="map-view-details">{children}</div>,
  iconoCalle: {}
}))
vi.mock('react-leaflet', () => ({
  Marker: ({ children }) => children,
  Popup: ({ children }) => children
}))

import { getAllCarsService } from '../../services/cars.service'
import {
  getCallesDetailsService,
  deleteCallesService,
  deleteCochesEnCallesService,
  updateCochesEnCallesService,
  getCallesFavoritas,
  updateCallesFavoritasService,
  deleteCallesFavoritasService
} from '../../services/calles.service'

const cocheAjeno = { _id: 'car2', modelo: 'Ford Focus', color: 'Rojo', matriculaParcial: '•••EF' }
const avisoCalleOcupada = 'Retira los coches aparcados antes de borrar la calle.'

describe('CallesDetails', () => {
  simularDialogoNativo()
  beforeEach(() => {
    vi.clearAllMocks()
    getCallesDetailsService.mockReset()
    getAllCarsService.mockResolvedValue({ data: [mockCars[0]] })
    getCallesFavoritas.mockResolvedValue({ data: [] })
  })

  describe('favourite button', () => {
    const addLabel = /Añadir a favoritos/
    const removeLabel = /Quitar de favoritos/

    it('shows "Añadir a favoritos" when the street is not a favourite', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      getCallesFavoritas.mockResolvedValue({ data: [{ _id: 'otraCalle', name: 'Otra' }] })

      render(<CallesDetails />)

      const button = await screen.findByRole('button', { name: addLabel })
      expect(button).toHaveTextContent('Añadir a favoritos')
      expect(button).toBeEnabled()
      expect(getCallesFavoritas).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument()
    })

    it('shows "Quitar de favoritos" when the street is already a favourite', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      getCallesFavoritas.mockResolvedValue({ data: [{ _id: 'calle123', name: 'Calle Test' }] })

      render(<CallesDetails />)

      const button = await screen.findByRole('button', { name: removeLabel })
      expect(button).toHaveTextContent('Quitar de favoritos')
      expect(screen.queryByRole('button', { name: addLabel })).not.toBeInTheDocument()
    })

    it('does not show the button when the user is not logged in', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })

      render(<CallesDetails />, {
        authContext: { isLoggedIn: false, user: null, isAdminIn: false }
      })

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Calle Test')
      })
      expect(screen.queryByRole('button', { name: addLabel })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument()
      expect(getCallesFavoritas).not.toHaveBeenCalled()
    })

    it('adds the street to favourites on click and disables the button while in flight', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      let resolveAdd
      updateCallesFavoritasService.mockImplementation(
        () => new Promise((resolve) => { resolveAdd = resolve })
      )

      render(<CallesDetails />)

      const button = await screen.findByRole('button', { name: addLabel })
      fireEvent.click(button)

      expect(updateCallesFavoritasService).toHaveBeenCalledTimes(1)
      expect(updateCallesFavoritasService).toHaveBeenCalledWith('calle123')
      expect(deleteCallesFavoritasService).not.toHaveBeenCalled()
      await waitFor(() => expect(button).toBeDisabled())
      // state only changes after success
      expect(button).toHaveTextContent('Añadir a favoritos')

      resolveAdd({ data: {} })

      const removeButton = await screen.findByRole('button', { name: removeLabel })
      expect(removeButton).toHaveTextContent('Quitar de favoritos')
      expect(removeButton).toBeEnabled()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('removes the street from favourites on click', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      getCallesFavoritas.mockResolvedValue({ data: [{ _id: 'calle123' }] })
      deleteCallesFavoritasService.mockResolvedValue({ data: {} })

      render(<CallesDetails />)

      fireEvent.click(await screen.findByRole('button', { name: removeLabel }))

      const addButton = await screen.findByRole('button', { name: addLabel })
      expect(deleteCallesFavoritasService).toHaveBeenCalledTimes(1)
      expect(deleteCallesFavoritasService).toHaveBeenCalledWith('calle123')
      expect(updateCallesFavoritasService).not.toHaveBeenCalled()
      expect(addButton).toHaveTextContent('Añadir a favoritos')
      expect(addButton).toBeEnabled()
    })

    it('keeps the previous state and shows the server message when the request fails', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      updateCallesFavoritasService.mockRejectedValue({
        response: { data: { errorMessage: 'La calle ya está en favoritos' } }
      })

      render(<CallesDetails />)

      fireEvent.click(await screen.findByRole('button', { name: addLabel }))

      expect(await screen.findByRole('alert')).toHaveTextContent('La calle ya está en favoritos')
      const button = screen.getByRole('button', { name: addLabel })
      expect(button).toHaveTextContent('Añadir a favoritos')
      expect(button).toBeEnabled()
      expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Calle Test')
    })

    it('keeps the generic message when the street no longer exists (404 { errorMessage })', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      updateCallesFavoritasService.mockRejectedValue({
        response: { status: 404, data: { errorMessage: 'Calle no encontrada' } }
      })

      render(<CallesDetails />)

      fireEvent.click(await screen.findByRole('button', { name: addLabel }))

      expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar favoritos. Inténtalo de nuevo.')
      expect(screen.queryByText('Calle no encontrada')).not.toBeInTheDocument()
      const button = screen.getByRole('button', { name: addLabel })
      expect(button).toBeEnabled()
      expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument()
    })

    it('shows a generic message when the failure has no server message', async () => {
      getCallesDetailsService.mockResolvedValue({ data: mockCalle })
      getCallesFavoritas.mockResolvedValue({ data: [{ _id: 'calle123' }] })
      deleteCallesFavoritasService.mockRejectedValue(new Error('Network Error'))

      render(<CallesDetails />)

      fireEvent.click(await screen.findByRole('button', { name: removeLabel }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No se pudo actualizar favoritos. Inténtalo de nuevo.'
      )
      expect(screen.getByRole('button', { name: removeLabel })).toBeEnabled()
    })
  })

  it('shows loading spinner while fetching data', () => {
    getCallesDetailsService.mockImplementation(() => new Promise(() => {}))

    render(<CallesDetails />)

    expect(screen.getByRole('status')).toHaveTextContent('Cargando calle…')
  })

  it('still navigates to the error page when the initial GET fails', async () => {
    getCallesDetailsService.mockRejectedValueOnce(new Error('Network Error'))
    render(<CallesDetails />)

    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith('/error'))
    expect(getCallesDetailsService).toHaveBeenCalledExactlyOnceWith('calle123')
    expect(screen.queryByRole('button', { name: /Reintentar/ })).not.toBeInTheDocument()
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
  })

  it('still navigates to the error page when the GET after parking fails', async () => {
    getCallesDetailsService
      .mockResolvedValueOnce({ data: mockCalle })
      .mockRejectedValueOnce(new Error('Network Error'))
    updateCochesEnCallesService.mockResolvedValueOnce({ data: {} })
    render(<CallesDetails />)

    fireEvent.click(await screen.findByRole('button', { name: /Aparcar/ }))

    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith('/error'))
    expect(updateCochesEnCallesService).toHaveBeenCalledExactlyOnceWith('calle123', 'car1')
    expect(getCallesDetailsService.mock.calls).toEqual([['calle123'], ['calle123']])
    expect(screen.queryByRole('button', { name: /Reintentar/ })).not.toBeInTheDocument()
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
  })

  it('displays street details after loading', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Calle Test')
    })

    expect(screen.getByText('Detalles y gestión de aparcamiento')).toBeInTheDocument()
  })

  it.each([5, 0])('does not present the old counters as availability (%i libres)', async (numLibres) => {
    getCallesDetailsService.mockResolvedValue({
      data: { ...mockCalle, numAparcamientos: 5, numOcupados: 5 - numLibres, numLibres }
    })

    render(<CallesDetails />)

    await screen.findByRole('heading', { name: /Calle Test/ })
    expect(screen.queryAllByText(/^(Disponible|Completo|Libres|Ocupadas)$/)).toHaveLength(0)
    expect(screen.getByText('Capacidad de la calle')).toBeInTheDocument()
  })

  it('shows admin controls for admin users', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />, {
      authContext: {
        isLoggedIn: true,
        user: mockUser,
        isAdminIn: true
      }
    })

    await waitFor(() => {
      expect(screen.getByText(/Editar/)).toBeInTheDocument()
      expect(screen.getByText(/Eliminar/)).toBeInTheDocument()
    })
  })

  it('hides admin controls for non-admin users', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />, {
      authContext: {
        isLoggedIn: true,
        user: { ...mockUser, role: 'user' },
        isAdminIn: false
      }
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Calle Test')
    })

    expect(screen.queryByRole('button', { name: /Eliminar|Retirar coche/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Ajuste admin/)).not.toBeInTheDocument()
  })

  it('opens delete confirmation modal when clicking delete', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByText(/Eliminar/)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Eliminar/ }))

    expect(screen.getByRole('dialog', { name: '¿Eliminar esta calle?' })).toBeInTheDocument()
    expect(screen.getByText(/Esta acción no se puede deshacer/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(deleteCallesService).not.toHaveBeenCalled()
    deleteCallesService.mockResolvedValue({})
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    expect(deleteCallesService).toHaveBeenCalledExactlyOnceWith('calle123')
    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith('/calles'))
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
  })

  it('keeps details and parked cars on a 409 without removing anything', async () => {
    getCallesDetailsService.mockResolvedValue({ data: { ...mockCalle, coches: [cocheAjeno] } })
    getCallesFavoritas.mockResolvedValue({ data: [mockCalle] })
    deleteCallesService.mockRejectedValueOnce({
      response: { status: 409, data: { errorMessage: avisoCalleOcupada } }
    })
    render(<CallesDetails />)

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(avisoCalleOcupada)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Calle Test' })).toBeInTheDocument()
    expect(screen.getByText('Ford Focus · Rojo · •••EF')).toBeInTheDocument()
    expect(screen.getByText('10 plazas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quitar de favoritos' })).toBeEnabled()
    expect(deleteCallesService).toHaveBeenCalledExactlyOnceWith('calle123')
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
    expect(getCallesDetailsService).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('only removes the selected car after confirmation and refreshes without deleting the street', async () => {
    const [propio] = mockCalleWithCars.coches
    const otro = { _id: 'car3', modelo: 'Seat León', color: 'Azul', matriculaParcial: '•••GH' }
    getCallesDetailsService
      .mockResolvedValueOnce({ data: { ...mockCalle, coches: [propio, cocheAjeno, otro] } })
      .mockResolvedValueOnce({ data: { ...mockCalle, coches: [propio, otro] } })
    deleteCochesEnCallesService.mockResolvedValueOnce({ data: {} })
    render(<CallesDetails />)

    const action = await screen.findByRole('button', { name: 'Retirar coche: Ford Focus · Rojo · •••EF' })
    fireEvent.click(action)
    const dialog = screen.getByRole('dialog', { name: '¿Retirar este coche?' })
    expect(within(dialog).getByText(/Ford Focus · Rojo · •••EF/)).toBeInTheDocument()
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deleteCochesEnCallesService).not.toHaveBeenCalled()
    expect(getCallesDetailsService).toHaveBeenCalledTimes(1)

    fireEvent.click(action)
    fireEvent.click(screen.getByRole('button', { name: 'Sí, retirar' }))

    await waitFor(() => expect(action).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(deleteCochesEnCallesService).toHaveBeenCalledExactlyOnceWith('calle123', 'car2')
    expect(getCallesDetailsService).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Seat León · Azul · •••GH')).toBeInTheDocument()
    expect(screen.getByText('Tu coche')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /🚪 Retirar/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeEnabled()
    expect(deleteCallesService).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it.each([
    { tipo: 'admin', cocheId: 'car2', accion: /Retirar coche:/ },
    { tipo: 'propio', cocheId: 'car1', accion: /🚪 Retirar/ }
  ])('confirms the $tipo withdrawal and retries only GET until the street is fresh', async ({ tipo, cocheId, accion }) => {
    const [propio] = mockCalleWithCars.coches
    const coches = [propio, cocheAjeno]
    getCallesDetailsService
      .mockResolvedValueOnce({ data: { ...mockCalle, coches } })
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ data: { ...mockCalle, coches: coches.filter(({ _id }) => _id !== cocheId) } })
    deleteCochesEnCallesService.mockResolvedValueOnce({ data: {} })
    render(<CallesDetails />, { authContext: { isLoggedIn: true, isAdminIn: tipo === 'admin', user: mockUser } })

    fireEvent.click(await screen.findByRole('button', { name: accion }))
    if (tipo === 'admin') fireEvent.click(screen.getByRole('button', { name: 'Sí, retirar' }))

    const retry = await screen.findByRole('button', { name: 'Reintentar actualización' })
    expect(screen.getByRole('status')).toHaveTextContent('Coche retirado correctamente.')
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo actualizar la calle.')
    expect(screen.getByRole('link', { name: 'Volver a Calles' })).toHaveAttribute('href', '/calles')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Retirar|Aparcar|Eliminar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Coches aparcados' })).not.toBeInTheDocument()
    expect(getCallesDetailsService).toHaveBeenCalledTimes(2)
    expect(navigate).not.toHaveBeenCalled()

    fireEvent.click(retry)
    expect(screen.queryByRole('button', { name: 'Reintentar actualización' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Retirar|Aparcar|Eliminar/ })).not.toBeInTheDocument()
    const retryAgain = await screen.findByRole('button', { name: 'Reintentar actualización' })
    expect(screen.getByRole('status')).toHaveTextContent('Coche retirado correctamente.')
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo actualizar la calle.')
    expect(getCallesDetailsService).toHaveBeenCalledTimes(3)
    fireEvent.click(retryAgain)

    expect(await screen.findByRole('button', { name: tipo === 'admin' ? /🚪 Retirar/ : /Aparcar/ })).toBeEnabled()
    if (tipo === 'admin') expect(screen.getByRole('button', { name: 'Eliminar' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: accion })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reintentar actualización' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(getCallesDetailsService.mock.calls).toEqual(Array.from({ length: 4 }, () => ['calle123']))
    expect(getAllCarsService).toHaveBeenCalledExactlyOnceWith()
    expect(deleteCochesEnCallesService).toHaveBeenCalledExactlyOnceWith('calle123', cocheId)
    expect(updateCochesEnCallesService).not.toHaveBeenCalled()
    expect(deleteCallesService).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('shows a removal failure without refreshing, deleting or removing the displayed car', async () => {
    getCallesDetailsService.mockResolvedValue({ data: { ...mockCalle, coches: [cocheAjeno] } })
    deleteCochesEnCallesService.mockRejectedValueOnce(new Error('Network Error'))
    render(<CallesDetails />)

    const action = await screen.findByRole('button', { name: 'Retirar coche: Ford Focus · Rojo · •••EF' })
    fireEvent.click(action)
    fireEvent.click(screen.getByRole('button', { name: 'Sí, retirar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo retirar el coche. Inténtalo de nuevo.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(action).toBeEnabled()
    expect(deleteCochesEnCallesService).toHaveBeenCalledExactlyOnceWith('calle123', 'car2')
    expect(getCallesDetailsService).toHaveBeenCalledTimes(1)
    expect(deleteCallesService).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('closes modal when clicking cancel', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByText(/Eliminar/)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Eliminar/ }))
    expect(screen.getByText('¿Eliminar esta calle?')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    await waitFor(() => {
      expect(screen.queryByText('¿Eliminar esta calle?')).not.toBeInTheDocument()
    })
    expect(deleteCallesService).not.toHaveBeenCalled()
  })

  it('displays parked cars section when cars are parked', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalleWithCars })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByText('Coches aparcados')).toBeInTheDocument()
    })
  })

  it('shows only its own car, including in the popup and parking controls, for a regular user', async () => {
    const [propio] = mockCalleWithCars.coches
    getCallesDetailsService.mockResolvedValue({ data: { ...mockCalle, coches: [propio] } })
    render(<CallesDetails />, { authContext: { isLoggedIn: true, isAdminIn: false, user: mockUser } })

    expect(await screen.findByText('Tu coche')).toBeInTheDocument()
    expect(screen.getByTestId('map-view-details')).toHaveTextContent(`Tus coches:${propio.modelo}`)
    expect(await screen.findByRole('button', { name: /🚪 Retirar/ })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /Retirar coche/ })).not.toBeInTheDocument()
  })

  it('shows only the projected fields of other cars to an admin and keeps own-car controls separate', async () => {
    const [propio] = mockCalleWithCars.coches
    const coches = [propio,
      { _id: 'car2', modelo: 'Ford Focus', color: 'Rojo', matriculaParcial: '•••EF' },
      { _id: 'car3', modelo: 'Seat León', color: 'Azul', matriculaParcial: '•••' }]
    getCallesDetailsService.mockResolvedValue({ data: { ...mockCalle, coches } })
    render(<CallesDetails />)

    expect(await screen.findByText('Ford Focus · Rojo · •••EF')).toBeInTheDocument()
    expect(screen.getByText('Seat León · Azul · •••')).toBeInTheDocument()
    expect(screen.getAllByText('Tu coche')).toHaveLength(1)
    expect(screen.getByTestId('map-view-details')).toHaveTextContent(`Tus coches:${propio.modelo}`)
    expect(screen.getByTestId('map-view-details')).not.toHaveTextContent(/Ford Focus|Seat León/)
    expect(await screen.findByRole('button', { name: /🚪 Retirar/ })).toBeEnabled()
  })

  it('renders map component with correct details', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByTestId('map-view-details')).toBeInTheDocument()
      expect(screen.getByTestId('map-view-details')).toHaveTextContent('Calle Test')
    })
  })

  it('renders car list component', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    expect(await screen.findByRole('heading', { name: '🚗 Mis Vehículos' })).toBeInTheDocument()
  })

  it('has back to calles link', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByText(/Volver a Calles/)).toBeInTheDocument()
    })

    const backLink = screen.getByRole('link', { name: /Volver a Calles/ })
    expect(backLink).toHaveAttribute('href', '/calles')
  })
})
