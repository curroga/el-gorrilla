import { expect, it } from 'vitest'
import { alSoltar, contigua, paradasDeFicha, paradasDeLista } from './paradas'

const alto = 780
const lista = paradasDeLista({ alto, resumen: 272, todo: 900 })

it('la lista tiene tres paradas: pequeña, mediana y completa', () => {
  expect(lista).toEqual({ minima: 272, media: 460, total: 780 })
})

it('en una pantalla baja la mediana sigue dejando mapa a la vista', () => {
  expect(paradasDeLista({ alto: 504, resumen: 272, todo: 900 })).toEqual({ minima: 272, media: 334, total: 504 })
})

it('la pequeña nunca pasa de lo que cabe y las tres siguen siendo distintas', () => {
  const { minima, media, total } = paradasDeLista({ alto: 311, resumen: 272, todo: 900 })
  expect(minima).toBeLessThanOrEqual(311 * 0.6)
  expect(media).toBeGreaterThan(minima)
  expect(total).toBeGreaterThan(media)
})

it('con pocas calles la hoja mide lo que ocupan y no hay una mediana vacía', () => {
  expect(paradasDeLista({ alto, resumen: 150, todo: 150 })).toEqual({ minima: 150, total: 780 })
  expect(paradasDeLista({ alto, resumen: 272, todo: 340 })).toEqual({ minima: 272, media: 340, total: 780 })
})

it('sin medidas todavía usa las del diseño', () => {
  expect(paradasDeLista({ alto, resumen: 0, todo: 0 })).toEqual({ minima: 272, media: 460, total: 780 })
})

it('la ficha mide su contenido y deja al menos 170 px de mapa', () => {
  expect(paradasDeFicha({ alto, todo: 480 })).toEqual({ media: 480 })
  expect(paradasDeFicha({ alto: 504, todo: 480 })).toEqual({ media: 334, total: 504 })
})

it('al soltar despacio va a la parada más cercana', () => {
  expect(alSoltar({ paradas: lista, altura: 300, velocidad: 0.1 })).toBe('minima')
  expect(alSoltar({ paradas: lista, altura: 400, velocidad: 0 })).toBe('media')
  expect(alSoltar({ paradas: lista, altura: 700, velocidad: -0.1 })).toBe('total')
})

it('un lanzamiento va a la parada siguiente en su dirección, aunque apenas se haya movido', () => {
  expect(alSoltar({ paradas: lista, altura: 285, velocidad: 0.8 })).toBe('media')
  expect(alSoltar({ paradas: lista, altura: 470, velocidad: 0.8 })).toBe('total')
  expect(alSoltar({ paradas: lista, altura: 770, velocidad: -0.8 })).toBe('media')
  expect(alSoltar({ paradas: lista, altura: 200, velocidad: -0.8 })).toBe('minima')
  expect(alSoltar({ paradas: lista, altura: 780, velocidad: 0.8 })).toBe('total')
})

it('la ficha se cierra al bajarla, despacio hasta la mitad o de un lanzamiento', () => {
  const paradas = paradasDeFicha({ alto: 504, todo: 480 })
  const soltar = (altura, velocidad) => alSoltar({ paradas, altura, velocidad, cerrable: true })
  expect(soltar(300, 0)).toBe('media')
  expect(soltar(150, 0)).toBeNull()
  expect(soltar(320, -0.8)).toBeNull()
  expect(soltar(480, -0.8)).toBe('media')
})

it('las flechas pasan a la contigua y se quedan en los extremos', () => {
  expect(contigua(lista, 'minima', 1)).toBe('media')
  expect(contigua(lista, 'total', 1)).toBe('total')
  expect(contigua(lista, 'minima', -1)).toBe('minima')
  expect(contigua({ minima: 150, total: 780 }, 'minima', 1)).toBe('total')
})

it('con calles se añade la recogida; si apenas se distingue de la pequeña, no', () => {
  expect(paradasDeLista({ alto, resumen: 272, todo: 900, recogible: true }))
    .toEqual({ recogida: 84, minima: 272, media: 460, total: 780 })
  expect(paradasDeLista({ alto: 200, resumen: 272, todo: 900, recogible: true })).not.toHaveProperty('recogida')
})

it('en un móvil apaisado la ficha llega hasta sus acciones y se puede abrir entera', () => {
  expect(paradasDeFicha({ alto: 311, todo: 420, resumen: 157 })).toEqual({ media: 157, total: 311 })
  // Con 170 px de mapa quedarían 66 de hoja: ni el rótulo entero.
  expect(paradasDeFicha({ alto: 236, todo: 420, resumen: 157 })).toEqual({ media: 157, total: 236 })
  // Si ni las acciones caben, queda algo de mapa y se llega a ellas desplazando o a pantalla completa.
  const { media, total } = paradasDeFicha({ alto: 236, todo: 600, resumen: 300 })
  // El asa no se mete bajo la barra flotante, que acaba a 64 px.
  expect(media).toBe(236 - 72)
  expect(total).toBe(236)
})

it('ni con la pantalla más baja sale una ficha negativa, tampoco sin medir', () => {
  for (const alto of [120, 160, 170, 200]) {
    for (const medidas of [{ todo: 420, resumen: 157 }, { todo: 0 }]) {
      const { media } = paradasDeFicha({ alto, ...medidas })
      expect(media).toBeGreaterThan(alto / 2)
      expect(media).toBeLessThan(alto)
    }
  }
})
