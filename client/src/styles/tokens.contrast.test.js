import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// S1 (WCAG AA): lee los valores reales de tokens.css y comprueba el contraste
// de los pares de texto que usa la interfaz, en los dos temas.
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')

const bloque = (selector) => {
  const inicio = css.indexOf(selector)
  return css.slice(inicio, css.indexOf('}', inicio))
}
const variables = (texto) =>
  Object.fromEntries([...texto.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))

const base = variables(css.slice(0, css.indexOf('}')))
const temas = {
  claro: { ...base, ...variables(bloque("[data-theme='light']")) },
  oscuro: { ...base, ...variables(bloque("[data-theme='dark']")) }
}

const aRgba = (valor, vars) => {
  const ref = valor.match(/^var\((--[\w-]+)\)$/)
  if (ref) return aRgba(vars[ref[1]], vars)
  if (valor.startsWith('#')) return [1, 3, 5].map((i) => parseInt(valor.slice(i, i + 2), 16)).concat(1)
  const m = valor.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b, a = 1] = m[1].split(',').map(Number)
    return [r, g, b, a]
  }
  throw new Error(`Valor no soportado: ${valor}`)
}
// Los colores con transparencia se componen sobre el fondo del tema.
const solido = (nombre, vars) => {
  const [r, g, b, a] = aRgba(vars[nombre], vars)
  if (a === 1) return [r, g, b]
  const fondo = aRgba(vars['--color-fondo'], vars)
  return [r, g, b].map((c, i) => c * a + fondo[i] * (1 - a))
}
const luminancia = (c) => {
  const [r, g, b] = c.map((v) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const mapaCss = readFileSync(resolve(process.cwd(), 'src/styles/mapa-publico.css'), 'utf8')
const fondoHoverMapa = mapaCss.match(/\.mapa-lista button:hover\s*\{[^}]*?\bbackground(?:-color)?:\s*var\((--[\w-]+)\)/)?.[1]

const PARES_TEXTO = [
  ['--color-texto', '--color-fondo'],
  ['--color-texto', '--color-tarjeta'],
  ['--color-texto', '--color-superficie-hundida'],
  ['--color-texto-secundario', '--color-fondo'],
  ['--color-texto-secundario', '--color-tarjeta'],
  ['--color-accion-texto', '--color-accion'],
  ['--color-accion-texto', '--estado-completo'],
  ['--color-enlace', '--color-fondo'],
  ['--color-enlace', '--color-tarjeta'],
  ['--color-placeholder', '--color-campo-fondo'],
  ['--estado-libre', '--color-fondo'],
  ['--estado-pocas', '--color-fondo'],
  ['--estado-completo', '--color-fondo'],
  ['--estado-sin-datos', '--color-fondo'],
  ['--estado-libre', '--color-tarjeta'],
  ['--estado-pocas', '--color-tarjeta'],
  ['--estado-completo', '--color-tarjeta'],
  ['--estado-sin-datos', '--color-tarjeta']
]

describe.each(Object.keys(temas))('contraste de texto ≥ 4.5 (tema %s)', (tema) => {
  it('el estado verde conserva el contraste al pasar sobre una calle', () => {
    const vars = temas[tema]
    expect(fondoHoverMapa).toBeDefined()
    expect(contraste(solido('--estado-libre', vars), solido(fondoHoverMapa, vars))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(PARES_TEXTO)('%s sobre %s', (texto, fondo) => {
    const vars = temas[tema]
    expect(contraste(solido(texto, vars), solido(fondo, vars))).toBeGreaterThanOrEqual(4.5)
  })
})
