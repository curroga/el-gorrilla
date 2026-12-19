import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { forwardRef } from 'react'
import { simularDialogoNativo } from './simularDialogoNativo.test-utils'
import { fireEvent, render, screen, within } from '../../test/utils'
import { getAllCallesService, createCallesService, getCallesDetailsService, getCallesFavoritas, updateCochesEnCallesService } from '../../services/calles.service'
import { getAllCarsService } from '../../services/cars.service'
import CallesDetails from './CallesDetails'
import CallesList from './CallesList'

vi.mock('../../services/calles.service', () => ({
  getAllCallesService: vi.fn(),
  createCallesService: vi.fn(),
  getCallesDetailsService: vi.fn(),
  getCallesFavoritas: vi.fn(),
  updateCochesEnCallesService: vi.fn(),
  deleteCochesEnCallesService: vi.fn()
}))
vi.mock('../../services/cars.service', () => ({ getAllCarsService: vi.fn() }))
vi.mock('../../components/maps/MapWithClickable', () => ({
  default: ({ updatePosition }) => (
    <button type="button" onClick={() => updatePosition([37.4, -5.99])}>Elegir punto</button>
  )
}))
vi.mock('react-leaflet', () => ({
  MapContainer: forwardRef(({ children }, ref) => <div ref={ref}>{children}</div>),
  TileLayer: () => null,
  Marker: ({ children }) => <div aria-label="Marcador">{children}</div>,
  Popup: ({ children }) => <div>{children}</div>
}))

const car = { _id: 'car1', modelo: 'Ibiza', matricula: '1234 ABC', owner: 'user1' }
const fullStreet = {
  _id: 'relator', name: 'Calle Relator', positionMarker: [37.4, -6],
  numAparcamientos: 1, numOcupados: 1, numLibres: 0, ocupadosExternos: 1, coches: []
}
const member = { isLoggedIn: true, isAdminIn: false, user: { _id: 'user1' } }
const legacyAvailability = /^(Disponible|Completo|Libres:?|Ocupadas)$/i

describe('private street management', () => {
  simularDialogoNativo()
  beforeEach(() => {
    vi.clearAllMocks()
    getAllCallesService.mockResolvedValue({ data: [fullStreet, { ...fullStreet, _id: 'feria', name: 'Calle Feria' }] })
    getCallesDetailsService.mockResolvedValue({ data: fullStreet })
    getCallesFavoritas.mockResolvedValue({ data: [] })
    getAllCarsService.mockResolvedValue({ data: [car] })
  })

  it('keeps street links, prefix search and map for members without implying exact availability', async () => {
    render(<CallesList />, { authContext: member })

    const link = await screen.findByRole('link', { name: /Calle Relator/ })
    expect(link).toHaveAttribute('href', '/calles/relator/details')
    expect(screen.queryByRole('button', { name: /Añadir Calle/i })).not.toBeInTheDocument()
    expect(within(link).queryAllByText(legacyAvailability)).toHaveLength(0)
    expect(within(link).getByText(/capacidad/i)).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Calle R' } })
    expect(screen.queryByRole('link', { name: /Calle Feria/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ver Mapa/i }))
    const [marker] = screen.getAllByLabelText('Marcador')
    expect(within(marker).getByText('Calle Relator')).toBeInTheDocument()
    expect(within(marker).queryByText(legacyAvailability)).not.toBeInTheDocument()
  })

  it('parks and refreshes the owned car even if the old counters indicate full capacity', async () => {
    getCallesDetailsService.mockResolvedValueOnce({ data: fullStreet }).mockResolvedValueOnce({
      data: { ...fullStreet, coches: [car] }
    })
    updateCochesEnCallesService.mockResolvedValue({})
    render(<Routes><Route path="/calles/:calleId/details" element={<CallesDetails />} /></Routes>, {
      authContext: member, route: '/calles/relator/details'
    })
    const park = await screen.findByRole('button', { name: /Aparcar/ })
    expect(screen.queryAllByText(legacyAvailability)).toHaveLength(0)
    expect(park).toBeEnabled()
    fireEvent.click(park)
    expect(updateCochesEnCallesService).toHaveBeenCalledWith('relator', 'car1')
    expect(await screen.findByRole('button', { name: /Retirar/ })).toBeEnabled()
    expect(screen.getByText('Tu coche')).toBeInTheDocument()
  })

  it('preserves the administrator two-step create flow and refreshes the street list', async () => {
    createCallesService.mockResolvedValue({})
    render(<CallesList />)

    fireEvent.click(await screen.findByRole('button', { name: /Añadir Calle/i }))
    fireEvent.change(screen.getByLabelText('Nombre de la calle'), { target: { value: '  Calle San Luis  ' } })
    fireEvent.change(screen.getByLabelText('Capacidad de la calle'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: /Continuar/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Elegir punto' }))
    fireEvent.click(screen.getByRole('button', { name: /Crear Calle/i }))
    expect(createCallesService).toHaveBeenCalledWith({ name: 'Calle San Luis', numAparcamientos: 7, positionMarker: [37.4, -5.99] })
    expect(await screen.findByLabelText('Nombre de la calle')).toHaveValue('')
    expect(getAllCallesService).toHaveBeenCalledTimes(2)
  })
})
