import { describe, it, expect, vi } from 'vitest'
import { act, screen, fireEvent, waitFor } from '@testing-library/react'
import { render } from '../../test/utils'
import InfoCard from './InfoCard'

const item = { _id: 'car1', modelo: 'Ibiza', matricula: '1234ABC', color: 'rojo' }
const field = (name) => document.querySelector(`input[name="${name}"]`)

const openEdit = (onUpdate = vi.fn()) => {
  render(<InfoCard item={item} onUpdate={onUpdate} onDelete={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /Editar/ }))
  return onUpdate
}

describe('InfoCard edit form', () => {
  it('saves the edited car', () => {
    const onUpdate = openEdit()

    fireEvent.change(field('color'), { target: { value: 'azul' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/ }))

    expect(onUpdate).toHaveBeenCalledWith('car1', { modelo: 'Ibiza', matricula: '1234ABC', color: 'azul' })
  })

  it('sends one update while saving, then allows a retry after rejection', async () => {
    const intento = Promise.withResolvers()
    const reintento = Promise.withResolvers()
    const onUpdate = openEdit(vi.fn().mockReturnValueOnce(intento.promise).mockReturnValueOnce(reintento.promise))
    fireEvent.change(field('color'), { target: { value: 'azul' } })
    const boton = screen.getByRole('button', { name: /Guardar Cambios/ })

    act(() => {
      fireEvent.click(boton)
      fireEvent.submit(boton.form)
    })

    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(boton).toBeDisabled()

    await act(async () => intento.reject(new Error('fallo')))
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar el vehículo')
    expect(field('color')).toHaveValue('azul')
    expect(boton).toBeEnabled()

    fireEvent.click(boton)
    expect(onUpdate).toHaveBeenCalledTimes(2)
    expect(boton).toBeDisabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await act(async () => reintento.resolve())
    expect(boton).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Editar/ })).toBeInTheDocument()
  })

  it.each([
    ['modelo', 'El modelo es obligatorio'],
    ['matricula', 'La matrícula es obligatoria'],
  ])('does not save when %s is emptied and says why', (name, message) => {
    const onUpdate = openEdit()

    fireEvent.change(field(name), { target: { value: ' ' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/ }))

    expect(screen.getByText(message)).toBeInTheDocument()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'La matrícula debe tener de 4 a 10 letras y números, con al menos un número.'],
    [409, 'Ya tienes un coche con esa matrícula.'],
  ])('keeps editing and shows the server %s plate message inline', async (status, message) => {
    const onUpdate = openEdit(vi.fn().mockRejectedValue({ response: { status, data: { errorMessage: message } } }))

    fireEvent.change(field('matricula'), { target: { value: '9999zzz' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('matricula')).toHaveValue('9999zzz')
    expect(screen.getByRole('button', { name: /Guardar Cambios/ })).toBeInTheDocument()
    expect(onUpdate).toHaveBeenCalledWith('car1', { modelo: 'Ibiza', matricula: '9999zzz', color: 'rojo' })
  })

  it('closes the form once the update succeeds', async () => {
    openEdit(vi.fn().mockResolvedValue())

    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/ }))

    await waitFor(() => expect(screen.queryByRole('button', { name: /Guardar Cambios/ })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Editar/ })).toBeInTheDocument()
  })

  it('describes the accepted plate format next to the field', () => {
    openEdit()
    expect(screen.getByRole('textbox', { name: 'Matrícula' })).toHaveAccessibleDescription(
      'De 4 a 10 letras y números, con al menos un número. Ej.: 1234 BCD'
    )
  })
})
