import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { ThemeWrapper, useTheme } from './theme.context'
import { CLAVE_TEMA, COLOR_BARRA } from '../utils/tema'
import { mockSistemaOscuro } from '../test/matchMedia'

function Sonda() {
  const { preferencia, temaEfectivo, setPreferencia } = useTheme()
  return (
    <div>
      <output data-testid="preferencia">{preferencia}</output>
      <output data-testid="efectivo">{temaEfectivo}</output>
      <button onClick={() => setPreferencia('light')}>Claro</button>
      <button onClick={() => setPreferencia('dark')}>Oscuro</button>
      <button onClick={() => setPreferencia('auto')}>Automático</button>
    </div>
  )
}

const montar = () => render(<ThemeWrapper><Sonda /></ThemeWrapper>)
const dataTheme = () => document.documentElement.dataset.theme
const colorBarra = () => document.querySelector('meta[name="theme-color"]').getAttribute('content')

describe('ThemeWrapper / useTheme', () => {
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

  it('por defecto la preferencia es automática y sigue al sistema', () => {
    mockSistemaOscuro(true)
    montar()
    expect(screen.getByTestId('preferencia')).toHaveTextContent('auto')
    expect(screen.getByTestId('efectivo')).toHaveTextContent('dark')
    expect(dataTheme()).toBe('dark')
    expect(colorBarra()).toBe(COLOR_BARRA.dark)
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull()
  })

  it('elegir claro u oscuro se guarda y cambia data-theme', () => {
    mockSistemaOscuro(false)
    montar()

    fireEvent.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('dark')
    expect(dataTheme()).toBe('dark')
    expect(colorBarra()).toBe(COLOR_BARRA.dark)
    expect(screen.getByTestId('preferencia')).toHaveTextContent('dark')

    fireEvent.click(screen.getByRole('button', { name: 'Claro' }))
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('light')
    expect(dataTheme()).toBe('light')
    expect(colorBarra()).toBe(COLOR_BARRA.light)
  })

  it('restaura la preferencia guardada al montar', () => {
    localStorage.setItem(CLAVE_TEMA, 'dark')
    mockSistemaOscuro(false)
    montar()
    expect(screen.getByTestId('preferencia')).toHaveTextContent('dark')
    expect(screen.getByTestId('efectivo')).toHaveTextContent('dark')
    expect(dataTheme()).toBe('dark')
  })

  it('en automático, un cambio del sistema actualiza data-theme', () => {
    const sistema = mockSistemaOscuro(false)
    montar()
    expect(dataTheme()).toBe('light')

    act(() => sistema.cambiar(true))
    expect(dataTheme()).toBe('dark')
    expect(colorBarra()).toBe(COLOR_BARRA.dark)
    expect(screen.getByTestId('efectivo')).toHaveTextContent('dark')
  })

  it('con preferencia explícita, un cambio del sistema no la pisa', () => {
    const sistema = mockSistemaOscuro(false)
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Claro' }))

    act(() => sistema.cambiar(true))
    expect(dataTheme()).toBe('light')

    fireEvent.click(screen.getByRole('button', { name: 'Automático' }))
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('auto')
    expect(dataTheme()).toBe('dark')
  })

  it('deja de escuchar al sistema al desmontar', () => {
    const sistema = mockSistemaOscuro(false)
    const { unmount } = montar()
    expect(sistema.oyentes.size).toBe(1)
    unmount()
    expect(sistema.oyentes.size).toBe(0)
  })
})
