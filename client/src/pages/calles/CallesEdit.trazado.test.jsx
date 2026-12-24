import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { render } from '../../test/utils'
import { arrastrar, lineaPintada, simularLeaflet, tocarMapa } from '../../components/maps/leafletEnJsdom.test-utils'
import CallesEdit from './CallesEdit'

vi.mock('react-router-dom', async () => ({
  ...await vi.importActual('react-router-dom'),
  useParams: () => ({ calleId: 'calle123' }),
  useNavigate: () => vi.fn()
}))
vi.mock('../../services/calles.service', () => ({ getCallesDetailsService: vi.fn(), updateCallesService: vi.fn() }))

import { getCallesDetailsService, updateCallesService } from '../../services/calles.service'

const calle = { _id: 'calle123', name: 'Calle Real', numAparcamientos: 10, ocupadosExternos: 0, positionMarker: [37.18, -5.78] }
// Guardado con más decimales de los que envía el editor.
const guardado = [[37.18000012345, -5.7805], [37.18, -5.78], [37.1802, -5.7795]]
const pulsar = (name) => fireEvent.click(screen.getByRole('button', { name }))
const puntos = () => screen.queryAllByTitle(/^Punto \d+/)

async function abrir(datos) {
  getCallesDetailsService.mockResolvedValue({ data: { ...calle, ...datos } })
  render(<CallesEdit />)
  await screen.findByRole('button', { name: 'Editar Calle' })
}
async function guardar() {
  pulsar('Editar Calle')
  await waitFor(() => expect(updateCallesService).toHaveBeenCalledTimes(1))
  return updateCallesService.mock.calls[0][1]
}

describe('CallesEdit: trazado (S13)', () => {
  simularLeaflet()
  beforeEach(() => {
    updateCallesService.mockReset()
    updateCallesService.mockResolvedValue({})
  })

  it('se ve el trazado guardado y, si no se toca, no se envía', async () => {
    await abrir({ trazado: guardado })
    expect(lineaPintada()).toHaveLength(3)
    pulsar('Dibujar el trazado')
    expect(puntos()).toHaveLength(3)

    expect(await guardar()).toEqual({
      name: 'Calle Real', numAparcamientos: 10, ocupadosExternos: 0, positionMarker: [37.18, -5.78]
    })
  })

  it('corregido, se envía entero y con 6 decimales como máximo', async () => {
    await abrir({ trazado: guardado })
    pulsar('Dibujar el trazado')
    arrastrar(puntos()[2], 0, -40)

    const { trazado, positionMarker } = await guardar()
    expect(positionMarker).toEqual([37.18, -5.78])
    expect(trazado.slice(0, 2)).toEqual([[37.18, -5.7805], [37.18, -5.78]])
    expect(trazado[2][0]).toBeGreaterThan(37.1802)
    for (const valor of trazado.flat()) expect(valor).toBe(Number(valor.toFixed(6)))
  })

  it('borrado, se envía null', async () => {
    await abrir({ trazado: guardado })
    pulsar('Dibujar el trazado')
    pulsar('Borrar trazado')
    expect((await guardar()).trazado).toBeNull()
  })

  it('una calle sin trazado que sigue sin él no envía nada; un solo punto no se guarda', async () => {
    await abrir()
    pulsar('Dibujar el trazado')
    tocarMapa(0)
    pulsar('Editar Calle')
    expect(screen.getByRole('alert')).toHaveTextContent('No se ha guardado: el trazado tiene un solo punto.')
    expect(updateCallesService).not.toHaveBeenCalled()

    pulsar('Deshacer')
    expect(await guardar()).not.toHaveProperty('trazado')
  })

  it('con 100 puntos explica el límite en vez de añadir otro', async () => {
    await abrir({ trazado: Array.from({ length: 100 }, (_, i) => [37.18, -5.78 + i / 1e5]) })
    pulsar('Dibujar el trazado')
    tocarMapa(0, 100)

    expect(puntos()).toHaveLength(100)
    expect(screen.getByText(/100 puntos es el máximo/)).toBeVisible()
    expect(await guardar()).not.toHaveProperty('trazado')
  })

  it('un 400 del servidor conserva lo dibujado', async () => {
    updateCallesService.mockRejectedValue({ response: { status: 400, data: { errorMessage: 'Trazado no válido' } } })
    await abrir({ trazado: guardado })
    pulsar('Dibujar el trazado')
    pulsar('Deshacer')
    await guardar()

    expect(await screen.findByRole('alert')).toHaveTextContent('Trazado no válido')
    expect(puntos()).toHaveLength(2)
  })

  it('una calle sin marcador también se puede dibujar, y el marcador no se inventa', async () => {
    await abrir({ positionMarker: [] })
    pulsar('Dibujar el trazado')
    tocarMapa(-50)
    tocarMapa(50)

    const { trazado, positionMarker } = await guardar()
    expect(trazado).toHaveLength(2)
    expect(positionMarker).toEqual([])
  })
})
