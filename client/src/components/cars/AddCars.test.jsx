import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, screen, waitFor, fireEvent } from '@testing-library/react'
import { render } from '../../test/utils'
import AddCars from './AddCars'

vi.mock('../../services/cars.service', () => ({
  createCarsService: vi.fn()
}))

import { createCarsService } from '../../services/cars.service'

const field = (name) => document.querySelector(`input[name="${name}"]`)
const type = (name, value) => fireEvent.change(field(name), { target: { value } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: /Agregar Vehículo/ }))

describe('AddCars', () => {
  beforeEach(() => vi.clearAllMocks())

  it('creates the car and refreshes the list when modelo and matricula are filled', async () => {
    createCarsService.mockResolvedValue({})
    const actualizarLista = vi.fn()
    render(<AddCars actualizarLista={actualizarLista} />)

    type('modelo', 'Ibiza'); type('matricula', '1234ABC'); type('color', 'rojo')
    submit()

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(createCarsService).toHaveBeenCalledWith({ modelo: 'Ibiza', matricula: '1234ABC', color: 'rojo' })
  })

  it('sends one request while adding, then allows a retry after rejection', async () => {
    const intento = Promise.withResolvers()
    const reintento = Promise.withResolvers()
    createCarsService.mockReturnValueOnce(intento.promise).mockReturnValueOnce(reintento.promise)
    const actualizarLista = vi.fn()
    render(<AddCars actualizarLista={actualizarLista} />)
    type('modelo', 'Ibiza')
    type('matricula', '1234ABC')
    const boton = screen.getByRole('button', { name: /Agregar Vehículo/ })

    act(() => {
      fireEvent.click(boton)
      fireEvent.submit(boton.form)
    })

    expect(createCarsService).toHaveBeenCalledTimes(1)
    expect(boton).toBeDisabled()
    expect(actualizarLista).not.toHaveBeenCalled()

    await act(async () => intento.reject({ response: { data: { errorMessage: 'Formato de datos no válido' } } }))
    expect(screen.getByRole('alert')).toHaveTextContent('Formato de datos no válido')
    expect(field('matricula')).toHaveValue('1234ABC')
    expect(boton).toBeEnabled()
    expect(actualizarLista).not.toHaveBeenCalled()

    fireEvent.click(boton)
    expect(createCarsService).toHaveBeenCalledTimes(2)
    expect(boton).toBeDisabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await act(async () => reintento.resolve({}))
    expect(actualizarLista).toHaveBeenCalledTimes(1)
    expect(boton).toBeEnabled()
  })

  it.each([
    ['modelo', '1234ABC', 'El modelo es obligatorio'],
    ['matricula', 'Ibiza', 'La matrícula es obligatoria'],
  ])('does not send the car when %s is empty and says why', async (empty, other, message) => {
    const actualizarLista = vi.fn()
    render(<AddCars actualizarLista={actualizarLista} />)

    type(empty === 'modelo' ? 'matricula' : 'modelo', other)
    type(empty, '   ')
    submit()

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(createCarsService).not.toHaveBeenCalled()
    expect(actualizarLista).not.toHaveBeenCalled()
  })

  it("shows the server's errorMessage when the car is rejected", async () => {
    createCarsService.mockRejectedValue({ response: { data: { errorMessage: 'Formato de datos no válido' } } })
    const actualizarLista = vi.fn()
    render(<AddCars actualizarLista={actualizarLista} />)

    type('modelo', 'Ibiza'); type('matricula', '1234ABC')
    submit()

    expect(await screen.findByText('Formato de datos no válido')).toBeInTheDocument()
    expect(actualizarLista).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'La matrícula debe tener de 4 a 10 letras y números, con al menos un número.'],
    [409, 'Ya tienes un coche con esa matrícula.'],
  ])('shows the server %s plate message inline and keeps what was typed', async (status, message) => {
    createCarsService.mockRejectedValue({ response: { status, data: { errorMessage: message } } })
    const actualizarLista = vi.fn()
    render(<AddCars actualizarLista={actualizarLista} />)

    type('modelo', 'Ibiza'); type('matricula', '1234 abc')
    submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('matricula')).toHaveValue('1234 abc')
    expect(actualizarLista).not.toHaveBeenCalled()
  })

  it('describes the accepted plate format next to the field', () => {
    render(<AddCars actualizarLista={vi.fn()} />)
    expect(screen.getByRole('textbox', { name: 'Matrícula' })).toHaveAccessibleDescription(
      'De 4 a 10 letras y números, con al menos un número. Ej.: 1234 BCD'
    )
  })
})
