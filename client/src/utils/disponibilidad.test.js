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

const hueco = (minutos) => ({ nivel: '1', tipo: 'hueco_avisado', minutos })
const historico = { categoria: 'a_veces', llegadas: 11 }

it('la frase envejece con el tiempo pasado desde la lectura', () => {
  const [calle] = callesParaElMapa([{ _id: 'a', name: 'Calle A', disponibilidad: hueco(3) }], { minutos: 4 })
  expect(calle).toMatchObject({ vivo: true, caducado: false, senal: { frase: 'Hueco avisado hace 7 min' } })
})

it.each([
  ['a su histórico', historico, { estado: 'pocas', frase: 'A veces hay sitio' }],
  ['a sin datos', null, { estado: 'sin-datos', frase: 'Sin datos todavía · ¿nos ayudas?' }]
])('un aviso caducado deja de contar y la calle vuelve %s', (_, historico, senal) => {
  const datos = [{ _id: 'a', name: 'Calle A', disponibilidad: hueco(3), historico }]
  expect(callesParaElMapa(datos, { minutos: 11 })[0]).toMatchObject({ vivo: true, senal: { estado: 'libre' } })
  expect(callesParaElMapa(datos, { minutos: 12 })[0]).toMatchObject({ vivo: false, caducado: true, senal })
})

it('al caducar un aviso se recalcula el orden', () => {
  const datos = [
    { _id: 'aviso', name: 'Calle Aviso', disponibilidad: hueco(10), historico: null },
    { _id: 'habitual', name: 'Calle Habitual', disponibilidad: { nivel: '2', tipo: 'historico', ...historico }, historico }
  ]
  const orden = (minutos) => callesParaElMapa(datos, { minutos }).map(({ id }) => id)
  expect(orden(0)).toEqual(['aviso', 'habitual'])
  expect(orden(5)).toEqual(['habitual', 'aviso'])
})

it('con ubicación, a igual posibilidad van antes las cercanas; sin ella no hay distancia', () => {
  const datos = [
    { _id: 'lejos', name: 'Calle A', positionMarker: [37.2, -5.78], disponibilidad: hueco(1) },
    { _id: 'cerca', name: 'Calle Z', positionMarker: [37.181, -5.78], disponibilidad: hueco(1) },
    { _id: 'sin-sitio', name: 'Calle B', disponibilidad: hueco(1) },
    { _id: 'dificil', name: 'Calle C', positionMarker: [37.18, -5.78], disponibilidad: { nivel: '3' } }
  ]
  const con = callesParaElMapa(datos, { ubicacion: [37.18, -5.78] })
  expect(con.map(({ id }) => id)).toEqual(['cerca', 'lejos', 'sin-sitio', 'dificil'])
  expect(con.map(({ metros }) => metros === null ? null : Math.round(metros))).toEqual([111, 2226, null, 0])
  const sin = callesParaElMapa(datos)
  expect(sin.map(({ id }) => id)).toEqual(['lejos', 'sin-sitio', 'cerca', 'dificil'])
  expect(sin.every(({ metros }) => metros === null)).toBe(true)
})
