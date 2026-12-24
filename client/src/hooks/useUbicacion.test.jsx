import { afterEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import useUbicacion from './useUbicacion'

let responder
const getCurrentPosition = vi.fn((bien, mal) => { responder = { bien, mal } })
const conGeolocalizacion = (valor) =>
  Object.defineProperty(navigator, 'geolocation', { value: valor, configurable: true })
const leida = (latitude, longitude) => act(() => responder.bien({ coords: { latitude, longitude } }))
const fallida = (code) => act(() => responder.mal({ code }))

afterEach(() => {
  getCurrentPosition.mockClear()
  delete navigator.geolocation
})

function montar() {
  conGeolocalizacion({ getCurrentPosition })
  return renderHook(() => useUbicacion())
}

it('S8: no pide nada hasta que se pulsa, y cada pulsación es una sola lectura', () => {
  const { result } = montar()
  expect(getCurrentPosition).not.toHaveBeenCalled()
  act(() => result.current.pedir())
  expect(result.current.estado).toBe('pidiendo')
  act(() => result.current.pedir())
  expect(getCurrentPosition).toHaveBeenCalledOnce()
  leida(37.18, -5.78)
  expect(result.current).toMatchObject({ estado: 'lista', posicion: [37.18, -5.78] })
  act(() => result.current.pedir())
  expect(getCurrentPosition).toHaveBeenCalledTimes(2)
  leida(37.19, -5.78)
  expect(result.current.posicion).toEqual([37.19, -5.78])
})

it('S8: un permiso denegado olvida la posición; un fallo pasajero conserva la última', () => {
  const { result } = montar()
  act(() => result.current.pedir())
  leida(37.18, -5.78)
  for (const code of [2, 3]) {
    act(() => result.current.pedir())
    fallida(code)
    expect(result.current).toMatchObject({ estado: 'fallida', posicion: [37.18, -5.78] })
  }
  act(() => result.current.pedir())
  fallida(1)
  expect(result.current).toMatchObject({ estado: 'denegada', posicion: null })
})

it('S8: sin geolocalización en el navegador lo dice sin romperse', () => {
  conGeolocalizacion(undefined)
  const { result } = renderHook(() => useUbicacion())
  act(() => result.current.pedir())
  expect(result.current).toMatchObject({ estado: 'fallida', posicion: null })
})

it('S8: una respuesta que llega tras salir del mapa se ignora', () => {
  const { result, unmount } = montar()
  act(() => result.current.pedir())
  unmount()
  leida(37.18, -5.78)
  expect(result.current.posicion).toBeNull()
})
