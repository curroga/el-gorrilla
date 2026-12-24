import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import { render } from '../../test/utils'
import CarListNombre from './CarListNombre'
import { mockCars } from '../../test/mocks/handlers'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))

// Mock react-router-dom
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useNavigate: () => navigate
  }
})

// Mock the services
vi.mock('../../services/cars.service', () => ({
  getAllCarsService: vi.fn()
}))

vi.mock('../../services/calles.service', () => ({
  updateCochesEnCallesService: vi.fn(),
  deleteCochesEnCallesService: vi.fn()
}))

import { getAllCarsService } from '../../services/cars.service'
import { updateCochesEnCallesService, deleteCochesEnCallesService } from '../../services/calles.service'

describe('CarListNombre', () => {
  const defaultProps = {
    calleId: 'calle123',
    actualizar: vi.fn(),
    cochesAparcados: []
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows loading state while fetching cars', () => {
    getAllCarsService.mockImplementation(() => new Promise(() => {}))

    render(<CarListNombre {...defaultProps} />)

    expect(screen.getByRole('heading', { name: 'Mis coches' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando tus coches…')
  })

  it('displays user cars after loading', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('Seat Ibiza')).toBeInTheDocument()
      expect(screen.getByText('Mercedes')).toBeInTheDocument()
    })
  })

  it('displays license plate for each car', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('1234ABC')).toBeInTheDocument()
      expect(screen.getByText('9999XYZ')).toBeInTheDocument()
    })
  })

  it('shows car count badge', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument()
    })
  })

  it('shows "Aparcar" button for cars not parked in this street', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    render(<CarListNombre {...defaultProps} cochesAparcados={[]} />)

    await waitFor(() => {
      const aparcarButtons = screen.getAllByRole('button', { name: /Aparcar/ })
      expect(aparcarButtons).toHaveLength(2)
    })
  })

  it('shows "Retirar" button for cars parked in this street', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    const cochesAparcados = [{ _id: 'car1', modelo: 'Seat Ibiza' }]

    render(<CarListNombre {...defaultProps} cochesAparcados={cochesAparcados} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retirar/ })).toBeInTheDocument()
    })
  })

  it('shows "Aquí" badge for parked cars', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    const cochesAparcados = [{ _id: 'car1', modelo: 'Seat Ibiza' }]

    render(<CarListNombre {...defaultProps} cochesAparcados={cochesAparcados} />)

    await waitFor(() => {
      expect(screen.getByText('Aquí')).toBeInTheDocument()
    })
  })

  it('calls updateCochesEnCallesService when clicking Aparcar', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })
    updateCochesEnCallesService.mockResolvedValue({ data: {} })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('Seat Ibiza')).toBeInTheDocument()
    })

    const aparcarButtons = screen.getAllByRole('button', { name: /Aparcar/ })
    fireEvent.click(aparcarButtons[0])

    await waitFor(() => {
      expect(updateCochesEnCallesService).toHaveBeenCalledWith('calle123', 'car1')
    })
  })

  it('calls deleteCochesEnCallesService when clicking Retirar', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })
    deleteCochesEnCallesService.mockResolvedValue({ data: {} })

    const cochesAparcados = [{ _id: 'car1', modelo: 'Seat Ibiza' }]

    render(<CarListNombre {...defaultProps} cochesAparcados={cochesAparcados} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retirar/ })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Retirar/ }))

    await waitFor(() => {
      expect(deleteCochesEnCallesService).toHaveBeenCalledWith('calle123', 'car1')
      expect(defaultProps.actualizar).toHaveBeenCalledExactlyOnceWith()
    })
  })

  it('does not refresh and still navigates to the error page when withdrawal fails', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })
    deleteCochesEnCallesService.mockRejectedValueOnce(new Error('Network Error'))
    const actualizarTrasRetirada = vi.fn()
    render(<CarListNombre {...defaultProps} actualizarTrasRetirada={actualizarTrasRetirada} cochesAparcados={[mockCars[0]]} />)

    fireEvent.click(await screen.findByRole('button', { name: /Retirar/ }))

    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith('/error'))
    expect(deleteCochesEnCallesService).toHaveBeenCalledExactlyOnceWith('calle123', 'car1')
    expect(defaultProps.actualizar).not.toHaveBeenCalled()
    expect(actualizarTrasRetirada).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Retirar/ })).toBeEnabled()
  })

  it.each([
    ['Aparcar', updateCochesEnCallesService, []],
    ['Retirar', deleteCochesEnCallesService, [mockCars[0]]],
  ])('at the movement limit, %s shows the server message and stays on the page', async (accion, servicio, cochesAparcados) => {
    const errorMessage = 'Has aparcado y desaparcado demasiadas veces seguidas. Inténtalo de nuevo en unos minutos.'
    getAllCarsService.mockResolvedValue({ data: [mockCars[0]] })
    servicio.mockRejectedValueOnce({ response: { status: 429, data: { errorMessage } } }).mockResolvedValueOnce({})
    render(<CarListNombre {...defaultProps} cochesAparcados={cochesAparcados} />)

    fireEvent.click(await screen.findByRole('button', { name: new RegExp(accion) }))
    expect(await screen.findByRole('alert')).toHaveTextContent(errorMessage)
    expect(navigate).not.toHaveBeenCalled()
    expect(defaultProps.actualizar).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: new RegExp(accion) }))
    await waitFor(() => expect(defaultProps.actualizar).toHaveBeenCalledOnce())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('calls actualizar callback after parking a car', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })
    updateCochesEnCallesService.mockResolvedValue({ data: {} })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('Seat Ibiza')).toBeInTheDocument()
    })

    const aparcarButtons = screen.getAllByRole('button', { name: /Aparcar/ })
    fireEvent.click(aparcarButtons[0])

    await waitFor(() => {
      expect(defaultProps.actualizar).toHaveBeenCalled()
    })
  })

  it('disables button while loading', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })
    updateCochesEnCallesService.mockImplementation(() => new Promise(() => {}))

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('Seat Ibiza')).toBeInTheDocument()
    })

    const aparcarButtons = screen.getAllByRole('button', { name: /Aparcar/ })
    fireEvent.click(aparcarButtons[0])

    await waitFor(() => {
      expect(aparcarButtons[0]).toBeDisabled()
    })
  })

  it('shows empty message when user has no cars', async () => {
    getAllCarsService.mockResolvedValue({ data: [] })

    render(<CarListNombre {...defaultProps} />)

    await waitFor(() => {
      expect(screen.getByText('No tienes coches registrados')).toBeInTheDocument()
    })
  })

  it('pinta iconos SVG y deja a los botones solo su texto como nombre, sin emojis', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    const { container } = render(<CarListNombre {...defaultProps} cochesAparcados={[mockCars[0]]} />)

    expect((await screen.findByRole('button', { name: 'Retirar' })).querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Aparcar' }).querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'Mis coches' }).querySelector('svg')).not.toBeNull()
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
  })

  it('applies parked styling to parked car card', async () => {
    getAllCarsService.mockResolvedValue({ data: mockCars })

    const cochesAparcados = [{ _id: 'car1', modelo: 'Seat Ibiza' }]

    render(<CarListNombre {...defaultProps} cochesAparcados={cochesAparcados} />)

    await waitFor(() => {
      const carCards = document.querySelectorAll('.my-car-card')
      const parkedCard = Array.from(carCards).find(card =>
        card.classList.contains('parked')
      )
      expect(parkedCard).toBeInTheDocument()
    })
  })
})
