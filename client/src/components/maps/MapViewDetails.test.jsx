import { render, screen } from '@testing-library/react'
import { DomUtil } from 'leaflet'
import { expect, it } from 'vitest'
import MapViewDetails from './MapViewDetails'
import { ALTO, ANCHO, lineaPintada, simularLeaflet } from './leafletEnJsdom.test-utils'

simularLeaflet()

const calle = { name: 'Calle Real', positionMarker: [37.18, -5.78], numAparcamientos: 10 }
// Mucho más larga de lo que cabe con el zoom de siempre.
const larga = [[37.18, -5.79], [37.183, -5.78], [37.19, -5.77]]

it('pinta el trazado de la calle y lo encuadra entero', () => {
  render(<MapViewDetails detalles={{ ...calle, trazado: larga }} cochesPropios={[]} />)

  const linea = lineaPintada()
  expect(linea).toHaveLength(3)
  for (const [x, y] of linea) {
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(ANCHO)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(ALTO)
  }
  expect(screen.getByAltText('Calle Real')).toBeInTheDocument()
})

it('una calle con trazado y sin marcador también se ve', () => {
  render(<MapViewDetails detalles={{ ...calle, positionMarker: [], trazado: larga }} cochesPropios={[]} />)

  expect(lineaPintada()).toHaveLength(3)
  expect(screen.queryByAltText('Calle Real')).not.toBeInTheDocument()
})

it('sin trazado se ve como siempre: el marcador en el centro y ninguna línea', () => {
  render(<MapViewDetails detalles={calle} cochesPropios={[]} />)

  expect(lineaPintada()).toBeNull()
  expect(DomUtil.getPosition(screen.getByAltText('Calle Real'))).toMatchObject({ x: ANCHO / 2, y: ALTO / 2 })
})
