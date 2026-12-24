import { fireEvent } from '@testing-library/react'
import { Browser } from 'leaflet'
import { afterEach, beforeEach, vi } from 'vitest'

export const ANCHO = 390
export const ALTO = 528

// jsdom no calcula el tamaño del contenedor ni anuncia SVG o CSS 3D.
export function simularLeaflet() {
  const { any3d, svg } = Browser
  beforeEach(() => {
    Object.assign(Browser, { any3d: true, svg: true })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(ANCHO)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(ALTO)
  })
  afterEach(() => {
    Object.assign(Browser, { any3d, svg })
    vi.restoreAllMocks()
  })
}

// Toca el mapa a (dx, dy) píxeles de su centro.
export const tocarMapa = (dx = 0, dy = 0) => fireEvent.click(
  document.querySelector('.leaflet-container'), { clientX: ANCHO / 2 + dx, clientY: ALTO / 2 + dy }
)

export function arrastrar(elemento, dx, dy) {
  const raton = (tipo, destino, clientX, clientY) => {
    const evento = new MouseEvent(tipo, { bubbles: true, cancelable: true, clientX, clientY })
    // jsdom no rellena `which`, que es lo que mira Leaflet para reconocer el botón principal.
    Object.defineProperty(evento, 'which', { value: 1 })
    fireEvent(destino, evento)
  }
  raton('mousedown', elemento, 100, 100)
  raton('mousemove', elemento, 100 + dx, 100 + dy)
  raton('mouseup', elemento, 100 + dx, 100 + dy)
}

// Vértices de la línea pintada, en píxeles; null si no hay línea.
export function lineaPintada() {
  const d = document.querySelector('.calles-trazo')?.getAttribute('d')
  return d ? d.match(/-?[\d.]+ -?[\d.]+/g).map((punto) => punto.split(' ').map(Number)) : null
}
