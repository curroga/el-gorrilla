import { afterEach, expect, it, vi } from 'vitest'
import { conZona } from './zona'

afterEach(() => vi.unstubAllEnvs())

it('nombra la zona configurada', () => {
  vi.stubEnv('VITE_ZONA', ' Utrera ')
  expect(conZona('Buscar calle', 'en')).toBe('Buscar calle en Utrera')
  expect(conZona('Calles', 'de')).toBe('Calles de Utrera')
})

it.each([undefined, '', '  '])('sin zona (%j) no nombra ningún sitio', (valor) => {
  vi.stubEnv('VITE_ZONA', valor)
  expect(conZona('Buscar calle', 'en')).toBe('Buscar calle')
  expect(conZona('Mapa', 'de', 'Mapa de calles')).toBe('Mapa de calles')
})
