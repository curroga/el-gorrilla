import axios from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { OPCIONES_ROUTER } from '../utils/router'
import Mapa from './Mapa'
import CarListNombre from '../components/cars/CarListNombre'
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
let deletePrivado
beforeEach(() => {
  localStorage.clear()
  publico = vi.spyOn(axios, 'get').mockResolvedValue({ data: [feria] })
  getPrivado = vi.spyOn(privado, 'get').mockResolvedValue({ data: [] })
  postPrivado = vi.spyOn(privado, 'post').mockResolvedValue({})
  deletePrivado = vi.spyOn(privado, 'delete').mockResolvedValue({})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function montar(isLoggedIn = false, user = isLoggedIn ? { _id: 'ana' } : null, entrada = '/') {
  return render(<ThemeWrapper><MemoryRouter {...OPCIONES_ROUTER} initialEntries={[entrada]}>
    <AuthContext.Provider value={{ isLoggedIn, user }}><Mapa /></AuthContext.Provider>
  </MemoryRouter></ThemeWrapper>)
}

const abrirLista = async () => fireEvent.click(await screen.findByRole('button', { name: /^Cambiar tamaño de la lista/ }))
const abrirFeria = async () => {
  await abrirLista()
  const lista = screen.getByRole('list', { name: 'Calles por disponibilidad' })
  fireEvent.click(within(lista).getByRole('button', { name: /^Calle Feria/ }))
}

it('explica la posibilidad de aparcar con los cuatro estados del mapa', async () => {
  publico.mockResolvedValue({ data: [feria] })
  montar()
  // La leyenda va en la hoja completa.
  await abrirLista()
  await abrirLista()
  const leyenda = screen.getByRole('list', { name: 'Posibilidad de encontrar aparcamiento' })
  expect(within(leyenda).getAllByRole('listitem').map((item) => item.textContent))
    .toEqual(['Más probable', 'Posible', 'Difícil', 'Sin datos'])
})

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
  const mapa = screen.getByRole('region', { name: 'Mapa de calles' })
  const marcador = await within(mapa).findByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })
  expect(marcador).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(marcador)
  expect(marcador).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('heading', { name: 'Calle Feria' })).toHaveFocus()
  const ficha = within(screen.getByRole('region', { name: 'Calle Feria' }))
  expect(ficha.getByText('Hueco avisado ahora mismo')).toBeVisible()
  expect(ficha.queryByText(/0 min/)).not.toBeInTheDocument()
  expect(ficha.getByText('Avisado por un vecino')).toBeVisible()
  expect(ficha.getByText('Normalmente hay sitio a esta hora · basado en 12 llegadas')).toBeVisible()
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

it.each([
  ['varios', 'Un vecino vio varios huecos ahora mismo'],
  ['pocos', 'Un vecino vio 1-2 huecos ahora mismo'],
  ['ninguno', 'Un vecino no vio huecos ahora mismo']
])('demo S3: el aviso «%s» muestra el tiempo una vez y conserva su fuente', async (valor, frase) => {
  publico.mockResolvedValue({ data: [{ ...feria, disponibilidad: vistos(valor, 0) }] })
  montar()
  await abrirFeria()
  const ficha = within(screen.getByRole('region', { name: 'Calle Feria' }))
  expect(ficha.getByText(frase)).toBeVisible()
  expect(ficha.queryByText(/0 min/)).not.toBeInTheDocument()
  expect(ficha.getByText('Respuesta de un vecino al aparcar')).toBeVisible()
  expect(ficha.getByRole('region', { name: '¿Había sitio?' })).toBeVisible()
})

it('demo S2 / S13: la bienvenida orienta y se puede cerrar; la hoja se puede deslizar y buscar', async () => {
  publico.mockResolvedValue({ data: [feria, sinDatos] })
  const { unmount } = montar()
  const aviso = screen.getByRole('complementary', { name: 'Qué es El Gorrilla' })
  expect(within(aviso).getByText('Más barrio, menos vueltas')).toBeVisible()
  expect(within(aviso).getByText('Consulta avisos de aparcamiento de tus vecinos.')).toBeVisible()
  fireEvent.click(within(aviso).getByRole('button', { name: 'Cerrar aviso' }))
  expect(aviso).not.toBeInTheDocument()
  // Arrastrar el asa se prueba en MapaMovil.test.jsx.
  await abrirLista()
  await abrirLista()
  expect(screen.getByRole('heading', { level: 2, name: 'Calles' })).toBeVisible()
  const buscar = screen.getByRole('searchbox', { name: 'Buscar calle' })
  fireEvent.change(buscar, { target: { value: 'parras' } })
  expect(within(screen.getByRole('list', { name: 'Calles por disponibilidad' }))
    .getAllByRole('button')).toHaveLength(1)
  expect(screen.getByRole('button', { name: /^Calle Parras/ })).toBeVisible()
  await abrirLista()
  expect(buscar).not.toBeInTheDocument()
  unmount()
  montar()
  expect(screen.queryByRole('button', { name: 'Cerrar aviso' })).not.toBeInTheDocument()
  await screen.findByRole('button', { name: /^Cambiar tamaño de la lista/ })
})

it('S2/S10: si no hay acceso a localStorage, la portada arranca como invitado sin verificar la sesión', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Almacenamiento denegado', 'SecurityError')
  })
  render(<ThemeWrapper><MemoryRouter {...OPCIONES_ROUTER}>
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
  await screen.findByRole('button', { name: /^Cambiar tamaño de la lista/ })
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

it('al superar el límite de movimientos muestra el mensaje del servidor', async () => {
  const errorMessage = 'Has aparcado y desaparcado demasiadas veces seguidas. Inténtalo de nuevo en unos minutos.'
  getPrivado.mockResolvedValue({ data: [{ _id: 'ibiza', modelo: 'Ibiza', matricula: 'TEST' }] })
  postPrivado.mockRejectedValueOnce({ response: { status: 429, data: { errorMessage } } })
  publico.mockResolvedValueOnce({ data: [feria] })
  montar(true)
  await abrirFeria()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  fireEvent.change(await screen.findByRole('combobox', { name: 'Elige un coche' }), { target: { value: 'ibiza' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar aparcamiento' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(errorMessage)
})

it('S2/S5: un rechazo no registra, no pregunta ni refresca y permite confirmar de nuevo', async () => {
  const coches = [{ _id: 'ibiza', modelo: 'Ibiza', matricula: 'TEST' }]
  getPrivado.mockResolvedValue({ data: coches })
  postPrivado.mockRejectedValueOnce(new Error('sin conexión'))
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValueOnce({
    data: [{ ...feria, disponibilidad: habitual('normalmente', 12).disponibilidad,
      historico: historico('normalmente', 12) }]
  })
  montar(true)
  await abrirFeria()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  const selector = await screen.findByRole('combobox', { name: 'Elige un coche' })
  const confirmar = screen.getByRole('button', { name: 'Confirmar aparcamiento' })
  expect(confirmar).toBeDisabled()
  fireEvent.change(selector, { target: { value: 'ibiza' } })
  expect(postPrivado).not.toHaveBeenCalled()
  fireEvent.click(confirmar)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido confirmar el aparcamiento.')
  expect(selector).toHaveValue('ibiza')
  expect(publico).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Aparcamiento registrado.')).not.toBeInTheDocument()
  expect(screen.queryByText('¿Viste más sitios libres en Calle Feria?')).not.toBeInTheDocument()
  fireEvent.click(confirmar)
  expect(await screen.findByText('Aparcamiento registrado.')).toBeVisible()
  expect(await screen.findByText('Normalmente hay sitio a esta hora')).toBeVisible()
  expect(screen.getByText('Normalmente hay sitio a esta hora · basado en 12 llegadas')).toBeVisible()
  expect(screen.queryByText('Hueco avisado ahora mismo')).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([
    ['/calle/feria/coches/ibiza'], ['/calle/feria/coches/ibiza']
  ])
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  expect(screen.queryByText('¿Viste más sitios libres en Calle Feria?')).not.toBeInTheDocument()
})

it('S2: sin coches enlaza a Mis coches y no intenta aparcar', async () => {
  montar(true)
  await abrirFeria()
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  expect(await screen.findByText('No tienes coches registrados.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Ir a Mis coches' })).toHaveAttribute('href', '/cars')
  expect(postPrivado).not.toHaveBeenCalled()
})

const minuto = 60_000
const lunes = new Date(2026, 5, 15, 23, 50).getTime()
const coche = { _id: 'ibiza', modelo: 'Ibiza' }
const sinSenal = { ...feria, disponibilidad: sinDatos.disponibilidad }
const preguntaHuecos = '¿Viste más sitios libres en Calle Feria?'
const parkUrl = '/calle/feria/coches/ibiza'
const eventosUrl = '/calle/feria/eventos'

function datosPropios(coches, membresia = []) {
  getPrivado.mockImplementation(async (url) => ({ data: url === '/car' ? coches : membresia }))
}

async function confirmarAparcamiento() {
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  fireEvent.change(await screen.findByRole('combobox', { name: 'Elige un coche' }), { target: { value: coche._id } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar aparcamiento' }))
  expect(await screen.findByText('Aparcamiento registrado.')).toBeVisible()
}

it.each([
  ['1', 59_999, false], ['1', minuto, true], ['1b', 0, false], ['1b', minuto, true]
])('S5: nivel %s de hace 9 min más %i ms: pregunta=%s', async (nivel, transcurrido, pregunta) => {
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
  const disponibilidad = nivel === '1' ? { ...feria.disponibilidad, minutos: 9 } : vistos('ninguno', 9)
  datosPropios([coche])
  publico.mockResolvedValueOnce({ data: [{ ...feria, disponibilidad }] }).mockResolvedValue({ data: [feria] })
  montar(true)
  await abrirFeria()
  reloj.mockReturnValue(lunes + transcurrido)
  await confirmarAparcamiento()
  expect(postPrivado.mock.calls).toEqual([[parkUrl]])
  if (pregunta) expect(screen.getByText(preguntaHuecos)).toBeVisible()
  else expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
})

it('S5: un aviso de 9 min recibido 2 s después de pedirlo aún es reciente 60 s después de la petición', async () => {
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
  const reciente = { ...feria, disponibilidad: { ...feria.disponibilidad, minutos: 9 } }
  datosPropios([coche])
  publico.mockImplementationOnce(async () => {
    reloj.mockReturnValue(lunes + 2_000)
    return { data: [reciente] }
  }).mockResolvedValue({ data: [sinSenal] })
  montar(true)
  await abrirFeria()
  reloj.mockReturnValue(lunes + minuto)
  await confirmarAparcamiento()
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([[parkUrl]])
})

it('S5: el servidor puede suprimir la pregunta sin consumir la cuota local diaria', async () => {
  datosPropios([coche])
  publico.mockResolvedValue({ data: [sinSenal] })
  postPrivado.mockResolvedValueOnce({ headers: { 'x-preguntar-huecos': 'no' } })
    .mockResolvedValueOnce({ headers: { 'x-preguntar-huecos': 'si' } })
  montar(true)
  await abrirFeria()
  await confirmarAparcamiento()
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  await confirmarAparcamiento()
  expect(screen.getByText(preguntaHuecos)).toBeVisible()
  expect(postPrivado.mock.calls).toEqual([[parkUrl], [parkUrl]])
})

it('S5: un si explícito del servidor prevalece sobre la edad redondeada de la API pública', async () => {
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
  const redondeado = { ...feria, disponibilidad: { ...feria.disponibilidad, minutos: 9 } }
  datosPropios([coche])
  publico.mockResolvedValueOnce({ data: [redondeado] }).mockResolvedValue({ data: [feria] })
  postPrivado.mockResolvedValueOnce({ headers: { 'x-preguntar-huecos': 'si' } })
  montar(true)
  await abrirFeria()
  reloj.mockReturnValue(lunes + 2_000)
  await confirmarAparcamiento()
  expect(screen.getByText(preguntaHuecos)).toBeVisible()
  expect(postPrivado.mock.calls).toEqual([[parkUrl]])
})

it('S5: Ahora no no escribe un evento y consume el día local solo para esa persona', async () => {
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
  datosPropios([coche])
  publico.mockResolvedValue({ data: [sinSenal] })
  async function aparcarComo(id) {
    const vista = montar(true, { _id: id })
    await abrirFeria()
    await confirmarAparcamiento()
    return vista
  }
  const primera = await aparcarComo('ana')
  const aviso = screen.getByRole('region', { name: preguntaHuecos })
  fireEvent.click(within(aviso).getByRole('button', { name: 'Ahora no' }))
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  primera.unmount()
  const repetida = await aparcarComo('ana')
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  repetida.unmount()
  const otra = await aparcarComo('bea')
  expect(screen.getByText(preguntaHuecos)).toBeVisible()
  otra.unmount()
  reloj.mockReturnValue(lunes + 10 * minuto)
  await aparcarComo('ana')
  expect(screen.getByText(preguntaHuecos)).toBeVisible()
  expect(postPrivado.mock.calls).toEqual(Array.from({ length: 4 }, () => [parkUrl]))
})

it.each([['Ninguno', 'ninguno'], ['1 o 2', 'pocos'], ['Varios', 'varios']])(
  'S5/S8: %s envía %s; un 429 no da las gracias ni deshace el aparcamiento', async (opcion, valor) => {
    datosPropios([coche])
    publico.mockResolvedValue({ data: [sinSenal] })
    postPrivado.mockResolvedValueOnce({}).mockRejectedValueOnce({ response: { status: 429,
      data: { errorMessage: 'Ya has avisado hace poco en esta calle' } } })
    montar(true)
    await abrirFeria()
    expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
    await confirmarAparcamiento()
    const respuesta = () => within(screen.getByRole('region', { name: preguntaHuecos })).getByRole('button', { name: opcion })
    fireEvent.click(respuesta())
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya has avisado hace poco en esta calle')
    expect(screen.getByText('Aparcamiento registrado.')).toBeVisible()
    expect(screen.queryByText(/^Gracias,/)).not.toBeInTheDocument()
    fireEvent.click(respuesta())
    expect(await screen.findByText('Gracias, tus vecinos lo verán en los próximos minutos')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const evento = [eventosUrl, { tipo: 'huecos_vistos', valor }]
    expect(postPrivado.mock.calls).toEqual([[parkUrl], evento, evento])
  }
)

it.each([
  [12 * 60 * minuto, '¿Te vas de Calle Feria?'],
  [12 * 60 * minuto + 1, '¿Sigues aparcado en Calle Feria?'],
  [null, '¿Te vas de Calle Feria?']
])('S9: con %s ms de aparcamiento pregunta %s solo por el coche propio', async (edad, pregunta) => {
  vi.spyOn(Date, 'now').mockReturnValue(lunes)
  datosPropios([{ ...coche, updatedAt: new Date(0).toISOString(),
    ...(edad === null ? {} : { aparcadoDesde: new Date(lunes - edad).toISOString() }) }], [
    { _id: 'feria', coches: [{ _id: coche._id, aparcadoDesde: new Date(0).toISOString() },
      { _id: 'ajeno', modelo: 'Coche de otra persona', matricula: 'AJENO123' }] },
    { _id: 'calle parras', coches: [{ _id: 'ajeno', aparcadoDesde: new Date(0).toISOString() }] }
  ])
  publico.mockResolvedValue({ data: [feria, sinDatos] })
  montar(true)
  const aviso = await screen.findByRole('region', { name: pregunta })
  expect(screen.queryByText(/AJENO123|Coche de otra persona|¿Te vas de Calle Parras|¿Sigues aparcado en Calle Parras/)).not.toBeInTheDocument()
  expect(getPrivado.mock.calls).toEqual([['/car'], ['/calle']])
  expect(deletePrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
  fireEvent.click(within(aviso).getByRole('button', { name: edad > 12 * 60 * minuto ? 'Sigo aparcado' : 'Ahora no' }))
  expect(screen.queryByRole('region', { name: pregunta })).not.toBeInTheDocument()
  expect(deletePrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
})

it('con dos coches aparcados pregunta por uno; al responder aparece el otro', async () => {
  datosPropios([coche, { _id: 'kangoo', modelo: 'Kangoo' }], [
    { _id: 'feria', coches: [coche._id] }, { _id: 'calle parras', coches: ['kangoo'] }
  ])
  publico.mockResolvedValue({ data: [feria, sinDatos] })
  montar(true)
  const primero = await screen.findByRole('region', { name: '¿Te vas de Calle Feria?' })
  expect(screen.getAllByRole('button', { name: 'Me voy' })).toHaveLength(1)
  fireEvent.click(within(primero).getByRole('button', { name: 'Ahora no' }))
  expect(screen.queryByText('¿Te vas de Calle Feria?')).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: '¿Te vas de Calle Parras?' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Me voy' }))
  await waitFor(() => expect(screen.queryByText('¿Te vas de Calle Parras?')).not.toBeInTheDocument())
  expect(deletePrivado.mock.calls).toEqual([['/calle/calle parras/coches/kangoo?soloPropietario=1']])
})

it('Retirar desde la lista privada conserva la URL sin el parámetro del mapa', async () => {
  datosPropios([coche])
  const actualizar = vi.fn()
  render(<MemoryRouter {...OPCIONES_ROUTER}><CarListNombre calleId="feria" cochesAparcados={[coche]} actualizar={actualizar} /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: /Retirar/ }))
  await waitFor(() => expect(actualizar).toHaveBeenCalledOnce())
  expect(deletePrivado).toHaveBeenCalledExactlyOnceWith(parkUrl)
})

it('al superar el límite de movimientos, «Me voy» muestra el mensaje del servidor', async () => {
  const errorMessage = 'Has aparcado y desaparcado demasiadas veces seguidas. Inténtalo de nuevo en unos minutos.'
  datosPropios([coche], [{ _id: 'feria', coches: [coche._id] }])
  publico.mockResolvedValue({ data: [sinSenal] })
  deletePrivado.mockRejectedValueOnce({ response: { status: 429, data: { errorMessage } } })
  montar(true)
  fireEvent.click(await screen.findByRole('button', { name: 'Me voy' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(errorMessage)
})

it('S9: salir requiere coincidencia de id, conserva el aviso si DELETE falla y refresca al liberar', async () => {
  datosPropios([coche, { _id: 'no-aparcado', aparcadoDesde: new Date(0).toISOString() }], [
    { _id: 'feria', coches: [coche._id] }
  ])
  publico.mockResolvedValueOnce({ data: [sinSenal] }).mockResolvedValue({ data: [feria] })
  deletePrivado.mockRejectedValueOnce(new Error('sin conexión'))
  montar(true)
  const pregunta = '¿Te vas de Calle Feria?'
  const salir = within(await screen.findByRole('region', { name: pregunta })).getByRole('button', { name: 'Me voy' })
  expect(screen.queryByText(/¿Sigues aparcado/)).not.toBeInTheDocument()
  fireEvent.click(salir)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido avisar de que te vas.')
  expect(publico).toHaveBeenCalledTimes(1)
  fireEvent.click(salir)
  await waitFor(() => expect(screen.queryByText(pregunta)).not.toBeInTheDocument())
  const salidaPropietarioUrl = '/calle/feria/coches/ibiza?soloPropietario=1'
  expect(deletePrivado.mock.calls).toEqual([[salidaPropietarioUrl], [salidaPropietarioUrl]])
  expect(postPrivado).not.toHaveBeenCalled()
  expect(publico).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })).toBeVisible()
})

it.each(['authToken', null])('S9: un cambio de almacenamiento %s invalida la salida de la sesión anterior', async (key) => {
  datosPropios([coche], [{ _id: 'feria', coches: [coche] }])
  montar(true)
  const pregunta = '¿Te vas de Calle Feria?'
  const aviso = await screen.findByRole('region', { name: pregunta })
  const salir = within(aviso).getByRole('button', { name: 'Me voy' })
  fireEvent(window, new StorageEvent('storage', { key: 'tema' }))
  expect(aviso).toBeVisible()
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key }))
    // La pulsación puede haber quedado en cola antes de retirar el botón del DOM.
    salir.click()
  })
  expect(deletePrivado).not.toHaveBeenCalled()
  expect(postPrivado).not.toHaveBeenCalled()
  expect(screen.queryByRole('region', { name: pregunta })).not.toBeInTheDocument()
  expect(publico).toHaveBeenCalledTimes(1)
})

it('S9: una respuesta privada que llega tras el cambio de sesión no recupera el aviso', async () => {
  let resolverCalles
  getPrivado.mockResolvedValueOnce({ data: [coche] }).mockReturnValueOnce(new Promise((resolve) => {
    resolverCalles = resolve
  }))
  montar(true)
  await waitFor(() => expect(getPrivado.mock.calls).toEqual([['/car'], ['/calle']]))
  fireEvent(window, new StorageEvent('storage', { key: 'authToken' }))
  await act(async () => resolverCalles({ data: [{ _id: 'feria', coches: [coche] }] }))
  expect(screen.queryByRole('button', { name: 'Me voy' })).not.toBeInTheDocument()
  expect(deletePrivado).not.toHaveBeenCalled()
})

it.each([['Sí, había', 'habia_sitio', feria], [
  'No había', 'no_habia_sitio', { ...feria, disponibilidad: vistos('pocos', 2) }
]])('S8/S9: ¿Fuiste? en nivel reciente envía %s tras un error recuperable', async (opcion, tipo, calle) => {
  publico.mockResolvedValue({ data: [calle] })
  postPrivado.mockRejectedValueOnce({ response: { status: 404, data: { errorMessage: 'Calle no encontrada' } } })
  montar(true)
  await abrirFeria()
  const aviso = within(screen.getByRole('region', { name: '¿Había sitio?' }))
  expect(aviso.getByRole('button', { name: 'Sí, había' })).toBeVisible()
  expect(aviso.getByRole('button', { name: 'No había' })).toBeVisible()
  fireEvent.click(aviso.getByRole('button', { name: opcion }))
  expect(await aviso.findByRole('alert')).toHaveTextContent('Calle no encontrada')
  expect(aviso.queryByText('Respuesta registrada.')).not.toBeInTheDocument()
  expect(publico).toHaveBeenCalledTimes(1)
  fireEvent.click(aviso.getByRole('button', { name: opcion }))
  expect(await screen.findByText('Respuesta registrada.')).toBeVisible()
  expect(postPrivado.mock.calls).toEqual([[eventosUrl, { tipo }], [eventosUrl, { tipo }]])
})

it.each([sinSenal, { ...feria, disponibilidad: habitual('normalmente', 12).disponibilidad }])(
  'S9: sin señal reciente la ficha no pide confirmar la llegada', async (calle) => {
    publico.mockResolvedValue({ data: [calle] })
    montar(true)
    await abrirFeria()
    expect(screen.queryByText('¿Había sitio?')).not.toBeInTheDocument()
    expect(postPrivado).not.toHaveBeenCalled()
  }
)

it.each([['2', habitual('normalmente', 12).disponibilidad], ['3', sinSenal.disponibilidad]])(
  'S9: volver de la cuenta con una respuesta elegida no reactiva ¿Fuiste? en nivel %s', async (_, disponibilidad) => {
    publico.mockResolvedValue({ data: [{ ...feria, disponibilidad }] })
    montar(true, { _id: 'ana' }, {
      pathname: '/', search: '?calle=feria', hash: '#ficha', state: { accionPendiente: 'habia_sitio' }
    })
    expect(await screen.findByRole('heading', { name: 'Calle Feria' })).toBeVisible()
    expect(screen.queryByText('¿Había sitio?')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar respuesta' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aparcar aquí' })).toBeVisible()
    expect(postPrivado).not.toHaveBeenCalled()
  }
)

it.each([
  ['otro tipo', feria.disponibilidad, vistos('pocos', 1)],
  ['un momento estimado a más de 2 min', feria.disponibilidad, { ...feria.disponibilidad, minutos: 5 }],
  ['otro valor', vistos('pocos', 0), vistos('varios', 0)]
])('S2: tras responder ¿Fuiste?, un refresco con %s permite responder de nuevo', async (_, inicial, siguiente) => {
  publico.mockResolvedValueOnce({ data: [{ ...feria, disponibilidad: inicial }] })
    .mockResolvedValue({ data: [{ ...feria, disponibilidad: siguiente }] })
  montar(true)
  await abrirFeria()
  fireEvent.click(within(screen.getByRole('region', { name: '¿Había sitio?' })).getByRole('button', { name: 'Sí, había' }))
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  const aviso = within(await screen.findByRole('region', { name: '¿Había sitio?' }))
  expect(await aviso.findByRole('button', { name: 'No había' })).toBeVisible()
  expect(aviso.queryByText('Respuesta registrada.')).not.toBeInTheDocument()
  fireEvent.click(aviso.getByRole('button', { name: 'No había' }))
  expect(await screen.findByText('Respuesta registrada.')).toBeVisible()
  expect(postPrivado.mock.calls).toEqual([[eventosUrl, { tipo: 'habia_sitio' }], [eventosUrl, { tipo: 'no_habia_sitio' }]])
})

it('S2: tras responder ¿Fuiste?, un refresco con la misma señal mantiene el agradecimiento', async () => {
  publico.mockResolvedValue({ data: [feria] })
  montar(true)
  await abrirFeria()
  fireEvent.click(within(screen.getByRole('region', { name: '¿Había sitio?' })).getByRole('button', { name: 'Sí, había' }))
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  await act(async () => {})
  expect(screen.getByText('Respuesta registrada.')).toBeVisible()
  expect(screen.queryByRole('button', { name: /había sitio/i })).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([[eventosUrl, { tipo: 'habia_sitio' }]])
})

function visibilidad(estado) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(estado)
  fireEvent(document, new Event('visibilitychange'))
}

it('S3: si falla la lectura de coches, el aviso de salida se reintenta al volver a la pestaña', async () => {
  datosPropios([coche], [{ _id: 'feria', coches: [coche._id] }])
  getPrivado.mockRejectedValueOnce(new Error('sin conexión'))
  montar(true)
  await waitFor(() => expect(getPrivado.mock.calls).toEqual([['/car']]))
  await act(async () => {})
  visibilidad('hidden')
  expect(getPrivado.mock.calls).toEqual([['/car']])
  visibilidad('visible')
  expect(await screen.findByRole('region', { name: '¿Te vas de Calle Feria?' })).toBeVisible()
  expect(getPrivado.mock.calls).toEqual([['/car'], ['/car'], ['/calle']])
  visibilidad('visible')
  await act(async () => {})
  expect(getPrivado.mock.calls).toEqual([['/car'], ['/car'], ['/calle']])
  expect(deletePrivado).not.toHaveBeenCalled()
})

it('S3: si falla la lectura de calles, no avisa con una sola lectura y reintenta ambas tras refrescar el mapa', async () => {
  datosPropios([coche], [{ _id: 'feria', coches: [coche._id] }])
  getPrivado.mockResolvedValueOnce({ data: [coche] }).mockRejectedValueOnce(new Error('sin conexión'))
  montar(true)
  await abrirFeria()
  await waitFor(() => expect(getPrivado.mock.calls).toEqual([['/car'], ['/calle']]))
  expect(screen.queryByRole('region', { name: '¿Te vas de Calle Feria?' })).not.toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('region', { name: '¿Había sitio?' })).getByRole('button', { name: 'Sí, había' }))
  expect(await screen.findByRole('region', { name: '¿Te vas de Calle Feria?' })).toBeVisible()
  expect(getPrivado.mock.calls).toEqual([['/car'], ['/calle'], ['/car'], ['/calle']])
  expect(publico).toHaveBeenCalledTimes(2)
  expect(deletePrivado).not.toHaveBeenCalled()
})

it('S3: al desmontar deja de escuchar la visibilidad', async () => {
  getPrivado.mockRejectedValue(new Error('sin conexión'))
  const vista = montar(true)
  await waitFor(() => expect(getPrivado).toHaveBeenCalledOnce())
  await act(async () => {})
  vista.unmount()
  visibilidad('visible')
  await act(async () => {})
  expect(getPrivado).toHaveBeenCalledOnce()
})

it('S6: con un si del servidor la cuota diaria sigue impidiendo una segunda pregunta el mismo día', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(lunes)
  datosPropios([coche])
  publico.mockResolvedValue({ data: [sinSenal] })
  postPrivado.mockResolvedValue({ headers: { 'x-preguntar-huecos': 'si' } })
  montar(true)
  await abrirFeria()
  await confirmarAparcamiento()
  expect(screen.getByText(preguntaHuecos)).toBeVisible()
  fireEvent.click(within(screen.getByRole('region', { name: preguntaHuecos })).getByRole('button', { name: 'Ahora no' }))
  await confirmarAparcamiento()
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([[parkUrl], [parkUrl]])
})

it.each(['SI', 'maybe'])('S6: una cabecera desconocida (%s) usa la estimación local', async (valor) => {
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
  const redondeado = { ...feria, disponibilidad: { ...feria.disponibilidad, minutos: 9 } }
  datosPropios([coche])
  publico.mockResolvedValueOnce({ data: [redondeado] }).mockResolvedValue({ data: [feria] })
  postPrivado.mockResolvedValueOnce({ headers: { 'x-preguntar-huecos': valor } })
  montar(true)
  await abrirFeria()
  reloj.mockReturnValue(lunes + 2_000)
  await confirmarAparcamiento()
  expect(screen.queryByText(preguntaHuecos)).not.toBeInTheDocument()
  expect(postPrivado.mock.calls).toEqual([[parkUrl]])
})

it.each([[4, minuto], [9, 6 * minuto]])(
  'S2: el mismo aviso que envejece de 3 a %i min mantiene el agradecimiento de ¿Había sitio?', async (minutos, transcurrido) => {
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(lunes)
    publico.mockResolvedValueOnce({ data: [{ ...feria, disponibilidad: { ...feria.disponibilidad, minutos: 3 } }] })
      .mockImplementation(async () => {
        reloj.mockReturnValue(lunes + transcurrido)
        return { data: [{ ...feria, disponibilidad: { ...feria.disponibilidad, minutos } }] }
      })
    montar(true)
    await abrirFeria()
    fireEvent.click(within(screen.getByRole('region', { name: '¿Había sitio?' })).getByRole('button', { name: 'Sí, había' }))
    await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
    const ficha = within(screen.getByRole('region', { name: 'Calle Feria' }))
    expect(await ficha.findByText(`Hueco avisado hace ${minutos} min`)).toBeVisible()
    expect(ficha.getAllByText(new RegExp(`${minutos} min`))).toHaveLength(1)
    expect(ficha.getByText('Avisado por un vecino')).toBeVisible()
    expect(ficha.getByText('Respuesta registrada.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /había sitio/i })).not.toBeInTheDocument()
    expect(postPrivado.mock.calls).toEqual([[eventosUrl, { tipo: 'habia_sitio' }]])
  }
)

class FakeEventSource {
  static instancias = []
  constructor(url, opciones) {
    this.url = url
    this.opciones = opciones
    this.cerrada = false
    this.oyentes = new Map()
    FakeEventSource.instancias.push(this)
  }
  addEventListener(tipo, oyente) {
    if (!this.oyentes.has(tipo)) this.oyentes.set(tipo, new Set())
    this.oyentes.get(tipo).add(oyente)
  }
  removeEventListener(tipo, oyente) {
    this.oyentes.get(tipo)?.delete(oyente)
  }
  emitir(tipo, data) {
    if (this.cerrada) return
    act(() => this.oyentes.get(tipo)?.forEach((oyente) => oyente(new MessageEvent(tipo, { data }))))
  }
  close() {
    this.cerrada = true
  }
}

function conCambios() {
  FakeEventSource.instancias = []
  vi.stubGlobal('EventSource', FakeEventSource)
}
const fuenteCambios = () => FakeEventSource.instancias.at(-1)
// Un error cierra la conexión y el mapa abre otra tras 4-6 s (5 s con variación).
// Solo se simula el temporizador de esa espera; el resto sigue con tiempo real.
function reabrirTrasError() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  fuenteCambios().emitir('error')
  act(() => vi.advanceTimersByTime(6_000))
  vi.useRealTimers()
  fuenteCambios().emitir('open')
}
const marcadorFeria = (texto) => within(screen.getByRole('region', { name: 'Mapa de calles' }))
  .findByRole('button', { name: `Calle Feria: ${texto}` })
const pocosFeria = { ...feria, disponibilidad: vistos('pocos', 1) }

it('S7: un cambio vuelve a leer la lista pública sin quitar los marcadores ni avisar a AvisosAparcados', async () => {
  conCambios()
  datosPropios([coche], [{ _id: 'feria', coches: [coche._id] }])
  getPrivado.mockRejectedValueOnce(new Error('sin conexión'))
  let resolver
  publico.mockResolvedValueOnce({ data: [feria] })
    .mockReturnValueOnce(new Promise((resolve) => { resolver = resolve }))
  montar(true)
  expect(await marcadorFeria('Hueco avisado hace 0 min')).toBeVisible()
  await waitFor(() => expect(getPrivado).toHaveBeenCalledOnce())
  expect(FakeEventSource.instancias).toHaveLength(1)
  expect(fuenteCambios().url).toBe(`${privado.defaults.baseURL}/calle/publico/cambios`)
  expect(fuenteCambios().opciones?.withCredentials ?? false).toBe(false)
  fuenteCambios().emitir('cambio', '{}')
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  expect(publico.mock.calls.map(([url]) => url)).toEqual(['/calle/publico', '/calle/publico'])
  expect(screen.getByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })).toBeVisible()
  expect(screen.queryByText('Cargando calles…')).not.toBeInTheDocument()
  await act(async () => resolver({ data: [pocosFeria] }))
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  expect(getPrivado).toHaveBeenCalledOnce()
  expect(screen.queryByRole('region', { name: '¿Te vas de Calle Feria?' })).not.toBeInTheDocument()
})

it('S7: vuelve a leer al reabrir la conexión tras un error, no en la primera apertura', async () => {
  conCambios()
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValue({ data: [pocosFeria] })
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('open')
  await act(async () => {})
  expect(publico).toHaveBeenCalledOnce()
  reabrirTrasError()
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  expect(publico).toHaveBeenCalledTimes(2)
})

it('S7: vuelve a leer al volver a la pestaña', async () => {
  conCambios()
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValue({ data: [pocosFeria] })
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  visibilidad('hidden')
  await act(async () => {})
  expect(publico).toHaveBeenCalledOnce()
  visibilidad('visible')
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  expect(publico).toHaveBeenCalledTimes(2)
})

it('S7: vuelve a leer cada 60 s mientras la pestaña está visible', async () => {
  conCambios()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  try {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValue({ data: [pocosFeria] })
    montar()
    await marcadorFeria('Hueco avisado hace 0 min')
    act(() => vi.advanceTimersByTime(59_999))
    expect(publico).toHaveBeenCalledOnce()
    act(() => vi.advanceTimersByTime(1))
    expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
    expect(publico).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

it('S7/S9: si falla una lectura en segundo plano conserva los marcadores y avisa sin mostrar error', async () => {
  conCambios()
  publico.mockResolvedValueOnce({ data: [feria] }).mockRejectedValueOnce(new Error('sin conexión'))
    .mockResolvedValue({ data: [pocosFeria] })
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('cambio', '{}')
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  await act(async () => {})
  expect(screen.getByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByText('Sin conexión')).toBeVisible()
  fuenteCambios().emitir('cambio', '{}')
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  expect(screen.queryByText('Sin conexión')).not.toBeInTheDocument()
})

it('S7: un cambio no vuelve a montar la ficha abierta', async () => {
  conCambios()
  datosPropios([coche])
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValue({ data: [pocosFeria] })
  montar(true)
  await abrirFeria()
  const titulo = screen.getByRole('heading', { name: 'Calle Feria' })
  fireEvent.click(screen.getByRole('button', { name: 'Aparcar aquí' }))
  const selector = await screen.findByRole('combobox', { name: 'Elige un coche' })
  fireEvent.change(selector, { target: { value: coche._id } })
  fuenteCambios().emitir('cambio', '{}')
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Calle Feria' })).toBe(titulo)
  expect(screen.getByRole('combobox', { name: 'Elige un coche' })).toBe(selector)
  expect(selector).toHaveValue(coche._id)
  expect(postPrivado).not.toHaveBeenCalled()
})

it('S7: al desmontar cierra la conexión de cambios', async () => {
  conCambios()
  const vista = montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  const fuente = fuenteCambios()
  expect(fuente.cerrada).toBe(false)
  vista.unmount()
  expect(fuente.cerrada).toBe(true)
  visibilidad('visible')
  await act(async () => {})
  expect(publico).toHaveBeenCalledOnce()
})

it('S7: sin EventSource el mapa carga como antes', async () => {
  vi.stubGlobal('EventSource', undefined)
  montar()
  expect(await marcadorFeria('Hueco avisado hace 0 min')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(publico.mock.calls.map(([url]) => url)).toEqual(['/calle/publico'])
})

function diferida() {
  let resolver
  let rechazar
  const promesa = new Promise((resolve, reject) => { resolver = resolve; rechazar = reject })
  return { promesa, resolver, rechazar }
}
const variosFeria = { ...feria, disponibilidad: vistos('varios', 2) }

// Ráfaga de disparadores en vivo: 10 cambios, volver a la pestaña y una reapertura tras error.
function rafaga() {
  for (let i = 0; i < 10; i++) fuenteCambios().emitir('cambio', '{}')
  visibilidad('visible')
  reabrirTrasError()
}

it('S13: una ráfaga no aborta la lectura lenta y deja una sola lectura más con los últimos datos', async () => {
  conCambios()
  const lenta = diferida()
  publico.mockResolvedValueOnce({ data: [feria] }).mockReturnValueOnce(lenta.promesa)
    .mockResolvedValueOnce({ data: [pocosFeria] })
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('cambio', '{}')
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  rafaga()
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(2)
  expect(publico.mock.calls[1][1].signal.aborted).toBe(false)
  expect(screen.getByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })).toBeVisible()
  await act(async () => lenta.resolver({ data: [variosFeria] }))
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(3)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('S13: si la lectura lenta falla conserva los marcadores sin aviso y la lectura pendiente se hace igual', async () => {
  conCambios()
  const lenta = diferida()
  const siguiente = diferida()
  publico.mockResolvedValueOnce({ data: [feria] }).mockReturnValueOnce(lenta.promesa)
    .mockReturnValueOnce(siguiente.promesa)
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('cambio', '{}')
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  rafaga()
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(2)
  expect(publico.mock.calls[1][1].signal.aborted).toBe(false)
  await act(async () => lenta.rechazar(new Error('sin conexión')))
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(3))
  expect(screen.getByRole('button', { name: 'Calle Feria: Hueco avisado hace 0 min' })).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByText('Cargando calles…')).not.toBeInTheDocument()
  await act(async () => siguiente.resolver({ data: [pocosFeria] }))
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(3)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('S13: un refresco tras aparcar que falla muestra su error aunque lleguen cambios en vivo', async () => {
  conCambios()
  datosPropios([coche])
  const refresco = diferida()
  const enVivo = diferida()
  publico.mockResolvedValueOnce({ data: [feria] }).mockReturnValueOnce(refresco.promesa)
    .mockReturnValueOnce(enVivo.promesa)
  montar(true)
  await abrirFeria()
  await confirmarAparcamiento()
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  rafaga()
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(2)
  expect(publico.mock.calls[1][1].signal.aborted).toBe(false)
  await act(async () => refresco.rechazar(new Error('sin conexión')))
  expect(await screen.findByText('No se han podido cargar las calles.')).toBeVisible()
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(3))
  await act(async () => enVivo.rechazar(new Error('sin conexión')))
  expect(screen.getByText('No se han podido cargar las calles.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeVisible()
  expect(publico).toHaveBeenCalledTimes(3)
})

it('S13: un disparador en vivo sin lectura en curso empieza una lectura enseguida', async () => {
  conCambios()
  publico.mockResolvedValueOnce({ data: [feria] }).mockResolvedValueOnce({ data: [variosFeria] })
    .mockResolvedValue({ data: [pocosFeria] })
  montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('cambio', '{}')
  expect(await marcadorFeria('Un vecino vio varios huecos hace 2 min')).toBeVisible()
  fuenteCambios().emitir('cambio', '{}')
  expect(await marcadorFeria('Un vecino vio 1-2 huecos hace 1 min')).toBeVisible()
  expect(publico).toHaveBeenCalledTimes(3)
})

it('S13: al desmontar con una lectura en vivo pendiente no empieza otra', async () => {
  conCambios()
  const lenta = diferida()
  publico.mockResolvedValueOnce({ data: [feria] }).mockReturnValueOnce(lenta.promesa)
    .mockResolvedValue({ data: [pocosFeria] })
  const vista = montar()
  await marcadorFeria('Hueco avisado hace 0 min')
  fuenteCambios().emitir('cambio', '{}')
  await waitFor(() => expect(publico).toHaveBeenCalledTimes(2))
  fuenteCambios().emitir('cambio', '{}')
  vista.unmount()
  expect(publico.mock.calls[1][1].signal.aborted).toBe(true)
  await act(async () => lenta.resolver({ data: [variosFeria] }))
  await act(async () => {})
  expect(publico).toHaveBeenCalledTimes(2)
})
