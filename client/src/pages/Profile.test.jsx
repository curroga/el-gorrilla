import userEvent from '@testing-library/user-event'
import { act, authAnonimo, render, screen, within } from '../test/utils'
import { mockSistemaOscuro } from '../test/matchMedia'
import { COLOR_BARRA, CLAVE_TEMA } from '../utils/tema'
import App from '../App'

vi.mock('./Mapa', () => ({ default: () => null }))
vi.mock('../services/calles.service', () => ({
  getCallesFavoritas: vi.fn(async () => ({ data: [{ _id: 'feria', name: 'Feria' }] }))
}))
vi.mock('../services/cars.service', () => ({
  getAllCarsService: vi.fn(async () => ({ data: [{ _id: 'car1', modelo: 'Ibiza' }] }))
}))

const montar = (ruta, authContext) => render(<App />, { initialEntries: [ruta], authContext })

beforeEach(() => localStorage.clear())

it('elige el tema en Perfil, lo comparte con el menú y lo recuerda al volver', async () => {
  const usuario = userEvent.setup()
  const sistema = mockSistemaOscuro(false)
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  document.head.append(meta)

  try {
    const { unmount } = montar('/profile')
    await usuario.click(await screen.findByRole('link', { name: 'Apariencia' }))
    expect(screen.getByRole('heading', { name: 'Apariencia' })).toBeVisible()
    const tema = within(screen.getByRole('group', { name: 'Tema' }))
    const auto = tema.getByRole('radio', { name: 'Automático' })
    expect(auto).toBeChecked()
    expect(auto).toHaveAccessibleDescription('Sigue el modo de tu móvil: claro de día, oscuro de noche si lo tienes así configurado.')
    expect(within(screen.getByRole('main')).getByText('Se guarda en este dispositivo.')).toBeVisible()

    act(() => sistema.cambiar(true))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    await usuario.click(tema.getByRole('radio', { name: 'Claro' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(meta.content).toBe(COLOR_BARRA.light)
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('light')

    await usuario.click(tema.getByRole('radio', { name: 'Oscuro' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(meta.content).toBe(COLOR_BARRA.dark)
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('dark')
    await usuario.click(screen.getByRole('button', { name: 'Menú' }))
    const menu = within(screen.getByRole('group', { name: 'Menú' }))
    expect(menu.getByRole('radio', { name: 'Oscuro' })).toBeChecked()
    await usuario.keyboard('{Escape}')
    await usuario.click(within(screen.getByRole('main')).getByRole('link', { name: 'Perfil' }))
    expect(await screen.findByRole('link', { name: 'Apariencia' })).toBeVisible()

    unmount()
    act(() => sistema.cambiar(false))
    montar('/profile/apariencia')
    expect(screen.getByRole('radio', { name: 'Oscuro' })).toBeChecked()
    await usuario.click(screen.getByRole('radio', { name: 'Automático' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(meta.content).toBe(COLOR_BARRA.light)
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('auto')
  } finally {
    meta.remove()
  }
})

it('mantiene los enlaces de favoritos y la gestión de vehículos dentro del perfil', async () => {
  const usuario = userEvent.setup()
  montar('/profile')
  expect(await screen.findByRole('link', { name: 'Feria' })).toHaveAttribute('href', '/calles/feria/details')
  await usuario.click(screen.getByRole('button', { name: /Mis Vehículos/i }))
  expect(await screen.findByRole('heading', { name: 'Ibiza' })).toBeVisible()
})

it('pide sesión al entrar directamente en Apariencia', () => {
  montar('/profile/apariencia', authAnonimo())
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  expect(screen.queryByRole('radio', { name: 'Automático' })).not.toBeInTheDocument()
  expect(localStorage.getItem(CLAVE_TEMA)).toBeNull()
})
