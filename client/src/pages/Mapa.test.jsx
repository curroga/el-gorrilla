import axios from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Mapa from './Mapa'
import { AuthContext, AuthWrapper } from '../context/auth.context'
import { ThemeWrapper } from '../context/theme.context'
import privado from '../services/config.service'

const calle = (name, disponibilidad, historico = null, positionMarker = []) => ({
  _id: name.toLowerCase(), name, disponibilidad, historico, positionMarker
})
const historico = (categoria, llegadas) => ({ categoria, llegadas })
const vistos = (valor, minutos) => ({ nivel: '1b', tipo: 'huecos_vistos', valor, minutos })
const habitual = (categoria, llegadas) => calle(categoria, {
  nivel: '2', tipo: 'historico', categoria, llegadas
}, historico(categoria, llegadas))
const feria = {
  ...calle('Calle Feria', { nivel: '1', tipo: 'hueco_avisado', minutos: 0 },
    historico('normalmente', 12), [37.4, -5.99]),
  _id: 'feria'
}
const sinDatos = {
  ...calle('Calle Parras', { nivel: '3', tipo: 'sin_datos' }),
  coches: [{ matricula: 'MATRICULA-PRIVADA' }], numLibres: 73, ocupadosExternos: 51
}

let publico
let getPrivado
let postPrivado
beforeEach(() => {
  localStorage.clear()
  publico = vi.spyOn(axios, 'get').mockResolvedValue({ data: [feria] })
  getPrivado = vi.spyOn(privado, 'get').mockResolvedValue({ data: [] })
  postPrivado = vi.spyOn(privado, 'post').mockResolvedValue({})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function montar(isLoggedIn = false) {
  return render(<ThemeWrapper><MemoryRouter>
    <AuthContext.Provider value={{ isLoggedIn }}><Mapa /></AuthContext.Provider>
  </MemoryRouter></ThemeWrapper>)
}

const abrirLista = async () => fireEvent.click(await screen.findByRole('button', { name: 'Ver calles' }))
const abrirFeria = async () => {
  await abrirLista()
  const lista = screen.getByRole('list', { name: 'Calles por disponibilidad' })
  fireEvent.click(within(lista).getByRole('button', { name: /^Calle Feria/ }))
}

it('S6/S7: pide solo el endpoint público, ordena las señales y no muestra datos privados', async () => {
  publico.mockResolvedValue({ data: [
    sinDatos, habitual('dificil', 4), calle('Negativo', vistos('ninguno', 3)),
    habitual('a_veces', 7), calle('Pocos', vistos('pocos', 5)), feria,
    habitual('normalmente', 12), calle('Varios', vistos('varios', 5))
  ] })
  montar()
  await abrirLista()
  const lista = screen.getByRole('list', { name: 'Calles por disponibilidad' })
  expect(within(lista).getAllByRole('button').map((boton) => boton.textContent)).toEqual([
    expect.stringContaining('Hueco avisado hace 0 min'),
    expect.stringContaining('Un vecino vio varios huecos hace 5 min'),
    expect.stringContaining('Un vecino vio 1-2 huecos hace 5 min'),
    expect.stringContaining('Normalmente hay sitio a esta hora'),
    expect.stringContaining('A veces hay sitio'),
    expect.stringContaining('Suele estar difícil'),
    expect.stringContaining('Hace 3 min no había sitio'),
    expect.stringContaining('Sin datos todavía · ¿nos ayudas?')
  ])
  expect(publico.mock.calls.map(([url]) => url)).toEqual(['/calle/publico'])
  expect(getPrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
  expect(screen.queryByText(/MATRICULA-PRIVADA|73|51/)).not.toBeInTheDocument()
})

it('S2/S6/S13: abre la misma ficha desde el marcador, muestra su histórico y vuelve a la lista', async () => {
  montar()
  const mapa = screen.getByRole('region', { name: 'Mapa de la Macarena' })
  const marcador = await within(mapa).findByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })
  fireEvent.click(marcador)
  expect(screen.getByRole('heading', { name: 'Calle Feria' })).toHaveFocus()
  expect(screen.getByText('Avisado por un vecino · 0 min')).toBeVisible()
  expect(screen.getByText('Normalmente hay sitio a esta hora · basado en 12 llegadas')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  const cuenta = screen.getByRole('dialog', { name: 'Para avisar de que aparcas necesitas una cuenta' })
  expect(within(cuenta).getByRole('button', { name: 'Crear cuenta' })).toBeVisible()
  expect(within(cuenta).getByRole('button', { name: 'Ya tengo cuenta' })).toBeVisible()
  expect(getPrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
  fireEvent.click(within(cuenta).getByRole('button', { name: 'Ahora no' }))
  fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista de calles' }))
  expect(screen.getByRole('list', { name: 'Calles por disponibilidad' })).toBeVisible()
})

it('S13: la hoja se puede deslizar y buscar calles; cerrar el aviso se recuerda', async () => {
  publico.mockResolvedValue({ data: [feria, sinDatos] })
  const { unmount } = montar()
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
  const asa = await screen.findByRole('button', { name: 'Ver calles' })
  fireEvent.touchStart(asa, { touches: [{ clientY: 400 }] })
  fireEvent.touchEnd(asa, { changedTouches: [{ clientY: 335 }] })
  const buscar = screen.getByRole('searchbox', { name: 'Buscar calle' })
  fireEvent.change(buscar, { target: { value: 'parras' } })
  expect(within(screen.getByRole('list', { name: 'Calles por disponibilidad' }))
    .getAllByRole('button')).toHaveLength(1)
  expect(screen.getByRole('button', { name: /^Calle Parras/ })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar calles' }))
  expect(buscar).not.toBeVisible()
  unmount()
  montar()
  expect(screen.queryByRole('button', { name: 'Cerrar aviso' })).not.toBeInTheDocument()
  await screen.findByRole('button', { name: 'Ver calles' })
})

it('S2/S10: si no hay acceso a localStorage, la portada arranca como invitado sin verificar la sesión', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Almacenamiento denegado', 'SecurityError')
  })
  render(<ThemeWrapper><MemoryRouter>
    <AuthWrapper><Mapa /></AuthWrapper>
  </MemoryRouter></ThemeWrapper>)

  await abrirFeria()
  expect(screen.getByRole('button', { name: 'Cerrar aviso' })).toBeVisible()
  expect(document.documentElement).toHaveAttribute('data-theme')
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  expect(screen.getByRole('dialog', { name: 'Para avisar de que aparcas necesitas una cuenta' })).toBeVisible()
  expect(publico.mock.calls.map(([url]) => url)).toEqual(['/calle/publico'])
  expect(getPrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
})

it('S2: se puede cerrar el aviso aunque no se pueda guardar la preferencia', async () => {
  const almacen = localStorage
  const guardar = vi.fn(() => {
    throw new DOMException('Almacenamiento denegado', 'SecurityError')
  })
  vi.stubGlobal('localStorage', { getItem: almacen.getItem.bind(almacen), setItem: guardar })
  montar()
  await screen.findByRole('button', { name: 'Ver calles' })
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
  expect(guardar).toHaveBeenCalledExactlyOnceWith('mapa-aviso-cerrado', '1')
  expect(almacen.getItem('mapa-aviso-cerrado')).toBeNull()
  expect(screen.queryByRole('complementary', { name: 'Qué es El Gorrilla' })).not.toBeInTheDocument()
  await abrirFeria()
  expect(screen.getByRole('heading', { name: 'Calle Feria' })).toBeVisible()
  expect(getPrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
})

it('S7: informa del fallo de lectura y distingue una respuesta vacía tras reintentar', async () => {
  publico.mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValueOnce({ data: [] })
  montar()
  expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido cargar las calles.')
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByText('Todavía no hay calles disponibles.')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(getPrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
})

it('S2: la sesión sola no carga coches; un rechazo no registra ni refresca y permite confirmar de nuevo', async () => {
  const coches = [{ _id: 'ibiza', modelo: 'Ibiza', matricula: 'TEST' }]
  getPrivado.mockResolvedValue({ data: coches })
  postPrivado.mockRejectedValueOnce(new Error('sin conexión'))
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValueOnce({
    data: [{ ...feria, disponibilidad: habitual('normalmente', 12).disponibilidad,
      historico: historico('normalmente', 12) }]
  })
  montar(true)
  await abrirFeria()
  expect(getPrivado).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  const selector = await screen.findByRole('combobox', { name: 'Elige un coche' })
  expect(getPrivado.mock.calls).toEqual([['/car']])
  const confirmar = screen.getByRole('button', { name: 'Confirmar aparcamiento' })
  expect(confirmar).toBeDisabled()
  fireEvent.change(selector, { target: { value: 'ibiza' } })
  expect(postPrivado).not.toHaveBeenCalled()
  fireEvent.click(confirmar)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido confirmar el aparcamiento.')
  expect(selector).toHaveValue('ibiza')
  expect(publico).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Aparcamiento registrado.')).not.toBeInTheDocument()
  fireEvent.click(confirmar)
  expect(await screen.findByText('Aparcamiento registrado.')).toBeVisible()
  expect(await screen.findByText('Normalmente hay sitio a esta hora')).toBeVisible()
  expect(screen.getByText('Histórico de esta franja · basado en 12 llegadas')).toBeVisible()
  expect(screen.queryByText('Hueco avisado hace 0 min')).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([
    ['/calle/feria/coches/ibiza'], ['/calle/feria/coches/ibiza']
  ])
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
})

it('S2: sin coches enlaza a Mis coches y no intenta aparcar', async () => {
  montar(true)
  await abrirFeria()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  expect(await screen.findByText('No tienes coches registrados.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Ir a Mis coches' })).toHaveAttribute('href', '/cars')
  expect(postPrivado).not.toHaveBeenCalled()
})
