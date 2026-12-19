import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import MapWithClickable from './MapWithClickable'
import MapWithDrag from './MapWithDrag'
import { useMapEvents } from 'react-leaflet'

vi.mock('react-leaflet', async () => {
  const { forwardRef, useImperativeHandle } = await import('react')
  return {
    MapContainer: forwardRef(({ children }, ref) => {
      useImperativeHandle(ref, () => ({ getCenter: () => ({ lat: 37.4, lng: -5.99 }) }))
      return <div>{children}</div>
    }),
    TileLayer: () => null,
    Marker: ({ eventHandlers }) => eventHandlers && (
      <button onClick={() => eventHandlers.dragend({ target: { getLatLng: () => ({ lat: 37.41, lng: -5.98 }) } })}>Arrastrar marcador</button>
    ),
    Popup: () => null,
    useMapEvents: vi.fn()
  }
})

describe('selección por el centro del mapa', () => {
  it.each([
    ['alta', (setPosition) => <MapWithClickable detalles={[]} posicionInicial={[37, -5]} updatePosition={setPosition} />],
    ['edición', (setPosition) => <MapWithDrag coordinates={[37, -5]} setCoordinates={setPosition} />]
  ])('selecciona la ubicación visible sin pulsar ni arrastrar el mapa en %s', (_, renderMap) => {
    const setPosition = vi.fn()
    render(renderMap(setPosition))
    expect(setPosition).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Usar el centro del mapa' }))
    expect(setPosition).toHaveBeenCalledExactlyOnceWith([37.4, -5.99])
  })

  it('mantiene la selección al pulsar en el mapa de alta', () => {
    const setPosition = vi.fn()
    render(<MapWithClickable detalles={[]} posicionInicial={[37, -5]} updatePosition={setPosition} />)
    useMapEvents.mock.calls.at(-1)[0].click({ latlng: { lat: 37.41, lng: -5.98 } })
    expect(setPosition).toHaveBeenCalledExactlyOnceWith([37.41, -5.98])
  })

  it('mantiene el ajuste al arrastrar el marcador de edición', () => {
    const setPosition = vi.fn()
    render(<MapWithDrag coordinates={[37, -5]} setCoordinates={setPosition} />)
    fireEvent.click(screen.getByRole('button', { name: 'Arrastrar marcador' }))
    expect(setPosition).toHaveBeenCalledExactlyOnceWith([37.41, -5.98])
  })
})
