import { expect, it } from 'vitest'
import { metrosHasta, textoDistancia } from './distancia'

// En Utrera un grado de latitud son unos 111,3 km y uno de longitud, el coseno de la latitud.
const LAT = 37.18
const norte = (metros) => LAT + metros / 111_320
const este = (metros) => -5.78 + metros / (111_320 * Math.cos(LAT * Math.PI / 180))
const yo = [LAT, -5.78]

it('mide hasta el punto más cercano del trazado, no hasta sus vértices ni su centro', () => {
  const calle = [[norte(100), este(-500)], [norte(100), este(900)]]
  expect(metrosHasta(yo, calle)).toBeCloseTo(100, 0)
})

it('más allá de un extremo mide hasta ese extremo', () => {
  expect(metrosHasta(yo, [[norte(0), este(300)], [norte(0), este(900)]])).toBeCloseTo(300, 0)
})

it('una calle sin trazado se mide hasta su punto', () => {
  expect(metrosHasta(yo, [[norte(30), este(40)]])).toBeCloseTo(50, 0)
})

it.each([
  [0, 'a 10 m'], [4, 'a 10 m'], [146, 'a 150 m'], [994, 'a 990 m'], [996, 'a 1 km'],
  [1_240, 'a 1,2 km'], [9_960, 'a 10 km'], [312_400, 'a 312 km']
])('%d metros se dicen «%s»', (metros, texto) => {
  expect(textoDistancia(metros)).toBe(texto)
})
