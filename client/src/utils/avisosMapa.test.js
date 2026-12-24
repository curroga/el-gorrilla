import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { edadDelAviso, haceCuanto, VENTANA_AVISOS_MIN } from './avisosMapa'

const hueco = (minutos) => ({ nivel: '1', tipo: 'hueco_avisado', minutos })

it('la ventana de los avisos es la misma que la del servidor', () => {
  const servidor = readFileSync(resolve(process.cwd(), '../server/services/disponibilidad.js'), 'utf8')
  expect(Number(servidor.match(/ventanaAvisosMin:\s*(\d+)/)[1])).toBe(VENTANA_AVISOS_MIN)
})

it('la edad de un aviso son los minutos del servidor más los pasados desde la lectura', () => {
  expect(edadDelAviso(hueco(3), 0)).toEqual({ minutos: 3, caducado: false })
  expect(edadDelAviso(hueco(3), 11)).toEqual({ minutos: 14, caducado: false })
})

it('un aviso caduca al cumplir la ventana', () => {
  expect(edadDelAviso(hueco(3), 12)).toEqual({ minutos: 15, caducado: true })
})

it.each([undefined, { nivel: '3', tipo: 'sin_datos' }, hueco(-1), hueco('3'),
  { nivel: '2', tipo: 'historico', categoria: 'dificil', llegadas: 4 }])('%j no es un aviso', (dato) => {
  expect(edadDelAviso(dato, 0)).toBeNull()
})

it.each([[0, 'hace un momento'], [1, 'hace 1 min'], [59, 'hace 59 min'], [60, 'hace 1 h'], [150, 'hace 2 h']])(
  '%d minutos se dicen «%s»', (minutos, texto) => expect(haceCuanto(minutos)).toBe(texto))
