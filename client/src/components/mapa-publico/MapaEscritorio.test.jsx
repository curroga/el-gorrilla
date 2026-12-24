import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { authAnonimo, crearAuthContext, render } from '../../test/utils'
import privado from '../../services/config.service'
import AppShell from '../shell/AppShell'
import Mapa from '../../pages/Mapa'

const calle = (_id, name, disponibilidad, resto) => ({
  _id, name, disponibilidad, historico: null, positionMarker: [37.18, -5.78], ...resto
})
const habitual = (categoria) => ({ nivel: '2', tipo: 'historico', categoria, llegadas: 8 })
const corredera = calle('corredera', 'Calle La Corredera', { nivel: '1', tipo: 'hueco_avisado', minutos: 3 })
const bosco = calle('bosco', 'Calle San Juan Bosco', habitual('normalmente'), { positionMarker: [37.184, -5.785] })
const quintero = calle('quintero', 'Calle Álvarez Quintero', habitual('a_veces'), { positionMarker: [37.176, -5.775] })
const molares = calle('molares', 'Avenida de los Molares', habitual('dificil'), { positionMarker: [37.1845, -5.774] })
const altozano = calle('altozano', 'Plaza del Altozano', { nivel: '3' }, { positionMarker: [] })
const todas = [altozano, molares, quintero, bosco, corredera]

// Ventana que se puede ensanchar y estrechar durante la prueba.
let ancha
let oyentes
const cambiarAncho = (valor) => act(() => {
  ancha = valor
  oyentes.forEach((avisar) => avisar())
})

let publico
beforeEach(() => {
  ancha = true
  oyentes = new Set()
  vi.stubGlobal('matchMedia', (media) => ({
    get matches() { return media === '(min-width: 48rem)' && ancha },
    media,
    addEventListener: (_, avisar) => { if (media.includes('min-width')) oyentes.add(avisar) },
    removeEventListener: (_, avisar) => oyentes.delete(avisar)
  }))
  localStorage.clear()
  localStorage.setItem('mapa-aviso-cerrado', '1')
  vi.stubEnv('VITE_ZONA', 'Utrera')
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(704)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
  publico = vi.spyOn(axios, 'get').mockResolvedValue({ data: todas })
  vi.spyOn(privado, 'get').mockResolvedValue({ data: [] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  delete navigator.geolocation
})

const montar = async (opciones) => {
  const vista = render(<AppShell><Mapa /></AppShell>, { authContext: authAnonimo(), ...opciones })
  await act(async () => {})
  return vista
}
const panel = () => screen.getByRole('region', { name: 'Lista y ficha' })
const lista = () => within(panel()).getByRole('list', { name: 'Calles por disponibilidad' })
const nombres = () => within(lista()).getAllByRole('button').map((fila) => fila.querySelector('strong').textContent)
const fila = (nombre) => within(lista()).getByRole('button', { name: new RegExp(`^${nombre}`) })
const mapa = () => screen.getByRole('region', { name: 'Mapa de Utrera' })
const simbolo = (nombre) => within(mapa()).getByRole('button', { name: new RegExp(`^${nombre}`) })
const volver = () => fireEvent.click(within(panel()).getByRole('button', { name: 'Volver a las calles' }))
const elegir = (boton) => {
  boton.focus()
  fireEvent.click(boton)
}

describe('S10: panel del escritorio', () => {
  it('tiene buscador, leyenda, «Lo mejor ahora» y todas las calles, sin hoja ni botón de abrir', async () => {
    await montar()
    const piezas = [
      within(panel()).getByRole('searchbox', { name: 'Buscar calle en Utrera' }),
      within(panel()).getByRole('list', { name: 'Posibilidad de encontrar aparcamiento' }),
      within(panel()).getByRole('heading', { level: 2, name: 'Lo mejor ahora' }),
      within(panel()).getByText('5 calles de Utrera, por probabilidad'),
      lista()
    ]
    piezas.slice(1).forEach((pieza, i) =>
      expect(piezas[i].compareDocumentPosition(pieza)).toBe(Node.DOCUMENT_POSITION_FOLLOWING))
    expect(nombres()).toEqual(['Calle La Corredera', 'Calle San Juan Bosco', 'Calle Álvarez Quintero',
      'Avenida de los Molares', 'Plaza del Altozano'])
    for (const li of within(lista()).getAllByRole('listitem')) expect(li).toBeVisible()
    expect(screen.queryByRole('button', { name: /Cambiar tamaño|Ver calles|^Buscar calle/ })).not.toBeInTheDocument()
  })

  it.each([
    ['', todas, '5 calles, por probabilidad'],
    ['', [corredera], '1 calle, por probabilidad'],
    ['Utrera', [corredera], '1 calle de Utrera, por probabilidad']
  ])('con zona «%s» cuenta las calles sin inventar el sitio (%#)', async (zona, data, texto) => {
    vi.stubEnv('VITE_ZONA', zona)
    publico.mockResolvedValue({ data })
    await montar()
    expect(within(panel()).getByText(texto)).toBeVisible()
    if (!zona) expect(document.body).not.toHaveTextContent(/tu barrio|Sevilla|Utrera/i)
  })

  it('con la ubicación conocida ordena también por cercanía y lo dice', async () => {
    let responder
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (bien) => { responder = bien } }, configurable: true
    })
    await montar()
    fireEvent.click(within(mapa()).getByRole('button', { name: 'Mi ubicación' }))
    act(() => responder({ coords: { latitude: 37.18, longitude: -5.78 } }))
    expect(within(panel()).getByText('5 calles de Utrera, por probabilidad y cercanía')).toBeVisible()
    expect(fila('Calle San Juan Bosco')).toHaveTextContent('a 630 m')
  })

  it('elegir en la lista la cambia por la ficha; volver recupera búsqueda, desplazamiento y foco', async () => {
    await montar()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'calle' } })
    panel().scrollTop = 120
    fireEvent.scroll(panel())
    elegir(fila('Calle San Juan Bosco'))
    expect(window.location.search + window.location.hash).toBe('?calle=bosco#ficha')
    const titulo = within(panel()).getByRole('heading', { level: 2, name: 'Calle San Juan Bosco' })
    expect(titulo).toHaveFocus()
    expect(panel().scrollTop).toBe(0)
    expect(within(panel()).getByRole('button', { name: 'Volver a las calles' }).compareDocumentPosition(titulo))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(within(panel()).queryByRole('searchbox')).not.toBeInTheDocument()
    // El navegador recorta el desplazamiento al encoger el contenido, y también lo cuenta.
    fireEvent.scroll(panel())

    volver()
    expect(window.location.search).toBe('')
    expect(screen.getByRole('searchbox')).toHaveValue('calle')
    expect(nombres()).toHaveLength(3)
    expect(panel().scrollTop).toBe(120)
    expect(fila('Calle San Juan Bosco')).toHaveFocus()
  })

  it('S3: al abrir solo llevan nombre las tres mejores; al acercar, también las demás', async () => {
    publico.mockResolvedValue({ data: [corredera, bosco, quintero, molares].map((una, i) => ({
      ...una, positionMarker: [37.18, -5.7815 + i * 0.001]
    })) })
    await montar()
    const conNombre = () => [...mapa().querySelectorAll('.mapa-pin.con-nombre')].map((pin) => pin.textContent).sort()
    expect(conNombre()).toEqual(['Calle La Corredera', 'Calle San Juan Bosco', 'Calle Álvarez Quintero'])
    fireEvent.click(within(mapa()).getByRole('button', { name: 'Acercar' }))
    await waitFor(() => expect(conNombre()).toContain('Avenida de los Molares'))
  })

  it('elegir en el mapa abre la ficha en el panel y volver devuelve el foco al símbolo', async () => {
    await montar()
    elegir(simbolo('Calle La Corredera'))
    expect(within(panel()).getByRole('heading', { name: 'Calle La Corredera' })).toHaveFocus()
    // S3: con sitio de sobra, la elegida también lleva su nombre en el mapa.
    expect(simbolo('Calle La Corredera')).toHaveTextContent('Calle La Corredera')
    volver()
    expect(simbolo('Calle La Corredera')).toHaveFocus()
  })

  it('si lo que abrió la ficha ya no está, el foco vuelve al panel', async () => {
    await montar({ route: '/?calle=altozano#ficha' })
    volver()
    expect(fila('Plaza del Altozano')).toHaveFocus()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'corredera' } })
    act(() => window.history.pushState({}, '', '/?calle=altozano#ficha'))
    act(() => window.dispatchEvent(new PopStateEvent('popstate', { state: {} })))
    volver()
    expect(panel()).toHaveFocus()
  })

  it('la carga, el error y la lista vacía se cuentan en el panel', async () => {
    publico.mockRejectedValueOnce(new Error('sin conexión'))
    render(<AppShell><Mapa /></AppShell>, { authContext: authAnonimo() })
    expect(within(panel()).getByText('Cargando calles…')).toBeVisible()
    expect(await within(panel()).findByRole('alert')).toHaveTextContent('No se han podido cargar las calles.')
    publico.mockResolvedValue({ data: [] })
    fireEvent.click(within(panel()).getByRole('button', { name: 'Reintentar' }))
    expect(await within(panel()).findByText('Todavía no hay calles disponibles.')).toBeVisible()
    expect(within(panel()).queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('S9: el corte se avisa en el panel, también con una ficha, y se va al recuperar la conexión', async () => {
    vi.useFakeTimers({ now: new Date(2026, 5, 15, 12) })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await montar()
    publico.mockRejectedValue(new Error('sin conexión'))
    await act(async () => { await vi.advanceTimersByTimeAsync(9 * 60_000) })
    expect(panel()).toHaveTextContent('Sin conexión · datos de hace 9 min')
    elegir(fila('Calle La Corredera'))
    expect(panel()).toHaveTextContent('Sin conexión · datos de hace 9 min')
    publico.mockResolvedValue({ data: todas })
    fireEvent.click(within(panel()).getByRole('button', { name: 'Reintentar' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.queryByText('Sin conexión')).not.toBeInTheDocument()
  })

  it('«¿Te vas de…?», la bienvenida y los mensajes de ubicación flotan en el mapa y no en el panel', async () => {
    localStorage.clear()
    privado.get.mockImplementation(async (url) => ({ data: url === '/car' ? [{ _id: 'ibiza', modelo: 'Ibiza' }]
      : [{ _id: 'corredera', coches: ['ibiza'] }] }))
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, mal) => mal({ code: 1 }) }, configurable: true
    })
    await montar({ authContext: crearAuthContext() })
    fireEvent.click(within(mapa()).getByRole('button', { name: 'Mi ubicación' }))
    for (const aviso of [
      screen.getByRole('region', { name: '¿Te vas de Calle La Corredera?' }),
      screen.getByRole('complementary', { name: 'Qué es El Gorrilla' }),
      screen.getByText(/^No tenemos permiso/)
    ]) {
      expect(aviso).toBeVisible()
      expect(panel()).not.toContainElement(aviso)
    }
  })
})

describe('S10: cruzar el corte de ancho', () => {
  it('la rueda acerca el mapa solo con el panel; en el móvil deja pasar el desplazamiento', async () => {
    const niveles = () => [...document.querySelectorAll('.leaflet-tile')].map(({ src }) => Number(src.match(/org\/(\d+)/)[1]))
    // Leaflet anula el gesto cuando lo usa: `false` es que la página ya no lo recibe.
    const girar = () => fireEvent.wheel(document.querySelector('.leaflet-container'), { deltaY: -400, clientX: 450, clientY: 350 })
    ancha = false
    await montar()
    const inicial = Math.max(...niveles())
    expect(girar()).toBe(true)

    cambiarAncho(true)
    expect(girar()).toBe(false)
    await waitFor(() => expect(Math.max(...niveles())).toBeGreaterThan(inicial))

    cambiarAncho(false)
    const acercado = Math.max(...niveles())
    expect(girar()).toBe(true)
    // Leaflet espera 40 ms antes de acercar.
    await act(() => new Promise((seguir) => { setTimeout(seguir, 80) }))
    expect(Math.max(...niveles())).toBe(acercado)
  })

  it('conserva la calle elegida y la búsqueda; el nombre en el mapa sigue al ancho', async () => {
    await montar()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'corr' } })
    elegir(fila('Calle La Corredera'))
    const superficie = mapa()

    cambiarAncho(false)
    expect(screen.queryByRole('region', { name: 'Lista y ficha' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toBeVisible()
    expect(window.location.search).toBe('?calle=corredera')
    // El mismo mapa, no otro que vuelva a empezar.
    expect(mapa()).toBe(superficie)
    expect(simbolo('Calle La Corredera')).toHaveTextContent('')

    cambiarAncho(true)
    expect(mapa()).toBe(superficie)
    expect(simbolo('Calle La Corredera')).toHaveTextContent('Calle La Corredera')
    volver()
    expect(screen.getByRole('searchbox')).toHaveValue('corr')
    expect(nombres()).toEqual(['Calle La Corredera'])
  })
})
