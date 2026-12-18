import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolverTema, normalizarPreferencia, CLAVE_TEMA, COLOR_BARRA } from './tema'
import { mockSistemaOscuro } from '../test/matchMedia'

describe('resolverTema', () => {
  it('en automático sigue al sistema', () => {
    expect(resolverTema('auto', true)).toBe('dark')
    expect(resolverTema('auto', false)).toBe('light')
  })

  it('una preferencia explícita gana al sistema', () => {
    expect(resolverTema('light', true)).toBe('light')
    expect(resolverTema('dark', false)).toBe('dark')
  })

  it('un valor desconocido o vacío se trata como automático', () => {
    expect(normalizarPreferencia(null)).toBe('auto')
    expect(normalizarPreferencia('sepia')).toBe('auto')
    expect(resolverTema('sepia', true)).toBe('dark')
    expect(resolverTema(undefined, false)).toBe('light')
  })
})

// El script en línea de index.html debe aplicar lo mismo que resolverTema antes de que cargue React.
describe('script en línea de index.html', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  const ejecutar = () => new Function(script)()

  let meta
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = '#000000'
    document.head.appendChild(meta)
  })
  afterEach(() => {
    meta.remove()
  })

  it('existe y se ejecuta antes del módulo de React', () => {
    expect(script).toBeTruthy()
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('src="/src/index.js"'))
  })

  const casos = [
    [null, false],
    [null, true],
    ['auto', true],
    ['light', true],
    ['dark', false],
    ['sepia', true]
  ]
  it.each(casos)('preferencia %s con sistema oscuro=%s', (guardada, oscuro) => {
    if (guardada !== null) localStorage.setItem(CLAVE_TEMA, guardada)
    mockSistemaOscuro(oscuro)
    ejecutar()
    const esperado = resolverTema(guardada, oscuro)
    expect(document.documentElement.dataset.theme).toBe(esperado)
    expect(meta.getAttribute('content')).toBe(COLOR_BARRA[esperado])
  })

  it('sin matchMedia ni localStorage usable cae en claro', () => {
    const original = window.matchMedia
    delete window.matchMedia
    const getItem = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    try {
      ejecutar()
    } finally {
      getItem.mockRestore()
      window.matchMedia = original
    }
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(meta.getAttribute('content')).toBe(COLOR_BARRA.light)
  })
})
