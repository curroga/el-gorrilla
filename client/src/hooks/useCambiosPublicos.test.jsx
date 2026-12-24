import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, renderHook } from '@testing-library/react'
import useCambiosPublicos from './useCambiosPublicos'
import service from '../services/config.service'

const URL_CAMBIOS = `${service.defaults.baseURL}/calle/publico/cambios`

class FakeEventSource {
  static instancias = []
  constructor(url, opciones) {
    this.url = url
    this.opciones = opciones
    this.cerrada = false
    this.oyentes = new Map()
    FakeEventSource.instancias.push(this)
  }
  addEventListener(tipo, oyente) {
    if (!this.oyentes.has(tipo)) this.oyentes.set(tipo, new Set())
    this.oyentes.get(tipo).add(oyente)
  }
  removeEventListener(tipo, oyente) {
    this.oyentes.get(tipo)?.delete(oyente)
  }
  emitir(tipo, data) {
    if (this.cerrada) return
    act(() => this.oyentes.get(tipo)?.forEach((oyente) => oyente(new MessageEvent(tipo, { data }))))
  }
  close() {
    this.cerrada = true
  }
}

function visibilidad(estado) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(estado)
  fireEvent(document, new Event('visibilitychange'))
}

let alCambiar
beforeEach(() => {
  FakeEventSource.instancias = []
  vi.stubGlobal('EventSource', FakeEventSource)
  // Sin variación al azar: cada espera es exactamente la nominal.
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  alCambiar = vi.fn()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('S7: se suscribe a la URL base de la API sin credenciales y avisa en cada cambio', () => {
  renderHook(() => useCambiosPublicos(alCambiar))
  expect(FakeEventSource.instancias).toHaveLength(1)
  const [fuente] = FakeEventSource.instancias
  expect(fuente.url).toBe(URL_CAMBIOS)
  expect(fuente.opciones?.withCredentials ?? false).toBe(false)
  expect(alCambiar).not.toHaveBeenCalled()
  fuente.emitir('cambio', '{}')
  fuente.emitir('cambio', '{}')
  expect(alCambiar).toHaveBeenCalledTimes(2)
})

it('S7: la primera apertura no avisa; reabrir tras un error sí', () => {
  vi.useFakeTimers()
  renderHook(() => useCambiosPublicos(alCambiar))
  const [fuente] = FakeEventSource.instancias
  fuente.emitir('open')
  expect(alCambiar).not.toHaveBeenCalled()
  fuente.emitir('error')
  expect(alCambiar).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(5_000))
  const nueva = FakeEventSource.instancias[1]
  nueva.emitir('open')
  expect(alCambiar).toHaveBeenCalledOnce()
  nueva.emitir('open')
  expect(alCambiar).toHaveBeenCalledOnce()
})

it('S7: avisa al volver a estar visible la pestaña, no al ocultarse', () => {
  renderHook(() => useCambiosPublicos(alCambiar))
  visibilidad('hidden')
  expect(alCambiar).not.toHaveBeenCalled()
  visibilidad('visible')
  expect(alCambiar).toHaveBeenCalledOnce()
})

it('S7: avisa cada 60 s solo mientras la pestaña está visible', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  renderHook(() => useCambiosPublicos(alCambiar))
  act(() => vi.advanceTimersByTime(59_999))
  expect(alCambiar).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1))
  expect(alCambiar).toHaveBeenCalledOnce()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => vi.advanceTimersByTime(120_000))
  expect(alCambiar).toHaveBeenCalledOnce()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  act(() => vi.advanceTimersByTime(60_000))
  expect(alCambiar).toHaveBeenCalledTimes(2)
})

it('S7: usa siempre la última función sin volver a suscribirse', () => {
  const otra = vi.fn()
  const { rerender } = renderHook(({ fn }) => useCambiosPublicos(fn), {
    initialProps: { fn: alCambiar }
  })
  rerender({ fn: otra })
  expect(FakeEventSource.instancias).toHaveLength(1)
  FakeEventSource.instancias[0].emitir('cambio', '{}')
  expect(alCambiar).not.toHaveBeenCalled()
  expect(otra).toHaveBeenCalledOnce()
})

it('S7: al desmontar cierra la conexión, el intervalo y la escucha de visibilidad', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const { unmount } = renderHook(() => useCambiosPublicos(alCambiar))
  const [fuente] = FakeEventSource.instancias
  unmount()
  expect(fuente.cerrada).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  visibilidad('visible')
  act(() => vi.advanceTimersByTime(180_000))
  expect(alCambiar).not.toHaveBeenCalled()
})

it('S7: sin EventSource no falla y mantiene visibilidad e intervalo', () => {
  vi.stubGlobal('EventSource', undefined)
  vi.useFakeTimers()
  const { unmount } = renderHook(() => useCambiosPublicos(alCambiar))
  expect(FakeEventSource.instancias).toHaveLength(0)
  visibilidad('visible')
  act(() => vi.advanceTimersByTime(60_000))
  expect(alCambiar).toHaveBeenCalledTimes(2)
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})

// Un EventSource queda CLOSED (readyState 2) tras un 429 o una respuesta que no es SSE:
// el navegador ya no reintenta por su cuenta.
function cerrar(fuente) {
  fuente.readyState = 2
  fuente.emitir('error')
}

it('S12: si la conexión queda cerrada crea otra tras 5, 10, 20, 40, 60 y 60 s', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  renderHook(() => useCambiosPublicos(alCambiar))
  const esperas = [5_000, 10_000, 20_000, 40_000, 60_000, 60_000]
  for (const [i, espera] of esperas.entries()) {
    const fuente = FakeEventSource.instancias.at(-1)
    cerrar(fuente)
    expect(fuente.cerrada).toBe(true)
    act(() => vi.advanceTimersByTime(espera - 1))
    expect(FakeEventSource.instancias).toHaveLength(i + 1)
    act(() => vi.advanceTimersByTime(1))
    expect(FakeEventSource.instancias).toHaveLength(i + 2)
    expect(FakeEventSource.instancias.at(-1).url).toBe(URL_CAMBIOS)
  }
  expect(alCambiar).not.toHaveBeenCalled()
})

it('S12: cada reapertura con éxito avisa una vez y vuelve a esperar 5 s', () => {
  vi.useFakeTimers()
  renderHook(() => useCambiosPublicos(alCambiar))
  cerrar(FakeEventSource.instancias[0])
  act(() => vi.advanceTimersByTime(5_000))
  cerrar(FakeEventSource.instancias[1])
  act(() => vi.advanceTimersByTime(10_000))
  expect(FakeEventSource.instancias).toHaveLength(3)
  const nueva = FakeEventSource.instancias[2]
  nueva.emitir('open')
  expect(alCambiar).toHaveBeenCalledOnce()
  nueva.emitir('cambio', '{}')
  expect(alCambiar).toHaveBeenCalledTimes(2)
  cerrar(nueva)
  act(() => vi.advanceTimersByTime(4_999))
  expect(FakeEventSource.instancias).toHaveLength(3)
  act(() => vi.advanceTimersByTime(1))
  expect(FakeEventSource.instancias).toHaveLength(4)
  FakeEventSource.instancias[3].emitir('open')
  expect(alCambiar).toHaveBeenCalledTimes(3)
  FakeEventSource.instancias[3].emitir('open')
  expect(alCambiar).toHaveBeenCalledTimes(3)
})

// Sin servidor (conexión rechazada) o tras una caída, el EventSource sigue en
// CONNECTING (readyState 0) y el navegador reintentaría solo cada 3-5 s sin límite.
function fallarConectando(fuente) {
  fuente.readyState = 0
  fuente.emitir('error')
}

it('S12: un error mientras conecta cierra la conexión y reintenta tras 5, 10, 20, 40 y 60 s', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  renderHook(() => useCambiosPublicos(alCambiar))
  for (const [i, espera] of [5_000, 10_000, 20_000, 40_000, 60_000].entries()) {
    const fuente = FakeEventSource.instancias.at(-1)
    fallarConectando(fuente)
    expect(fuente.cerrada).toBe(true)
    act(() => vi.advanceTimersByTime(espera - 1))
    expect(FakeEventSource.instancias).toHaveLength(i + 1)
    act(() => vi.advanceTimersByTime(1))
    expect(FakeEventSource.instancias).toHaveLength(i + 2)
  }
  expect(alCambiar).not.toHaveBeenCalled()
})

it('S12: cada espera varía al azar hasta un 20 % para que los clientes no vuelvan a la vez', () => {
  vi.useFakeTimers()
  renderHook(() => useCambiosPublicos(alCambiar))
  Math.random.mockReturnValue(0)
  fallarConectando(FakeEventSource.instancias[0])
  act(() => vi.advanceTimersByTime(3_999))
  expect(FakeEventSource.instancias).toHaveLength(1)
  act(() => vi.advanceTimersByTime(1))
  expect(FakeEventSource.instancias).toHaveLength(2)
  Math.random.mockReturnValue(0.99999)
  fallarConectando(FakeEventSource.instancias[1])
  act(() => vi.advanceTimersByTime(11_999))
  expect(FakeEventSource.instancias).toHaveLength(2)
  act(() => vi.advanceTimersByTime(1))
  expect(FakeEventSource.instancias).toHaveLength(3)
})

it('S12: al desmontar con una reconexión pendiente cancela el temporizador', () => {
  vi.useFakeTimers()
  const { unmount } = renderHook(() => useCambiosPublicos(alCambiar))
  cerrar(FakeEventSource.instancias[0])
  unmount()
  expect(vi.getTimerCount()).toBe(0)
  act(() => vi.advanceTimersByTime(120_000))
  expect(FakeEventSource.instancias).toHaveLength(1)
})

it('S12: al desmontar tras reconectar cierra la conexión nueva', () => {
  vi.useFakeTimers()
  const { unmount } = renderHook(() => useCambiosPublicos(alCambiar))
  cerrar(FakeEventSource.instancias[0])
  act(() => vi.advanceTimersByTime(5_000))
  const nueva = FakeEventSource.instancias[1]
  unmount()
  expect(nueva.cerrada).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it('S9: un corte breve no se da por perdido; el segundo fallo seguido sí, una vez y con su comienzo', () => {
  vi.useFakeTimers({ now: 1_000_000 })
  const alPerder = vi.fn()
  renderHook(() => useCambiosPublicos(alCambiar, { alPerder }))
  FakeEventSource.instancias[0].emitir('error')
  act(() => vi.advanceTimersByTime(5_000))
  FakeEventSource.instancias[1].emitir('open')
  expect(alPerder).not.toHaveBeenCalled()

  FakeEventSource.instancias[1].emitir('error')
  act(() => vi.advanceTimersByTime(5_000))
  FakeEventSource.instancias[2].emitir('error')
  expect(alPerder).toHaveBeenCalledExactlyOnceWith(1_005_000)
  act(() => vi.advanceTimersByTime(10_000))
  FakeEventSource.instancias[3].emitir('error')
  expect(alPerder).toHaveBeenCalledOnce()
})

it('S9: el navegador avisa de que se queda sin red y de que vuelve', () => {
  vi.useFakeTimers({ now: 1_000_000 })
  const alPerder = vi.fn()
  const { unmount } = renderHook(() => useCambiosPublicos(alCambiar, { alPerder }))
  fireEvent(window, new Event('offline'))
  expect(alPerder).toHaveBeenCalledExactlyOnceWith(1_000_000)
  expect(alCambiar).not.toHaveBeenCalled()
  fireEvent(window, new Event('online'))
  expect(alCambiar).toHaveBeenCalledOnce()
  unmount()
  fireEvent(window, new Event('offline'))
  fireEvent(window, new Event('online'))
  expect(alPerder).toHaveBeenCalledOnce()
  expect(alCambiar).toHaveBeenCalledOnce()
})
