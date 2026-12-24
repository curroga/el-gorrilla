import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Browser, DomUtil } from 'leaflet'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MapaCalles from './MapaCalles'

const any3d = Browser.any3d

beforeEach(() => {
  // jsdom no calcula el tamaño del contenedor ni anuncia CSS 3D.
  Browser.any3d = true
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(528)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  Browser.any3d = any3d
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const calle = (id, nombre, posicion, trazado = null) => ({
  id, nombre, posicion, trazado, senal: { frase: 'Sin datos', estado: 'sin-datos' }
})
const boton = (nombre) => screen.getByRole('button', { name: `${nombre}: Sin datos` })
const mapa = () => document.querySelector('.leaflet-container')
// Centro en pantalla de un botón que solo lleva símbolo (44 x 44).
const centro = (nombre) => {
  const { x, y } = DomUtil.getPosition(boton(nombre)).add(DomUtil.getPosition(document.querySelector('.leaflet-map-pane')))
  return [x + 22, y + 22]
}
const horizontal = calle('recta', 'Calle Recta', [37.4, -5.99], [[37.4, -5.992], [37.4, -5.988]])

it('encuadra las tres mejores sin pisar sus símbolos y se pueden elegir', () => {
  const calles = [
    calle('norte', 'Calle Norte', [37.184, -5.79]), calle('oeste', 'Calle Oeste', [37.18, -5.791]),
    calle('este', 'Calle Este', [37.1794, -5.7883]), calle('lejos', 'Calle Lejos', [37.08, -5.79])
  ]
  const alElegir = vi.fn()
  // Como en la portada, el mapa ya está montado y mirando a otro sitio cuando llegan las calles.
  const { rerender } = render(<MapaCalles calles={[]} alElegir={alElegir} />)
  rerender(<MapaCalles calles={calles} alElegir={alElegir} />)

  const puntos = calles.slice(0, 3).map(({ nombre }) => centro(nombre))
  expect(puntos[2][0] - puntos[1][0]).toBeGreaterThan(44)
  for (const [x, y] of puntos) {
    expect(x).toBeGreaterThan(50)
    expect(x).toBeLessThan(340)
    expect(y).toBeGreaterThan(22)
    expect(y).toBeLessThan(506)
  }
  expect(screen.queryByRole('button', { name: /^Calle Lejos/ })).not.toBeInTheDocument()
  fireEvent.click(boton('Calle Oeste'))
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('oeste')
  const credito = screen.getByRole('link', { name: 'OpenStreetMap' })
  expect(credito).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
  expect(credito.closest('.leaflet-control-attribution').textContent).toBe('© OpenStreetMap')
})

it('se puede tocar la calle entera, no el resto del mapa ni los controles', () => {
  const alElegir = vi.fn()
  render(<MapaCalles calles={[horizontal]} alElegir={alElegir} />)
  const [x, y] = centro('Calle Recta')
  fireEvent.click(mapa(), { clientX: x + 80, clientY: y + 40 })
  fireEvent.click(screen.getByRole('button', { name: 'Acercar' }), { clientX: x + 80, clientY: y })
  expect(alElegir).not.toHaveBeenCalled()
  fireEvent.click(mapa(), { clientX: x + 80, clientY: y + 15 })
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('recta')
})

it('tocar un nombre que se borra al elegirlo no elige además la calle pintada de debajo', () => {
  const calles = [horizontal, calle('vecina', 'Calle Vecina', [37.4001, -5.99])]
  const alElegir = vi.fn()
  // Como en el móvil: la elegida pierde su nombre, y el navegador repinta antes de que Leaflet oiga el mismo clic.
  function Portada() {
    const [elegida, setElegida] = useState(null)
    return <MapaCalles calles={calles} elegida={elegida} nombradas={['vecina']} nombrarElegida={false}
      alElegir={(id) => {
        alElegir(id)
        flushSync(() => setElegida(id))
      }} />
  }
  render(<Portada />)
  const [x, y] = centro('Calle Recta')
  const nombre = boton('Calle Vecina').querySelector('span')
  fireEvent.click(nombre, { clientX: x + 80, clientY: y, detail: 1 })
  expect(nombre).not.toBeInTheDocument()
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('vecina')
})

it('el cursor de mano sale sobre la calle pintada, no sobre los controles', () => {
  render(<MapaCalles calles={[horizontal]} alElegir={vi.fn()} />)
  const [x, y] = centro('Calle Recta')
  fireEvent.mouseMove(mapa(), { clientX: x + 80, clientY: y + 15 })
  expect(mapa()).toHaveClass('mapa-sobre-calle')
  fireEvent.mouseMove(screen.getByRole('button', { name: 'Acercar' }), { clientX: x + 80, clientY: y })
  expect(mapa()).not.toHaveClass('mapa-sobre-calle')
})

it('solo llevan nombre las nombradas; el nombre del servidor entra como texto', () => {
  const rara = { ...horizontal, nombre: '<img src=x>' }
  const calles = [rara, calle('otra', 'Calle Otra', [37.402, -5.99])]
  const { rerender } = render(<MapaCalles calles={calles} nombradas={['recta']} alElegir={vi.fn()} />)
  expect(boton('<img src=x>')).toHaveTextContent('<img src=x>')
  expect(boton('Calle Otra')).toHaveTextContent('')
  rerender(<MapaCalles calles={calles} nombradas={['recta']} elegida="recta" nombrarElegida={false} alElegir={vi.fn()} />)
  expect(boton('<img src=x>')).toHaveTextContent('')
  expect(boton('<img src=x>')).toHaveAttribute('aria-pressed', 'true')
  expect(boton('Calle Otra')).toHaveAttribute('aria-pressed', 'false')
})

it('centra la elegida en el área que dejan libre la hoja o el panel', () => {
  const calles = [horizontal, calle('otra', 'Calle Otra', [37.402, -5.99])]
  const margen = { top: 60, right: 10, bottom: 200, left: 40 }
  const props = { calles, margen, nombrarElegida: false, alElegir: vi.fn() }
  const { rerender } = render(<MapaCalles {...props} />)
  rerender(<MapaCalles {...props} elegida="recta" />)
  const [x, y] = centro('Calle Recta')
  expect(Math.abs(x - 210)).toBeLessThanOrEqual(1)
  expect(Math.abs(y - 194)).toBeLessThanOrEqual(1)
})

it('acercado del todo, el plano de fondo sigue ahí', async () => {
  render(<MapaCalles calles={[horizontal]} alElegir={vi.fn()} />)
  // Leaflet descarta las pulsaciones que llegan durante su animación: se repiten hasta el tope.
  await waitFor(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }))
    expect(document.querySelector('.leaflet-tile[src*="/19/"]')).toBeInTheDocument()
  }, { timeout: 3000 })
})

it('un refresco en vivo no mueve la cámara, tampoco con una calle elegida', async () => {
  const calles = [horizontal, calle('otra', 'Calle Otra', [37.402, -5.99])]
  const { rerender } = render(<MapaCalles calles={calles} alElegir={vi.fn()} />)
  const inicial = centro('Calle Recta')
  const otras = [calle('nueva', 'Calle Nueva', [37.41, -5.98]), ...calles]
  rerender(<MapaCalles calles={otras} alElegir={vi.fn()} />)
  expect(centro('Calle Recta')).toEqual(inicial)
  rerender(<MapaCalles calles={otras} elegida="recta" nombrarElegida={false} alElegir={vi.fn()} />)
  const [x, y] = centro('Calle Recta')
  // La flecha derecha desplaza el mapa 80 px: es la vista que ha elegido la persona.
  fireEvent.focus(mapa())
  fireEvent.keyDown(mapa(), { keyCode: 39 })
  const movida = [x - 80, y]
  await waitFor(() => expect(centro('Calle Recta')).toEqual(movida))
  rerender(<MapaCalles calles={[...otras]} elegida="recta" nombrarElegida={false} alElegir={vi.fn()} />)
  expect(centro('Calle Recta')).toEqual(movida)
})

it('arrastrar el mapa desde un símbolo no elige su calle; un clic después, sí', () => {
  const alElegir = vi.fn()
  render(<MapaCalles calles={[horizontal]} alElegir={alElegir} />)
  const simbolo = boton('Calle Recta')
  fireEvent.mouseDown(simbolo, { button: 0, which: 1, clientX: 100, clientY: 100 })
  fireEvent.mouseMove(simbolo, { clientX: 160, clientY: 130 })
  fireEvent.mouseUp(simbolo, { clientX: 160, clientY: 130 })
  fireEvent.click(simbolo, { detail: 1 })
  expect(alElegir).not.toHaveBeenCalled()
  fireEvent.mouseDown(simbolo, { button: 0, which: 1, clientX: 100, clientY: 100 })
  fireEvent.mouseUp(simbolo, { clientX: 100, clientY: 100 })
  fireEvent.click(simbolo, { detail: 1 })
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('recta')
})

it('una calle sin trazado que no cabe queda como un punto que también se puede tocar', () => {
  const alElegir = vi.fn()
  const juntas = [calle('una', 'Calle Una', [37.4, -5.99]), calle('dos', 'Calle Dos', [37.4, -5.99])]
  render(<MapaCalles calles={juntas} alElegir={alElegir} />)
  expect(boton('Calle Una')).not.toHaveClass('mapa-pin-punto')
  expect(boton('Calle Dos')).toHaveClass('mapa-pin-punto')
  fireEvent.click(boton('Calle Dos'))
  expect(alElegir).toHaveBeenCalledExactlyOnceWith('dos')
})

it('cambiar lo que tapa el mapa no deshace la vista de la persona; solo la mueve el alto de la ficha', async () => {
  const props = { calles: [horizontal], nombrarElegida: false, alElegir: vi.fn() }
  const margen = { top: 60, right: 8, bottom: 270, left: 8 }
  const { rerender } = render(<MapaCalles {...props} margen={margen} />)
  const mover = async () => {
    const [x, y] = centro('Calle Recta')
    fireEvent.focus(mapa())
    fireEvent.keyDown(mapa(), { keyCode: 39 })
    await waitFor(() => expect(centro('Calle Recta')).toEqual([x - 80, y]))
    return [x - 80, y]
  }
  let vista = await mover()
  rerender(<MapaCalles {...props} margen={{ ...margen, bottom: 330 }} />)
  expect(centro('Calle Recta')).toEqual(vista)

  rerender(<MapaCalles {...props} margen={margen} elegida="recta" />)
  vista = await mover()
  rerender(<MapaCalles {...props} margen={{ ...margen, top: 120 }} elegida="recta" />)
  expect(centro('Calle Recta')).toEqual(vista)
  rerender(<MapaCalles {...props} margen={{ ...margen, bottom: 200 }} elegida="recta" />)
  await waitFor(() => expect(Math.abs(centro('Calle Recta')[0] - 195)).toBeLessThanOrEqual(1))
})

it('una pantalla casi tapada no rompe el encuadre', () => {
  render(<MapaCalles calles={[horizontal]} margen={{ top: 200, right: 8, bottom: 320, left: 8 }} alElegir={vi.fn()} />)
  expect(document.querySelector('.leaflet-tile').src).toMatch(/\/1\d\/\d+\/\d+\.png$/)
  expect(document.querySelector('.leaflet-map-pane').style.transform).not.toContain('NaN')
})

it('con los controles en fila, la elegida se centra a su lado y no debajo', () => {
  // 320x568 con una ficha: quedan unos 100 px y los tres botones ocupan la mitad derecha.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const i = this.closest('.mapa-controles') && this.matches('button') ? [...this.parentElement.children].indexOf(this) : -1
    return i < 0 ? new DOMRect(0, 0, 0, 0) : new DOMRect(264 - 52 * i, 80, 44, 44)
  })
  const props = { calles: [horizontal], nombrarElegida: false, alElegir: vi.fn(), alUbicar: vi.fn() }
  render(<MapaCalles {...props} margen={{ top: 72, right: 8, bottom: 354, left: 8 }} elegida="recta" />)
  // A medio camino entre el margen izquierdo (8) y el primer botón (160).
  expect(Math.abs(centro('Calle Recta')[0] - 84)).toBeLessThanOrEqual(1)
})

it('un aviso sobre el mapa del escritorio no tapa la elegida, y al cerrarlo la vista no salta', () => {
  const props = { calles: [horizontal], elegida: 'recta', nombrarElegida: false, panel: true, alElegir: vi.fn() }
  const margen = { top: 12, right: 12, bottom: 12, left: 12 }
  const { rerender } = render(<MapaCalles {...props} margen={margen} />)
  expect(Math.abs(centro('Calle Recta')[1] - 264)).toBeLessThanOrEqual(1)
  rerender(<MapaCalles {...props} margen={{ ...margen, aviso: 172 }} />)
  const apartada = centro('Calle Recta')
  expect(Math.abs(apartada[1] - 184)).toBeLessThanOrEqual(1)
  rerender(<MapaCalles {...props} margen={{ ...margen, aviso: 0 }} />)
  expect(centro('Calle Recta')).toEqual(apartada)
})

it('al cruzar el corte de ancho, lo que se veía en el centro sigue en el centro', async () => {
  const props = { calles: [horizontal], elegida: 'recta', nombrarElegida: false, alElegir: vi.fn() }
  const movil = { top: 60, right: 8, bottom: 300, left: 8 }
  const { rerender } = render(<MapaCalles {...props} margen={movil} />)
  const [x, y] = centro('Calle Recta')
  fireEvent.focus(mapa())
  fireEvent.keyDown(mapa(), { keyCode: 39 })
  await waitFor(() => expect(centro('Calle Recta')).toEqual([x - 80, y]))
  const zoom = () => document.querySelector('.leaflet-tile').src.match(/org\/(\d+)/)[1]
  const antes = zoom()
  const desviada = ([cx, cy]) => {
    const [px, py] = centro('Calle Recta')
    expect(Math.abs(px - cx + 80)).toBeLessThanOrEqual(1)
    expect(Math.abs(py - cy)).toBeLessThanOrEqual(1)
  }

  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(704)
  rerender(<MapaCalles {...props} panel margen={{ top: 12, right: 68, bottom: 12, left: 12 }} />)
  desviada([422, 352])
  rerender(<MapaCalles {...props} panel margen={{ top: 12, right: 68, bottom: 12, left: 12, aviso: 112 }} />)
  desviada([422, 302])

  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(528)
  // El alto de la hoja llega un render después que el ancho.
  rerender(<MapaCalles {...props} margen={{ ...movil, bottom: 12 }} />)
  rerender(<MapaCalles {...props} margen={movil} />)
  desviada([195, 144])
  expect(zoom()).toBe(antes)
})
