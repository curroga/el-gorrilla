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
  renderHook(() => useCambiosPublicos(alCambiar))
  const [fuente] = FakeEventSource.instancias
  fuente.emitir('open')
  expect(alCambiar).not.toHaveBeenCalled()
  fuente.emitir('error')
  expect(alCambiar).not.toHaveBeenCalled()
  fuente.emitir('open')
  expect(alCambiar).toHaveBeenCalledOnce()
  fuente.emitir('open')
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
