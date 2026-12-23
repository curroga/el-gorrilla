import { expect, it } from 'vitest'
import { callesParaElMapa } from './disponibilidad'

const trazado = [[37.18, -5.78], [37.182, -5.78]]
const leer = (datos) => callesParaElMapa([{ _id: 'a', name: 'Calle A', ...datos }])[0]

it('pasa el trazado válido y conserva la posición del marcador', () => {
  expect(leer({ trazado, positionMarker: [37.1, -5.7] })).toMatchObject({ trazado, posicion: [37.1, -5.7] })
})

it('sin marcador, la calle se sitúa en el centro de su trazado', () => {
  const { posicion } = leer({ trazado })
  expect(posicion[0]).toBeCloseTo(37.181, 6)
  expect(posicion[1]).toBeCloseTo(-5.78, 6)
})

it.each([
  ['ausente', undefined], ['nulo', null], ['vacío', []], ['de un punto', [[37.18, -5.78]]],
  ['que no es una lista', 'x'], ['con un punto roto', [[37.18, -5.78], null]],
  ['con texto', [[37.18, -5.78], ['37', '-5']]], ['fuera de rango', [[37.18, -5.78], [91, 0]]]
])('un trazado %s cuenta como calle sin trazado', (_, trazado) => {
  expect(leer({ trazado, positionMarker: [37.1, -5.7] })).toMatchObject({ trazado: null, posicion: [37.1, -5.7] })
})
