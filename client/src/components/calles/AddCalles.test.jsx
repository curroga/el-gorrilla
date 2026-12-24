import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '../../test/utils'
import AddCalles from './AddCalles'

vi.mock('../../services/calles.service', () => ({ createCallesService: vi.fn() }))
vi.mock('../maps/MapWithClickable', () => ({
  default: ({ updatePosition }) => (
    <button type="button" onClick={() => updatePosition([37.4, -5.99])}>Elegir punto</button>
  )
}))

import { createCallesService } from '../../services/calles.service'

const EXCESO_MSG = 'Los ocupados por coches de fuera de la app no pueden superar las plazas totales.'
const escribir = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

// Rellena el paso 1, pasa al mapa, elige un punto y envía.
async function crear({ nombre = 'Calle Feria', plazas = '10', externos } = {}) {
  escribir('Nombre de la calle', nombre)
  escribir('Capacidad de la calle', plazas)
  if (externos !== undefined) escribir(/Ocupados por coches de fuera de la app/, externos)
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Elegir punto' }))
  fireEvent.click(screen.getByRole('button', { name: 'Crear calle' }))
}

describe('AddCalles (S7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window, 'alert').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('ofrece ocupadosExternos como campo opcional, vacío por defecto', () => {
    render(<AddCalles actualizarLista={vi.fn()} />)

    const campo = screen.getByLabelText(/Ocupados por coches de fuera de la app \(opcional\)/)
    expect(campo).toHaveValue(null)
    expect(campo).not.toBeRequired()
    expect(campo).toHaveAttribute('min', '0')
  })

  it('sin ocupadosExternos envía la calle igual que antes', async () => {
    createCallesService.mockResolvedValue({})
    const actualizarLista = vi.fn()
    render(<AddCalles actualizarLista={actualizarLista} />)

    await crear()

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(createCallesService).toHaveBeenCalledWith({ name: 'Calle Feria', numAparcamientos: 10, positionMarker: [37.4, -5.99] })
  })

  it('envía ocupadosExternos cuando se rellena', async () => {
    createCallesService.mockResolvedValue({})
    const actualizarLista = vi.fn()
    render(<AddCalles actualizarLista={actualizarLista} />)

    await crear({ externos: '3' })

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(createCallesService).toHaveBeenCalledWith({
      name: 'Calle Feria', numAparcamientos: 10, ocupadosExternos: '3', positionMarker: [37.4, -5.99]
    })
    expect(screen.getByLabelText('Nombre de la calle')).toHaveValue('')
    expect(screen.getByLabelText(/Ocupados por coches de fuera de la app/)).toHaveValue(null)
  })

  it('muestra en el formulario el errorMessage de un 400 del servidor y no crea nada', async () => {
    createCallesService.mockRejectedValue({ response: { status: 400, data: { errorMessage: EXCESO_MSG } } })
    const actualizarLista = vi.fn()
    render(<AddCalles actualizarLista={actualizarLista} />)

    await crear({ externos: '11' })

    expect(await screen.findByRole('alert')).toHaveTextContent(EXCESO_MSG)
    expect(window.alert).not.toHaveBeenCalled()
    expect(actualizarLista).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Crear calle' })).toBeEnabled()

    // al volver al paso 1 para corregir, los datos siguen ahí
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByLabelText(/Ocupados por coches de fuera de la app/)).toHaveValue(11)
  })

  it('el aviso desaparece al volver a enviar y crear la calle', async () => {
    createCallesService
      .mockRejectedValueOnce({ response: { status: 400, data: { errorMessage: EXCESO_MSG } } })
      .mockResolvedValueOnce({})
    const actualizarLista = vi.fn()
    render(<AddCalles actualizarLista={actualizarLista} />)

    await crear({ externos: '11' })
    expect(await screen.findByRole('alert')).toHaveTextContent(EXCESO_MSG)
    fireEvent.click(screen.getByRole('button', { name: 'Crear calle' }))

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('un error sin errorMessage avisa dentro del formulario, sin alert()', async () => {
    createCallesService.mockRejectedValue({ response: { status: 500 } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<AddCalles actualizarLista={vi.fn()} />)

    await crear()

    expect(await screen.findByRole('alert')).toHaveTextContent('Error al crear la calle. Inténtalo nuevamente.')
    expect(window.alert).not.toHaveBeenCalled()
  })

  it('sin los datos básicos no avanza y lo dice en el formulario; al completarlos el aviso se va', async () => {
    render(<AddCalles actualizarLista={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Por favor, completa los datos básicos antes de continuar')
    expect(window.alert).not.toHaveBeenCalled()

    escribir('Nombre de la calle', 'Calle Feria')
    escribir('Capacidad de la calle', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('button', { name: 'Crear calle' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
