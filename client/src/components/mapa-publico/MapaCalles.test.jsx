import { fireEvent, render, screen } from '@testing-library/react'
import { Browser, DomUtil } from 'leaflet'
import { afterEach, expect, it, vi } from 'vitest'
import MapaCalles from './MapaCalles'

const any3d = Browser.any3d

afterEach(() => {
  Browser.any3d = any3d
  vi.restoreAllMocks()
})

it('separa etiquetas cercanas sin sacar los extremos del encuadre móvil', () => {
  // jsdom no calcula el tamaño del contenedor ni anuncia CSS 3D.
  Browser.any3d = true
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(528)
  const calles = [
    ['norte', 'Calle Norte', [37.404, -5.99]],
    ['oeste', 'Calle Oeste', [37.4, -5.991]],
    ['este', 'Calle Este', [37.3994, -5.9883]],
    ['sur', 'Calle Sur', [37.3964, -5.99]],
  ].map(([id, nombre, posicion]) => ({ id, nombre, posicion, senal: { frase: 'Sin datos', estado: 'sin-datos' } }))
  const alElegir = vi.fn()
  render(<MapaCalles calles={calles} alElegir={alElegir} />)

  const botones = calles.map(({ nombre }) => screen.getByRole('button', { name: `${nombre}: Sin datos` }))
  const puntos = botones.map(boton => DomUtil.getPosition(boton.closest('.leaflet-marker-icon')))
  const [, oeste, este] = puntos
  // Reserva 50 px a cada lado del centro para estas etiquetas; jsdom no mide su texto.
  expect(este.x - oeste.x).toBeGreaterThan(100)
  for (const { x, y } of puntos) {
    expect(x).toBeGreaterThan(50)
    expect(x).toBeLessThan(340)
    expect(y).toBeGreaterThan(22)
    expect(y).toBeLessThan(506)
  }
  fireEvent.click(botones[1])
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('oeste')
  expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
})
