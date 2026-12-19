import userEvent from '@testing-library/user-event'
import { render, screen, within } from '../../test/utils'
import { simularDialogoNativo } from '../../pages/calles/simularDialogoNativo.test-utils'
import { createCarsService, deleteCarsService, getAllCarsService, updateCarsService } from '../../services/cars.service'
import CarList from './CarList'

vi.mock('../../services/cars.service', () => ({
  createCarsService: vi.fn(),
  deleteCarsService: vi.fn(),
  getAllCarsService: vi.fn(),
  updateCarsService: vi.fn()
}))

simularDialogoNativo()

it('permite añadir, editar y eliminar un coche desde controles con nombre', async () => {
  const usuario = userEvent.setup()
  const coche = { _id: 'ibiza', modelo: 'Ibiza', matricula: '1234ABC', color: 'Rojo' }
  getAllCarsService.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [coche] })
  createCarsService.mockResolvedValue({})
  updateCarsService.mockResolvedValue({})
  deleteCarsService.mockResolvedValue({})

  render(<CarList />)
  await usuario.click(await screen.findByRole('button', { name: /Agregar Mi Primer Vehículo/i }))
  const dialogo = within(screen.getByRole('dialog', { name: 'Agregar Nuevo Vehículo' }))
  await usuario.type(dialogo.getByRole('textbox', { name: 'Modelo del Vehículo' }), coche.modelo)
  await usuario.type(dialogo.getByRole('textbox', { name: 'Matrícula' }), coche.matricula)
  await usuario.type(dialogo.getByRole('textbox', { name: 'Color' }), coche.color)
  await usuario.click(dialogo.getByRole('button', { name: 'Agregar Vehículo' }))
  expect(await screen.findByRole('heading', { name: 'Ibiza' })).toBeInTheDocument()
  expect(createCarsService).toHaveBeenCalledWith({ modelo: coche.modelo, matricula: coche.matricula, color: coche.color })
  await usuario.click(dialogo.getByRole('button', { name: 'Cerrar' }))

  await usuario.click(screen.getByRole('button', { name: /Editar/ }))
  const color = screen.getByRole('textbox', { name: 'Color' })
  await usuario.clear(color)
  await usuario.type(color, 'Azul')
  await usuario.click(screen.getByRole('button', { name: 'Guardar Cambios' }))
  expect(await screen.findByText('Azul')).toBeVisible()
  expect(updateCarsService).toHaveBeenCalledWith(coche._id, { modelo: coche.modelo, matricula: coche.matricula, color: 'Azul' })

  await usuario.click(screen.getByRole('button', { name: /Eliminar/ }))
  expect(await screen.findByText('No tienes vehículos registrados')).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Ibiza' })).not.toBeInTheDocument()
  expect(deleteCarsService).toHaveBeenCalledWith(coche._id)
})
