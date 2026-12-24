import { expect, it } from 'vitest'
import { colocar } from './colocar'
import { muestrear } from './geometria'

const area = { x: 0, y: 0, w: 400, h: 400 }
const medidas = { lado: { w: 150, h: 44 }, apilado: { w: 110, h: 66 } }
const calle = (id, puntos, estado = 'libre') => ({ id, estado, puntos: muestrear(puntos, 10), medidas })
const horizontal = (id, y, estado) => calle(id, [[20, y], [380, y]], estado)
const poner = (calles, opciones) => colocar({ calles, area, ...opciones })
const pisa = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const cubre = ({ caja }, puntos) => puntos.filter(([x, y]) =>
  x > caja.x && x < caja.x + caja.w && y > caja.y && y < caja.y + caja.h).length

it('nombres, símbolos y controles nunca se pisan ni salen del área libre', () => {
  const calles = Array.from({ length: 12 }, (_, i) => horizontal(`c${i}`, 15 + i * 33))
  const control = { x: 0, y: 0, w: 54, h: 100 }
  const cajas = [control, ...[...poner(calles, { nombradas: ['c0', 'c1', 'c5'], ocupado: [control] }).values()].map(({ caja }) => caja)]
  expect(cajas.length).toBeGreaterThan(6)
  cajas.forEach((a, i) => {
    expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 400 && a.y + a.h <= 400).toBe(true)
    cajas.slice(i + 1).forEach((b) => expect(pisa(a, b)).toBe(false))
  })
})

it('la elegida coge sitio antes que las nombradas y estas antes que el resto', () => {
  const punto = (id) => calle(id, [[200, 200], [200, 200]])
  const calles = ['resto', 'nombrada', 'elegida'].map(punto)
  const justa = { x: 178, y: 178, w: 44, h: 44 }
  // Las que se quedan sin sitio no desaparecen: pasan a ser un punto.
  const quien = (opciones) => [...colocar({ calles, area: justa, ...opciones })].filter(([, { punto }]) => !punto).map(([id]) => id)
  expect(quien({ elegida: 'elegida', nombradas: ['nombrada'] })).toEqual(['elegida'])
  expect(quien({ nombradas: ['nombrada'] })).toEqual(['nombrada'])
  expect(quien({})).toEqual(['resto'])
})

it('solo llevan nombre las nombradas y la elegida; la elegida puede callarlo', () => {
  const calles = [horizontal('a', 80), horizontal('b', 200), horizontal('c', 320)]
  const conNombre = (opciones) => [...poner(calles, { elegida: 'a', nombradas: ['a', 'b'], ...opciones })]
    .filter(([, { lado }]) => lado).map(([id]) => id)
  expect(conNombre()).toEqual(['a', 'b'])
  expect(conNombre({ nombrarElegida: false })).toEqual(['b'])
})

it('sin sitio para el nombre queda el símbolo', () => {
  const estrecha = { x: 0, y: 0, w: 60, h: 60 }
  expect(colocar({ calles: [calle('a', [[0, 30], [60, 30]])], area: estrecha, nombradas: ['a'] }).get('a').lado).toBeNull()
})

it('las nombradas se reparten el sitio: la primera cede el suyo si hay otro y así caben todas', () => {
  const primera = horizontal('primera', 200)
  const encajada = calle('encajada', [[100, 125], [100, 165]], 'pocas')
  const control = { x: 0, y: 0, w: 400, h: 100 }
  const puestas = poner([primera, encajada], { nombradas: ['primera', 'encajada'], ocupado: [control] })
  expect(puestas.get('primera').lado).not.toBeNull()
  expect(puestas.get('encajada')?.lado).toBeTruthy()
  expect(pisa(puestas.get('primera').caja, puestas.get('encajada').caja)).toBe(false)
})

it('un nombre nunca sepulta su propia calle', () => {
  const corta = calle('a', [[170, 200], [230, 200]])
  const puesta = poner([corta], { nombradas: ['a'] }).get('a')
  expect(puesta.lado).not.toBeNull()
  expect(cubre(puesta, corta.puntos)).toBeLessThanOrEqual(corta.puntos.length * 0.6)
})

it('un nombre prefiere el sitio que menos calles pintadas tapa', () => {
  const vertical = calle('a', [[200, 20], [200, 380]])
  const vecinas = [60, 100, 140, 180].map((y) => calle(`v${y}`, [[210, y], [390, y]]))
  const puesta = poner([vertical, ...vecinas], { nombradas: ['a'] }).get('a')
  expect(puesta.lado).not.toBeNull()
  expect(vecinas.reduce((n, { puntos }) => n + cubre(puesta, puntos), 0)).toBe(0)
})

it('al acercar ganan nombre otras calles, solo si no tapan a ninguna', () => {
  const sola = calle('sola', [[20, 60], [380, 60]])
  const juntas = [200, 230, 260, 290, 320].map((y) => horizontal(`j${y}`, y))
  const puestas = (acercado) => [...poner([sola, ...juntas], { acercado })].filter(([, { lado }]) => lado).map(([id]) => id)
  expect(puestas(false)).toEqual([])
  expect(puestas(true)).toContain('sola')
  expect(puestas(true)).not.toContain('j260')
})

it('una calle que sobresale de la pantalla lleva su símbolo en la parte visible', () => {
  const larga = calle('larga', [[300, 200], [6000, 200]])
  expect(poner([larga]).get('larga').ancla[0]).toBeLessThan(400)
})

it('una calle sin trazado que no cabe queda como un punto pequeño, sin pisar a nadie', () => {
  const punto = (id) => ({ id, estado: 'sin-datos', puntos: [[200, 200]], medidas })
  const juntas = colocar({ calles: [punto('a'), punto('b'), punto('c')], area })
  expect([...juntas.values()].map(({ punto }) => Boolean(punto))).toEqual([false, true, true])
  const cajas = [...juntas.values()].map(({ caja }) => caja)
  expect(cajas[1]).toMatchObject({ w: 24, h: 24 })
  cajas.forEach((a, i) => cajas.slice(i + 1).forEach((b) => expect(pisa(a, b)).toBe(false)))
})

it('el punto sigue estando junto al borde y sin ningún hueco libre, pero no fuera del área', () => {
  const punto = (x, y) => [{ id: 'a', estado: 'libre', puntos: [[x, y]], medidas }]
  const { caja, punto: pequeno } = colocar({ calles: punto(398, 100), area }).get('a')
  expect(pequeno).toBe(true)
  expect(caja.x + caja.w).toBeLessThanOrEqual(400)
  expect(colocar({ calles: punto(200, 200), area, ocupado: [area] }).get('a').punto).toBe(true)
  expect(colocar({ calles: punto(200, 460), area }).has('a')).toBe(false)
})

it('una calle con trazado que no cabe sigue sin símbolo: ya se ve pintada', () => {
  const calles = [horizontal('a', 200), horizontal('b', 200)]
  const justa = { x: 178, y: 178, w: 44, h: 44 }
  expect([...colocar({ calles, area: justa }).keys()]).toEqual(['a'])
})

it('la elegida no pierde su sitio aunque así cupieran dos peores, y estas ceden de peor a mejor', () => {
  const punto = (id, x, y = 200) => ({ id, estado: 'libre', puntos: [[x, y]], medidas })
  // `primera` pisa a las otras dos, que entre ellas sí caben.
  const calles = [punto('lejos', 340, 60), punto('b', 170), punto('c', 230), punto('primera', 200)]
  const enteras = (opciones) => [...poner(calles, opciones)].filter(([, { punto }]) => !punto).map(([id]) => id).sort()
  expect(enteras({ elegida: 'primera', nombradas: ['b', 'c', 'lejos'], nombrarElegida: false })).toEqual(['lejos', 'primera'])
  expect(enteras({ nombradas: ['primera', 'b', 'c'] })).toEqual(['lejos', 'primera'])
  expect(enteras({ elegida: 'lejos', nombradas: ['b', 'primera', 'c'] })).toEqual(['b', 'c', 'lejos'])
})
