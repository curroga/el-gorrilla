import { describe, it, expect } from 'vitest'
import { Routes, Route, useLocation } from 'react-router-dom'
import { screen } from '@testing-library/react'
import { render, authAnonimo, crearAuthContext } from '../test/utils'
import IsPrivate from './IsPrivate'

function Sonda() {
  const location = useLocation()
  return (
    <div>
      <output data-testid="ruta">{location.pathname}</output>
      <output data-testid="estado">{JSON.stringify(location.state)}</output>
    </div>
  )
}

const montar = (authContext, entrada) =>
  render(
    <Routes>
      <Route path="/calles/:id/details" element={<IsPrivate><p>privado</p></IsPrivate>} />
      <Route path="*" element={<Sonda />} />
    </Routes>,
    { authContext, initialEntries: [entrada] }
  )

describe('IsPrivate (S2)', () => {
  it('con sesión pinta la página', () => {
    montar(crearAuthContext(), '/calles/abc/details')
    expect(screen.getByText('privado')).toBeInTheDocument()
  })

  it('sin sesión lleva a /login con la ruta de vuelta (incluida la query)', () => {
    montar(authAnonimo(), '/calles/abc/details?vista=ficha#coches')
    expect(screen.getByTestId('ruta')).toHaveTextContent('/login')
    expect(JSON.parse(screen.getByTestId('estado').textContent)).toEqual({
      volverA: '/calles/abc/details?vista=ficha#coches'
    })
  })
})
