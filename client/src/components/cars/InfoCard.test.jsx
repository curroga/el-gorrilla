import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { render } from '../../test/utils'
import InfoCard from './InfoCard'

const item = { _id: 'car1', modelo: 'Ibiza', matricula: '1234ABC', color: 'rojo' }
const field = (name) => document.querySelector(`input[name="${name}"]`)

const openEdit = () => {
  const onUpdate = vi.fn()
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
})
