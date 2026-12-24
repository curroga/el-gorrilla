import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { simularLeaflet } from './leafletEnJsdom.test-utils'
import MapaCalle from './MapaCalle'

simularLeaflet()

it('el mapa acredita solo a OpenStreetMap, sin el prefijo ni la bandera de Leaflet', () => {
  render(<MapaCalle center={[37.18, -5.78]} zoom={17} />)

  expect(document.querySelector('.leaflet-control-attribution')).toHaveTextContent(/^© OpenStreetMap$/)
  expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
})
