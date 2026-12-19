import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import { render } from '../../test/utils'
import { simularDialogoNativo } from './simularDialogoNativo.test-utils'
import CallesDetails from './CallesDetails'
import { mockCalle, mockCalleWithCars, mockUser } from '../../test/mocks/handlers'

// Mock react-router-dom hooks
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useParams: () => ({ calleId: 'calle123' }),
    useNavigate: () => vi.fn()
  }
})

// Mock the services
vi.mock('../../services/calles.service', () => ({
  getCallesDetailsService: vi.fn(),
  deleteCallesService: vi.fn(),
  getCallesFavoritas: vi.fn(),
  updateCallesFavoritasService: vi.fn(),
  deleteCallesFavoritasService: vi.fn()
}))

// Mock CarListNombre component
vi.mock('../../components/cars/CarListNombre', () => ({
  default: ({ calleId, actualizar, cochesAparcados }) => (
    <div data-testid="car-list-nombre">
      <span>Car List for {calleId}</span>
      <span>Parked: {cochesAparcados?.length || 0}</span>
    </div>
  )
}))

// Mock MapViewDetails component
vi.mock('../../components/maps/MapViewDetails', () => ({
  default: ({ detalles }) => (
    <div data-testid="map-view-details">
      Map for {detalles?.name}
    </div>
  )
}))

import {
  getCallesDetailsService,
  deleteCallesService,
  getCallesFavoritas,
  updateCallesFavoritasService,
  deleteCallesFavoritasService
} from '../../services/calles.service'

describe('CallesDetails', () => {
  simularDialogoNativo()
  beforeEach(() => {
    vi.clearAllMocks()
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

    expect(screen.queryByRole('button', { name: /Eliminar/ })).not.toBeInTheDocument()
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

  it('shows "Tu coche" badge for user\'s own cars', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalleWithCars })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByText('Tu coche')).toBeInTheDocument()
    })
  })

  it('renders map component with correct details', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByTestId('map-view-details')).toBeInTheDocument()
      expect(screen.getByText('Map for Calle Test')).toBeInTheDocument()
    })
  })

  it('renders car list component', async () => {
    getCallesDetailsService.mockResolvedValue({ data: mockCalle })

    render(<CallesDetails />)

    await waitFor(() => {
      expect(screen.getByTestId('car-list-nombre')).toBeInTheDocument()
    })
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
