import { describe, it, expect } from 'vitest'
import { useState } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { screen, fireEvent } from '@testing-library/react'
import { render, authAnonimo } from '../test/utils'
import CuentaNecesaria from './CuentaNecesaria'

function Sonda() {
  const location = useLocation()
  return (
    <div>
      <output data-testid="ruta">{location.pathname}</output>
      <output data-testid="estado">{JSON.stringify(location.state)}</output>
    </div>
  )
}

function Escena({ volverA, accionPendiente }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)}>Aparcar aquí</button>
      <CuentaNecesaria
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        volverA={volverA}
        accionPendiente={accionPendiente}
      />
    </>
  )
}

const montar = (props = {}) =>
  render(
    <Routes>
      <Route path="/calles/:id" element={<Escena {...props} />} />
      <Route path="*" element={<Sonda />} />
    </Routes>,
    { authContext: authAnonimo(), initialEntries: ['/calles/relator?vista=ficha'] }
  )

const abrir = () => {
  const opener = screen.getByRole('button', { name: 'Aparcar aquí' })
  opener.focus()
  fireEvent.click(opener)
  return opener
}

describe('CuentaNecesaria (S2)', () => {
  it('cerrada no pinta nada', () => {
    montar()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('es un diálogo modal con el título, el texto y los tres botones', () => {
    montar()
    abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Para avisar de que aparcas necesitas una cuenta' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(dialogo).toHaveTextContent('Así tus vecinos sabrán que ese hueco ya no está')
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ya tengo cuenta' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ahora no' })).toBeInTheDocument()
  })

  it.each(['habia_sitio', 'no_habia_sitio'])('para responder (%s) habla de responder, no de aparcar', (accionPendiente) => {
    montar({ accionPendiente })
    abrir()
    expect(screen.getByRole('dialog', { name: 'Para responder necesitas una cuenta' }))
      .toHaveTextContent('Así tus vecinos sabrán si había sitio')
  })

  it('al abrir mueve el foco dentro del diálogo', () => {
    montar()
    abrir()
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  })

  it('Escape lo cierra y devuelve el foco a quien lo abrió', () => {
    montar()
    const opener = abrir()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('Ahora no lo cierra, devuelve el foco y no navega', () => {
    montar()
    const opener = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument()
  })

  it('Crear cuenta lleva a /signup con la ruta de vuelta y la acción pendiente', () => {
    montar({ accionPendiente: 'aparcar' })
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(screen.getByTestId('ruta')).toHaveTextContent('/signup')
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({
      volverA: '/calles/relator?vista=ficha',
      accionPendiente: 'aparcar'
    })
  })

  it('Ya tengo cuenta lleva a /login con la ruta de vuelta indicada', () => {
    montar({ volverA: '/calles/feria' })
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Ya tengo cuenta' }))
    expect(screen.getByTestId('ruta')).toHaveTextContent('/login')
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({ volverA: '/calles/feria' })
  })
})
