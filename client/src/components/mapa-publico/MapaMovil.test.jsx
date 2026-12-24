import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { authAnonimo, crearAuthContext, render } from '../../test/utils'
import privado from '../../services/config.service'
import AppShell from '../shell/AppShell'
import Mapa from '../../pages/Mapa'

const MINUTO = 60_000
const hueco = (minutos) => ({ nivel: '1', tipo: 'hueco_avisado', minutos })
const historico = (categoria, llegadas = 8) => ({ categoria, llegadas })
const habitual = (categoria) => ({ nivel: '2', tipo: 'historico', ...historico(categoria) })
const calle = (_id, name, disponibilidad, resto) => ({
  _id, name, disponibilidad, historico: null, positionMarker: [37.18, -5.78], ...resto
})
const corredera = calle('corredera', 'Calle La Corredera', hueco(3), { historico: historico('a_veces', 11) })
const bosco = calle('bosco', 'Calle San Juan Bosco', habitual('normalmente'), { historico: historico('normalmente') })
const quintero = calle('quintero', 'Calle Álvarez Quintero', habitual('a_veces'))
const molares = calle('molares', 'Avenida de los Molares', habitual('dificil'))
const altozano = calle('altozano', 'Plaza del Altozano', { nivel: '3' }, { positionMarker: [] })
const todas = [altozano, molares, quintero, bosco, corredera]

let publico
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('mapa-aviso-cerrado', '1')
  vi.stubEnv('VITE_ZONA', 'Utrera')
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(780)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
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
const asa = () => screen.getByRole('button', { name: /^(Cambiar tamaño|Cerrar la ficha)/ })
const hoja = () => asa().closest('.hoja-mapa')
const lista = () => screen.getByRole('list', { name: 'Calles por disponibilidad' })
const nombres = () => within(lista()).getAllByRole('button').map((fila) => fila.querySelector('strong').textContent)
const mapa = () => screen.getByRole('region', { name: 'Mapa de Utrera' })
const fila = (nombre) => within(lista()).getByRole('button', { name: new RegExp(`^${nombre}`) })
const elegir = (nombre) => {
  const boton = fila(nombre)
  boton.focus()
  fireEvent.click(boton)
}

// Arrastra el asa `dy` píxeles (negativo hacia arriba) durante `ms`.
function arrastrar(dy, ms, soltar = true) {
  const dedo = asa()
  const reloj = vi.spyOn(performance, 'now').mockReturnValue(1_000)
  const toque = (y) => ({ clientY: y, pointerId: 1, button: 0, isPrimary: true })
  fireEvent.pointerDown(dedo, toque(500))
  for (let i = 1; i <= 10; i++) {
    reloj.mockReturnValue(1_000 + ms * i / 10)
    fireEvent.pointerMove(dedo, toque(500 + dy * i / 10))
  }
  if (soltar) fireEvent.pointerUp(dedo, toque(500 + dy))
}

describe('S6: hoja con tres paradas', () => {
  it('se abre pequeña con las tres mejores; el asa pasa por las tres paradas', async () => {
    await montar()
    expect(screen.getByRole('heading', { level: 2, name: 'Lo mejor ahora' })).toBeVisible()
    expect(nombres()).toEqual(['Calle La Corredera', 'Calle San Juan Bosco', 'Calle Álvarez Quintero'])
    expect(asa()).toHaveAccessibleName('Cambiar tamaño de la lista (ahora pequeña)')
    expect(asa()).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(asa())
    expect(asa()).toHaveAccessibleName('Cambiar tamaño de la lista (ahora mediana)')
    expect(asa()).toHaveAttribute('aria-expanded', 'true')
    expect(nombres()).toHaveLength(5)
    expect(mapa().closest('[inert]')).toBeNull()

    fireEvent.click(asa())
    expect(asa()).toHaveAccessibleName('Cambiar tamaño de la lista (ahora completa)')
    expect(screen.getByRole('searchbox', { name: 'Buscar calle en Utrera' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'Calles de Utrera' })).toBeVisible()
    expect(within(screen.getByRole('list', { name: 'Posibilidad de encontrar aparcamiento' }))
      .getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Más probable', 'Posible', 'Difícil', 'Sin datos'])
    expect(mapa().closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('banner')).toHaveAttribute('inert')

    fireEvent.click(asa())
    expect(asa()).toHaveAccessibleName('Cambiar tamaño de la lista (ahora pequeña)')
    expect(screen.getByRole('banner')).not.toHaveAttribute('inert')
  })

  it('las flechas la mueven entre paradas y Escape la recoge con el foco en el asa', async () => {
    await montar()
    const pulsar = (key) => fireEvent.keyDown(asa(), { key })
    pulsar('ArrowDown')
    pulsar('ArrowDown')
    expect(asa()).toHaveAccessibleName(/recogida/)
    pulsar('ArrowUp')
    expect(asa()).toHaveAccessibleName(/pequeña/)
    pulsar('ArrowUp')
    expect(asa()).toHaveAccessibleName(/mediana/)
    pulsar('ArrowUp')
    pulsar('ArrowUp')
    expect(asa()).toHaveAccessibleName(/completa/)
    pulsar('ArrowDown')
    expect(asa()).toHaveAccessibleName(/mediana/)
    pulsar('ArrowUp')
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
    expect(asa()).toHaveAccessibleName(/pequeña/)
    expect(asa()).toHaveFocus()
  })

  it('arrastrar sigue al dedo, enseña todas las calles y al soltar va a la parada más cercana', async () => {
    await montar()
    expect(hoja()).toHaveStyle({ height: '272px' })
    arrastrar(-150, 2_000, false)
    expect(hoja()).toHaveStyle({ height: '422px' })
    expect(nombres()).toHaveLength(5)
    fireEvent.pointerUp(asa(), { clientY: 350, pointerId: 1 })
    expect(hoja()).toHaveStyle({ height: '460px' })
    // El navegador envía un clic al soltar: no debe contar como otra pulsación.
    fireEvent.click(asa(), { detail: 1 })
    expect(asa()).toHaveAccessibleName(/mediana/)
    fireEvent.click(asa(), { detail: 0 })
    expect(asa()).toHaveAccessibleName(/completa/)
  })

  it('al bajarla se recoge en una franja que dice de qué va, y tocarla la devuelve', async () => {
    await montar()
    arrastrar(200, 2_000)
    expect(hoja()).toHaveStyle({ height: '84px' })
    expect(asa()).toHaveAccessibleName('Cambiar tamaño de la lista (ahora recogida)')
    expect(screen.queryByRole('heading', { level: 2, name: 'Lo mejor ahora' })).not.toBeInTheDocument()
    const franja = within(hoja()).getByRole('button', { name: /Calle La Corredera.*5 calles/ })

    fireEvent.click(franja)
    expect(hoja()).toHaveStyle({ height: '272px' })
    expect(screen.getByRole('heading', { level: 2, name: 'Lo mejor ahora' })).toBeVisible()
    expect(franja).not.toBeInTheDocument()
    expect(asa()).toHaveFocus()
  })

  it('recogida, tirar más solo cede el aire de debajo; el asa la devuelve', async () => {
    await montar()
    arrastrar(200, 2_000)
    arrastrar(60, 2_000, false)
    expect(parseFloat(hoja().style.height)).toBeGreaterThanOrEqual(84 - 12)
    fireEvent.pointerUp(asa(), { clientY: 560, pointerId: 1 })
    expect(hoja()).toHaveStyle({ height: '84px' })
    fireEvent.click(asa(), { detail: 0 })
    expect(asa()).toHaveAccessibleName(/pequeña/)
  })

  it('una ficha abierta con la hoja recogida la deja recogida al cerrarse', async () => {
    await montar()
    arrastrar(200, 2_000)
    fireEvent.click(within(mapa()).getByRole('button', { name: /^Calle La Corredera/ }))
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista de calles' }))
    expect(asa()).toHaveAccessibleName(/recogida/)
  })

  it('un error o un mensaje no se pueden recoger: quedarían escondidos', async () => {
    publico.mockResolvedValue({ data: [] })
    await montar()
    arrastrar(200, 2_000)
    expect(within(hoja()).getByText('Todavía no hay calles disponibles.')).toBeVisible()
  })

  it('el crédito del mapa acompaña a la hoja mientras se arrastra', async () => {
    await montar()
    const credito = () => hoja().parentElement.style.getPropertyValue('--hoja-alto')
    expect(credito()).toBe('272px')
    arrastrar(-150, 2_000, false)
    expect(credito()).toBe('422px')
    fireEvent.pointerUp(asa(), { clientY: 350, pointerId: 1 })
    expect(credito()).toBe('460px')

    elegir('Calle La Corredera')
    const abierta = parseFloat(credito())
    arrastrar(100, 2_000, false)
    expect(credito()).toBe(`${abierta - 100}px`)
  })

  it('un lanzamiento corto pasa a la parada siguiente', async () => {
    await montar()
    arrastrar(-40, 50)
    expect(asa()).toHaveAccessibleName(/mediana/)
    arrastrar(40, 50)
    expect(asa()).toHaveAccessibleName(/pequeña/)
  })

  it.each([[[], 'Todavía no hay calles disponibles.'], [[corredera], null], [[corredera, bosco], null]])(
    'con menos de tres calles la hoja también vale (%#)', async (data, mensaje) => {
      publico.mockResolvedValue({ data })
      await montar()
      if (mensaje) {
        expect(within(hoja()).getByText(mensaje)).toBeVisible()
        expect(screen.queryByRole('list', { name: 'Calles por disponibilidad' })).not.toBeInTheDocument()
      } else expect(nombres()).toHaveLength(data.length)
    }
  )

  it('la carga, el error y una calle que ya no está se cuentan dentro de la hoja', async () => {
    publico.mockRejectedValueOnce(new Error('sin conexión'))
    render(<AppShell><Mapa /></AppShell>, { authContext: authAnonimo(), route: '/?calle=borrada#ficha' })
    expect(within(hoja()).getByText('Cargando calles…')).toBeVisible()
    expect(await within(hoja()).findByRole('alert')).toHaveTextContent('No se han podido cargar las calles.')
    fireEvent.click(within(hoja()).getByRole('button', { name: 'Reintentar' }))
    expect(await within(hoja()).findByText('Esta calle ya no está disponible.')).toBeVisible()
    expect(nombres()).toHaveLength(3)
  })
})

describe('S6: barra flotante y búsqueda', () => {
  it('«Buscar calle» abre la hoja completa con el foco en el campo; la barra conserva Entrar y el menú', async () => {
    await montar()
    const barra = within(screen.getByRole('banner'))
    expect(barra.getByRole('link', { name: 'El Gorrilla' })).toBeInTheDocument()
    expect(barra.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
    fireEvent.click(barra.getByRole('button', { name: 'Menú' }))
    expect(barra.getByRole('link', { name: 'Crear cuenta' })).toBeVisible()
    fireEvent.click(barra.getByRole('button', { name: 'Buscar calle en Utrera' }))
    expect(asa()).toHaveAccessibleName(/completa/)
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })

  it('sin zona configurada no nombra ningún sitio', async () => {
    vi.stubEnv('VITE_ZONA', '')
    await montar()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar calle' }))
    expect(screen.getByRole('searchbox', { name: 'Buscar calle' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'Calles' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Mapa de calles' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/tu barrio|Sevilla|Utrera/i)
  })

  it('buscar desde una ficha la cierra', async () => {
    await montar()
    elegir('Calle La Corredera')
    fireEvent.click(screen.getByRole('button', { name: 'Buscar calle en Utrera' }))
    expect(window.location.search).toBe('')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(nombres()).toHaveLength(5)
  })

  it('la búsqueda no distingue tildes ni mayúsculas y dice cuándo no hay ninguna', async () => {
    await montar()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar calle en Utrera' }))
    const buscar = screen.getByRole('searchbox')
    fireEvent.change(buscar, { target: { value: ' ALVAREZ ' } })
    expect(nombres()).toEqual(['Calle Álvarez Quintero'])
    fireEvent.change(buscar, { target: { value: 'móláres' } })
    expect(nombres()).toEqual(['Avenida de los Molares'])
    fireEvent.change(buscar, { target: { value: 'zzz' } })
    expect(screen.getByText('No hay calles que coincidan. Prueba con otro nombre.')).toBeVisible()
  })
})

describe('S7: ficha', () => {
  it('sigue el orden del diseño: rótulo, estado, acciones, procedencia y pregunta', async () => {
    await montar()
    elegir('Calle La Corredera')
    const ficha = screen.getByRole('region', { name: 'Calle La Corredera' })
    expect(within(ficha).getByRole('heading', { level: 2 })).toHaveFocus()
    const texto = ficha.textContent
    const lugares = ['La Corredera', 'Hueco avisado hace 3 min', 'Más probable', 'Aparcar aquí', 'Cómo llegar',
      'De dónde sale el dato', 'Ahora: Avisado por un vecino',
      'A esta hora: A veces hay sitio · basado en 11 llegadas', '¿Había sitio?', 'Sí, había', 'No había']
      .map((trozo) => texto.indexOf(trozo))
    expect(lugares).toEqual([...lugares].sort((a, b) => a - b))
    expect(lugares[0]).toBeGreaterThanOrEqual(0)
    expect(texto).not.toMatch(/a \d+ k?m/)
  })

  it.each([
    ['Calle San Juan Bosco', ['Ahora: nadie ha avisado hace poco', 'A esta hora: Normalmente hay sitio a esta hora · basado en 8 llegadas']],
    ['Plaza del Altozano', ['Nadie ha avisado todavía']]
  ])('%s explica de dónde sale el dato sin aviso reciente', async (nombre, fuentes) => {
    await montar()
    fireEvent.click(asa())
    elegir(nombre)
    expect(within(screen.getByRole('list', { name: 'De dónde sale el dato' })).getAllByRole('listitem')
      .map((item) => item.textContent)).toEqual(fuentes)
    expect(screen.queryByText('¿Había sitio?')).not.toBeInTheDocument()
  })

  it('«Cómo llegar» abre las indicaciones hasta la calle; sin posición no aparece', async () => {
    await montar()
    elegir('Calle La Corredera')
    const enlace = screen.getByRole('link', { name: 'Cómo llegar' })
    expect(enlace).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=37.18,-5.78')
    expect(enlace).toHaveAttribute('target', '_blank')
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer')
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista de calles' }))
    fireEvent.click(asa())
    elegir('Plaza del Altozano')
    expect(screen.queryByRole('link', { name: 'Cómo llegar' })).not.toBeInTheDocument()
  })

  it('a quien responde sin cuenta se le habla de responder, no de aparcar', async () => {
    await montar()
    elegir('Calle La Corredera')
    screen.getByRole('button', { name: 'Sí, había' }).focus()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, había' }))
    expect(screen.getByRole('dialog', { name: 'Para responder necesitas una cuenta' })).toBeVisible()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    // Escape cierra solo el diálogo.
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sí, había' })).toHaveFocus()
  })

  it('se cierra al bajarla y con Escape, y devuelve el foco a la fila que la abrió', async () => {
    await montar()
    fireEvent.click(asa())
    elegir('Avenida de los Molares')
    expect(window.location.search + window.location.hash).toBe('?calle=molares#ficha')
    arrastrar(120, 60)
    expect(window.location.search).toBe('')
    expect(fila('Avenida de los Molares')).toHaveFocus()
    // La lista vuelve a la parada que tenía.
    expect(asa()).toHaveAccessibleName(/mediana/)

    elegir('Calle La Corredera')
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(fila('Calle La Corredera')).toHaveFocus()
  })

  it('abierta desde el mapa, el foco vuelve a su símbolo', async () => {
    publico.mockResolvedValue({ data: [corredera] })
    await montar()
    const simbolo = within(mapa()).getByRole('button', { name: /^Calle La Corredera/ })
    fireEvent.click(simbolo)
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista de calles' }))
    expect(simbolo).toHaveFocus()
  })

  it('el botón atrás del navegador la cierra sin perder el foco', async () => {
    await montar()
    elegir('Calle La Corredera')
    act(() => window.history.back())
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Lo mejor ahora' })).toBeVisible())
    expect(fila('Calle La Corredera')).toHaveFocus()
  })


  // Alto de la ficha en jsdom, que no calcula ninguno: `todo` hasta el final y `acciones` hasta los botones.
  function medirFicha(alto) {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () {
      return this.matches('.hoja-mapa-contenido') ? alto.todo : this.matches('.hoja-mapa-cabeza') ? 44 : 0
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      return new DOMRect(0, 0, 0, this.matches('.mapa-acciones') ? alto.acciones : 0)
    })
    document.querySelector('.hoja-mapa-contenido').style.paddingBottom = '12px'
  }

  it('si la ficha completa encoge y ya no llena la pantalla, el mapa y la barra vuelven a responder', async () => {
    const alto = { todo: 700, acciones: 200 }
    await montar()
    medirFicha(alto)
    elegir('Calle La Corredera')
    fireEvent.click(asa())
    expect(hoja()).toHaveStyle({ height: '780px' })
    expect(mapa().closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('banner')).toHaveAttribute('inert')

    // El aviso caduca en otra lectura y la pregunta desaparece: la ficha es más corta.
    alto.todo = 300
    fireEvent(document, new Event('visibilitychange'))
    await act(async () => {})
    expect(hoja()).toHaveStyle({ height: '344px' })
    expect(mapa().closest('[inert]')).toBeNull()
    expect(screen.getByRole('banner')).not.toHaveAttribute('inert')
  })

  it('en un móvil apaisado la ficha se abre hasta sus botones y se puede abrir entera', async () => {
    HTMLElement.prototype.__lookupGetter__('clientHeight').mockReturnValue(236)
    await montar()
    medirFicha({ todo: 380, acciones: 101 })
    elegir('Calle La Corredera')
    expect(hoja()).toHaveStyle({ height: '157px' })
    fireEvent.click(asa())
    expect(hoja()).toHaveStyle({ height: '236px' })
  })

  it('Escape con el menú abierto y el foco en el buscador no cierra la ficha', async () => {
    await montar()
    elegir('Calle La Corredera')
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const buscar = screen.getByRole('button', { name: 'Buscar calle en Utrera' })
    buscar.focus()
    fireEvent.keyDown(buscar, { key: 'Escape' })
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toBeVisible()
    // Desde el propio menú, lo cierra a él.
    screen.getByRole('link', { name: 'Crear cuenta' }).focus()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Menú' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toBeVisible()
  })

  it('Escape en el selector de coche lo cancela sin cerrar la ficha', async () => {
    await montar({ authContext: crearAuthContext() })
    elegir('Calle La Corredera')
    fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
    fireEvent.keyDown(await screen.findByText('No tienes coches registrados.'), { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Aparcar aquí' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Calle La Corredera' })).toHaveFocus()
  })
})

describe('S8: mi ubicación', () => {
  let responder
  let getCurrentPosition
  beforeEach(() => {
    getCurrentPosition = vi.fn((bien, mal) => { responder = { bien, mal } })
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
  })
  const enPosicion = (latitude, longitude) => act(() => responder.bien({ coords: { latitude, longitude } }))
  const pulsar = () => fireEvent.click(within(mapa()).getByRole('button', { name: 'Mi ubicación' }))
  const cerca = calle('cerca', 'Calle Zacatín', habitual('normalmente'), { positionMarker: [37.1701, -5.78] })
  const distancia = (nombre) => fila(nombre).querySelector('.mapa-distancia')?.textContent

  it('solo al pulsar pide permiso; luego muestra distancias, ordena por cercanía y pinta el punto', async () => {
    publico.mockResolvedValue({ data: [bosco, cerca, altozano] })
    await montar()
    expect(getCurrentPosition).not.toHaveBeenCalled()
    expect(nombres()).toEqual(['Calle San Juan Bosco', 'Calle Zacatín', 'Plaza del Altozano'])
    expect(document.querySelector('.mapa-distancia')).toBeNull()
    const antes = { ...localStorage }

    pulsar()
    enPosicion(37.17, -5.78)
    expect(nombres()).toEqual(['Calle Zacatín', 'Calle San Juan Bosco', 'Plaza del Altozano'])
    expect(distancia('Calle Zacatín')).toBe('a 10 m')
    expect(distancia('Calle San Juan Bosco')).toBe('a 1,1 km')
    expect(distancia('Plaza del Altozano')).toBeUndefined()
    expect(within(mapa()).getByRole('img', { name: 'Tu ubicación' })).toHaveAttribute('data-obstaculo')

    elegir('Calle San Juan Bosco')
    expect(screen.getByText('a 1,1 km · Más probable')).toBeVisible()
    // Solo vive en memoria: ni almacenamiento, ni URL, ni peticiones.
    expect({ ...localStorage }).toEqual(antes)
    expect(window.location.href).not.toMatch(/37[.,]17/)
    expect(JSON.stringify(publico.mock.calls)).not.toContain('37.17')
    expect(getCurrentPosition).toHaveBeenCalledOnce()
  })

  it.each([
    [1, 'No tenemos permiso para ver dónde estás. Puedes darlo en los ajustes del navegador.'],
    [3, 'No hemos podido saber dónde estás. Prueba otra vez en un momento.']
  ])('un fallo %d se explica con calma y la app sigue', async (code, mensaje) => {
    await montar()
    pulsar()
    act(() => responder.mal({ code }))
    expect(screen.getByText(mensaje)).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(nombres()).toHaveLength(3)
    expect(document.querySelector('.mapa-distancia')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }))
    expect(screen.queryByText(mensaje)).not.toBeInTheDocument()
  })

  it('a más de 5 km de todas las calles lo dice y no mueve el mapa hasta allí', async () => {
    await montar()
    const vista = () => document.querySelector('.leaflet-map-pane').style.transform
      + document.querySelector('.leaflet-tile')?.src
    const antes = vista()
    pulsar()
    enPosicion(40.41, -3.7)
    expect(screen.getByText('No hay ninguna calle cerca de ti.')).toBeVisible()
    expect(vista()).toBe(antes)
  })
})

describe('S9: datos sin refrescar', () => {
  const T0 = new Date(2026, 5, 15, 12).getTime()
  const avanzar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const aviso = () => document.querySelector('.mapa-sin-conexion')
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  })

  it('tras una lectura fallida lo dice, cuenta los minutos solo y desaparece al leer bien', async () => {
    await montar()
    expect(aviso()).toBeNull()
    publico.mockRejectedValue(new Error('sin conexión'))
    await avanzar(MINUTO)
    expect(aviso()).toHaveTextContent('Sin conexión · datos de hace 1 min')
    expect(fila('Calle La Corredera')).toHaveTextContent('Hueco avisado hace 4 min')
    await avanzar(8 * MINUTO)
    expect(aviso()).toHaveTextContent('datos de hace 9 min')

    fireEvent.click(within(aviso()).getByRole('button', { name: 'Reintentar' }))
    await avanzar(0)
    expect(aviso()).toHaveTextContent('datos de hace 9 min')
    publico.mockResolvedValue({ data: todas })
    const reintentar = within(aviso()).getByRole('button', { name: 'Reintentar' })
    reintentar.focus()
    fireEvent.click(reintentar)
    await avanzar(0)
    expect(aviso()).toBeNull()
    expect(screen.getByText('Conexión recuperada. Datos al día.')).toBeInTheDocument()
    expect(asa()).toHaveFocus()
    expect(fila('Calle La Corredera')).toHaveTextContent('Hueco avisado hace 3 min')
  })

  it('sin red lo dice enseguida; al volver la red lee sola', async () => {
    await montar()
    publico.mockRejectedValueOnce(new Error('sin red'))
    fireEvent(window, new Event('offline'))
    await avanzar(0)
    expect(aviso()).toHaveTextContent('Sin conexión · datos de hace un momento')
    fireEvent(window, new Event('online'))
    await avanzar(0)
    expect(aviso()).toBeNull()
  })

  // Un canal en vivo que nunca abre: un 429 o un proxy que corta los eventos.
  function sinCanal() {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    vi.stubGlobal('EventSource', class {
      constructor() { this.fallo = setTimeout(() => this.alFallar?.(), 10) }
      addEventListener(tipo, oyente) { if (tipo === 'error') this.alFallar = () => act(oyente) }
      close() { clearTimeout(this.fallo) }
    })
  }

  it('perder solo el canal en vivo no es estar sin conexión: se comprueba con una lectura', async () => {
    sinCanal()
    await montar()
    expect(publico).toHaveBeenCalledTimes(1)
    await avanzar(6_000)
    expect(publico).toHaveBeenCalledTimes(2)
    expect(aviso()).toBeNull()
    // Los siguientes fallos del mismo corte no leen más: ya se relee cada minuto.
    await avanzar(30_000)
    expect(publico).toHaveBeenCalledTimes(2)
    expect(aviso()).toBeNull()
  })

  it('con el servidor caído el aviso sale en cuanto falla esa lectura', async () => {
    sinCanal()
    await montar()
    publico.mockRejectedValue(new Error('caído'))
    await avanzar(6_000)
    expect(aviso()).toHaveTextContent('Sin conexión · datos de hace un momento')
  })

  it('si esa lectura se queda colgada, el aviso no la espera más de unos segundos', async () => {
    sinCanal()
    await montar()
    publico.mockReturnValue(new Promise(() => {}))
    await avanzar(6_000)
    expect(aviso()).toBeNull()
    await avanzar(8_000)
    expect(aviso()).toHaveTextContent('Sin conexión')
  })

  it('un aviso caducado deja de contar: cambia el orden, la ficha lo explica y no pregunta', async () => {
    await montar()
    expect(nombres()[0]).toBe('Calle La Corredera')
    publico.mockRejectedValue(new Error('sin conexión'))
    elegir('Calle La Corredera')
    await avanzar(11 * MINUTO)
    expect(screen.getByText('Hueco avisado hace 14 min')).toBeVisible()
    expect(screen.getByText('¿Había sitio?')).toBeVisible()
    await avanzar(MINUTO)
    expect(screen.getByText('El aviso de un vecino ya ha caducado')).toBeVisible()
    expect(screen.getByText('A veces hay sitio')).toBeVisible()
    expect(screen.queryByText('¿Había sitio?')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista de calles' }))
    expect(nombres()).toEqual(['Calle San Juan Bosco', 'Calle Álvarez Quintero', 'Calle La Corredera'])
  })
})
