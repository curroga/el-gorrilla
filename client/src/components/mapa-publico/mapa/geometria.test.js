import { expect, it } from 'vitest'
import { areaLibre, calleCercana, muestrear, puntoMedio, recortar } from './geometria'

it('el punto medio va por longitud, no por número de vértices', () => {
  // Una esquina: 3 partes hacia el norte y 1 hacia el este, medidas en el suelo.
  const k = Math.cos(37 * Math.PI / 180)
  const [lat, lng] = puntoMedio([[37, -5], [37.0001, -5], [37.003, -5], [37.003, -5 + 0.001 / k]])
  expect(lat).toBeCloseTo(37.002, 6)
  expect(lng).toBeCloseTo(-5, 6)
})

it('un trazado de longitud cero se queda en su punto', () => {
  expect(puntoMedio([[37, -5], [37, -5]])).toEqual([37, -5])
  expect(muestrear([[4, 4], [4, 4]], 10)).toEqual([[4, 4]])
  expect(recortar([[4, 4], [4, 4]], 7)).toEqual([[4, 4], [4, 4]])
})

it('el corte quita los mismos píxeles en cada extremo y conserva los vértices de en medio', () => {
  expect(recortar([[0, 0], [100, 0], [100, 100]], 25)).toEqual([[25, 0], [100, 0], [100, 75]])
})

it('el corte nunca se come una calle corta', () => {
  expect(recortar([[0, 0], [10, 0]], 7)).toEqual([[2, 0], [8, 0]])
})

it('las muestras se reparten por igual y siempre incluyen los extremos y el centro', () => {
  expect(muestrear([[0, 0], [30, 0]], 10)).toEqual([[0, 0], [7.5, 0], [15, 0], [22.5, 0], [30, 0]])
})

it('elige el trazo más cercano dentro de 22 px y ninguno más allá', () => {
  const trazos = [
    { id: 'a', puntos: [[0, 0], [100, 0]] },
    { id: 'b', puntos: [[0, 30], [100, 30]] }
  ]
  expect(calleCercana([50, 20], trazos)).toBe('b')
  expect(calleCercana([50, 52], trazos)).toBe('b')
  expect(calleCercana([50, 52.1], trazos)).toBeNull()
})

it('el área libre descuenta lo que tapan la hoja o el panel', () => {
  expect(areaLibre({ x: 390, y: 800 }, { top: 70, right: 10, bottom: 300, left: 0 }))
    .toEqual({ x: 0, y: 70, w: 380, h: 430 })
})

it('la última muestra es el final del trazo aunque el redondeo se pase de largo', () => {
  // Con estas longitudes, total * n / n sale mayor que el total acumulado.
  const puntos = [[0, 0], [187, 0], [187, 33.3]]
  expect(muestrear(puntos, 10).at(-1)).toEqual(puntos.at(-1))
})
