import userEvent from '@testing-library/user-event'
import { act, render, screen, waitFor, within } from '../../test/utils'
import { mockUser } from '../../test/mocks/handlers'
import { AuthWrapper } from '../../context/auth.context'
import { borrarCuentaService, cambiarContrasenaService, verifyService } from '../../services/auth.service'
import { CLAVE_TEMA } from '../../utils/tema'
import App from '../../App'

vi.mock('../../pages/Mapa', () => ({ default: () => <h1>Mapa del barrio</h1> }))
vi.mock('../../services/auth.service', () => ({
  verifyService: vi.fn(),
  loginService: vi.fn(),
  signupService: vi.fn(),
  cambiarContrasenaService: vi.fn(),
  borrarCuentaService: vi.fn()
}))
vi.mock('../../services/calles.service', () => ({ getCallesFavoritas: vi.fn(async () => ({ data: [] })) }))
vi.mock('../../services/cars.service', () => ({ getAllCarsService: vi.fn(async () => ({ data: [] })) }))

const ACTUAL = 'Actual-123'
const NUEVA = 'Nueva-4567'
const CLAVE_PREGUNTA = `mapa-pregunta-huecos:${mockUser._id}`
const rechazo = (status, errorMessage) =>
  Object.assign(new Error('fallo'), { response: { status, data: { errorMessage } } })
const pendiente = () => {
  let resolver, rechazar
  const promesa = new Promise((resolve, reject) => {
    resolver = resolve
    rechazar = reject
  })
  return { promesa, resolver, rechazar }
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  localStorage.setItem('authToken', 'token-viejo')
  verifyService.mockResolvedValue({ data: mockUser })
})

async function montar() {
  const usuario = userEvent.setup()
  render(<AuthWrapper><App /></AuthWrapper>, { initialEntries: ['/profile'] })
  const seccion = within(await screen.findByRole('region', { name: 'Tu cuenta' }))
  return { usuario, seccion }
}

async function abrirContrasena() {
  const { usuario, seccion } = await montar()
  await usuario.click(seccion.getByRole('button', { name: 'Cambiar contraseña' }))
  return {
    usuario,
    seccion,
    actual: seccion.getByLabelText('Contraseña actual'),
    nueva: seccion.getByLabelText('Contraseña nueva'),
    repetir: seccion.getByLabelText('Repite la contraseña nueva'),
    enviar: seccion.getByRole('button', { name: 'Guardar contraseña' }),
    cancelar: seccion.getByRole('button', { name: 'Cancelar' })
  }
}

async function rellenarContrasena(repetida = NUEVA) {
  const f = await abrirContrasena()
  await f.usuario.type(f.actual, ACTUAL)
  await f.usuario.type(f.nueva, NUEVA)
  await f.usuario.type(f.repetir, repetida)
  return f
}

async function abrirBorrado() {
  const { usuario, seccion } = await montar()
  await usuario.click(seccion.getByRole('button', { name: 'Borrar cuenta' }))
  return {
    usuario,
    seccion,
    clave: seccion.getByLabelText('Contraseña'),
    confirmar: seccion.getByRole('checkbox', { name: 'Entiendo que mi cuenta se borrará para siempre' }),
    enviar: seccion.getByRole('button', { name: 'Borrar mi cuenta para siempre' }),
    cancelar: seccion.getByRole('button', { name: 'Cancelar' })
  }
}

async function rellenarBorrado() {
  const f = await abrirBorrado()
  await f.usuario.type(f.clave, ACTUAL)
  await f.usuario.click(f.confirmar)
  return f
}

describe('Cambiar contraseña', () => {
  it('pide la actual y la nueva dos veces, con los campos preparados para el gestor de contraseñas', async () => {
    const { actual, nueva, repetir } = await abrirContrasena()
    expect(actual).toHaveFocus()
    expect(actual).toHaveAttribute('autocomplete', 'current-password')
    for (const campo of [nueva, repetir]) expect(campo).toHaveAttribute('autocomplete', 'new-password')
    for (const campo of [actual, nueva, repetir]) {
      expect(campo).toHaveAttribute('type', 'password')
      expect(campo).toBeRequired()
    }
    expect(nueva).toHaveAccessibleDescription(/Mínimo 8 caracteres/)
  })

  it('guarda el token nuevo, avisa, conserva la sesión y no deja las contraseñas en el formulario', async () => {
    cambiarContrasenaService.mockResolvedValue({ data: { authToken: 'token-nuevo' } })
    const { usuario, seccion, enviar } = await rellenarContrasena()
    await usuario.click(enviar)

    expect(await seccion.findByRole('status')).toHaveTextContent('Contraseña cambiada. Hemos cerrado tus demás sesiones.')
    expect(cambiarContrasenaService).toHaveBeenCalledExactlyOnceWith({ passwordActual: ACTUAL, passwordNueva: NUEVA })
    expect(localStorage.getItem('authToken')).toBe('token-nuevo')
    expect(screen.getByRole('heading', { name: 'Perfil' })).toBeVisible()
    const abrir = seccion.getByRole('button', { name: 'Cambiar contraseña' })
    expect(abrir).toHaveFocus()
    await usuario.click(abrir)
    expect(seccion.getByLabelText('Contraseña actual')).toHaveValue('')
    expect(seccion.getByLabelText('Contraseña nueva')).toHaveValue('')
    expect(seccion.getByRole('status')).toBeEmptyDOMElement()
  })

  it('no envía nada si las contraseñas nuevas no coinciden', async () => {
    const { usuario, seccion, enviar, repetir } = await rellenarContrasena('Otra-4567')
    await usuario.click(enviar)
    expect(seccion.getByRole('alert')).toHaveTextContent('Las contraseñas nuevas no coinciden.')
    expect(repetir).toHaveFocus()
    expect(cambiarContrasenaService).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'La contraseña nueva tiene que ser distinta de la actual', 'nueva'],
    [403, 'La contraseña actual no es correcta', 'actual'],
    [429, 'Demasiados intentos. Inténtalo de nuevo más tarde.', 'actual']
  ])('muestra el mensaje del servidor con un %i y mantiene la sesión', async (status, mensaje, campo) => {
    cambiarContrasenaService.mockRejectedValue(rechazo(status, mensaje))
    const f = await rellenarContrasena()
    await f.usuario.click(f.enviar)
    expect(await f.seccion.findByRole('alert')).toHaveTextContent(mensaje)
    expect(f[campo]).toHaveFocus()
    expect(f[campo]).toBeInvalid()
    expect(f[campo === 'nueva' ? 'actual' : 'nueva']).toBeValid()
    expect(f.enviar).toBeEnabled()
    expect(localStorage.getItem('authToken')).toBe('token-viejo')
  })

  it('ante un fallo de red avisa sin salir del perfil ni escribir las contraseñas en la consola', async () => {
    const espias = ['log', 'error', 'warn'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    try {
      cambiarContrasenaService.mockRejectedValue(
        Object.assign(new Error('Network Error'), { config: { data: ACTUAL } }))
      const { usuario, seccion, enviar } = await rellenarContrasena()
      await usuario.click(enviar)
      expect(await seccion.findByRole('alert')).toHaveTextContent('No hemos podido confirmar el cambio. Inténtalo de nuevo.')
      for (const espia of espias) expect(espia).not.toHaveBeenCalled()
    } finally {
      espias.forEach((espia) => espia.mockRestore())
    }
  })

  it('con un 401 cierra la sesión y pide entrar', async () => {
    cambiarContrasenaService.mockRejectedValue(rechazo(401, 'Token no válido'))
    const { usuario, enviar } = await rellenarContrasena()
    await usuario.click(enviar)
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeVisible()
    expect(localStorage.getItem('authToken')).toBeNull()
  })

  it('un 401 tardío conserva la sesión si el token cambió tras el envío', async () => {
    const { promesa, rechazar } = pendiente()
    cambiarContrasenaService.mockReturnValue(promesa)
    const { usuario, enviar } = await rellenarContrasena()
    await usuario.click(enviar)
    expect(cambiarContrasenaService).toHaveBeenCalledExactlyOnceWith({ passwordActual: ACTUAL, passwordNueva: NUEVA })
    localStorage.setItem('authToken', 'token-de-otra-cuenta')
    await act(async () => rechazar(rechazo(401, 'Token no válido')))
    expect(localStorage.getItem('authToken')).toBe('token-de-otra-cuenta')
    expect(screen.getByRole('heading', { name: 'Perfil' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Entrar' })).not.toBeInTheDocument()
    expect(verifyService).toHaveBeenCalledTimes(1)
  })

  it('mientras se envía no se puede repetir, cancelar ni cerrar con Escape', async () => {
    const { promesa, resolver } = pendiente()
    cambiarContrasenaService.mockReturnValue(promesa)
    const { usuario, enviar, cancelar, actual, seccion } = await rellenarContrasena()
    await usuario.click(enviar)
    expect(enviar).toBeDisabled()
    expect(cancelar).toBeDisabled()
    await usuario.click(actual)
    await usuario.keyboard('{Escape}{Enter}')
    expect(actual).toBeInTheDocument()
    expect(cambiarContrasenaService).toHaveBeenCalledTimes(1)
    await act(async () => resolver({ data: { authToken: 'token-nuevo' } }))
    expect(seccion.getByRole('button', { name: 'Cambiar contraseña' })).toBeVisible()
  })

  it.each([
    ['cierra otra vez la sesión', null],
    ['entra con otra cuenta', 'token-de-otra-cuenta']
  ])('una respuesta tardía no pisa la sesión si mientras tanto %s', async (_, tokenVigente) => {
    const { promesa, resolver } = pendiente()
    cambiarContrasenaService.mockReturnValue(promesa)
    const { usuario, enviar } = await rellenarContrasena()
    await usuario.click(enviar)
    if (tokenVigente) localStorage.setItem('authToken', tokenVigente)
    else localStorage.removeItem('authToken')
    await act(async () => resolver({ data: { authToken: 'token-nuevo' } }))
    expect(localStorage.getItem('authToken')).toBe(tokenVigente)
  })

  it('guarda el token nuevo aunque se haya salido del perfil antes de la respuesta', async () => {
    const { promesa, resolver } = pendiente()
    cambiarContrasenaService.mockReturnValue(promesa)
    const { usuario, enviar } = await rellenarContrasena()
    await usuario.click(enviar)
    await usuario.click(screen.getByRole('link', { name: 'Mapa' }))
    expect(screen.getByRole('heading', { name: 'Mapa del barrio' })).toBeVisible()
    await act(async () => resolver({ data: { authToken: 'token-nuevo' } }))
    expect(localStorage.getItem('authToken')).toBe('token-nuevo')
  })

  it.each(['Cancelar', 'Escape'])('%s cierra el formulario, lo vacía y devuelve el foco', async (via) => {
    const { usuario, seccion, cancelar } = await rellenarContrasena()
    if (via === 'Escape') await usuario.keyboard('{Escape}')
    else await usuario.click(cancelar)
    const abrir = seccion.getByRole('button', { name: 'Cambiar contraseña' })
    expect(abrir).toHaveFocus()
    await usuario.click(abrir)
    expect(seccion.getByLabelText('Contraseña actual')).toHaveValue('')
    expect(cambiarContrasenaService).not.toHaveBeenCalled()
  })
})

describe('Borrar cuenta', () => {
  it('explica en un paso aparte qué se borra y que no se puede deshacer', async () => {
    const { seccion, clave, confirmar } = await abrirBorrado()
    expect(seccion.getByRole('heading', { name: 'Borrar cuenta' })).toHaveFocus()
    expect(seccion.getByText(/tu usuario, tu correo, tus calles favoritas, tus coches y todos tus avisos/)).toBeVisible()
    expect(seccion.getByText(/No se puede deshacer/)).toBeVisible()
    expect(clave).toHaveAttribute('autocomplete', 'current-password')
    expect(clave).toBeRequired()
    expect(confirmar).toBeRequired()
    expect(confirmar).not.toBeChecked()
    expect(borrarCuentaService).not.toHaveBeenCalled()
  })

  it('no envía nada sin la contraseña o sin la confirmación', async () => {
    const { usuario, clave, confirmar, enviar } = await abrirBorrado()
    await usuario.click(confirmar)
    await usuario.click(enviar)
    await usuario.click(confirmar)
    await usuario.type(clave, `${ACTUAL}{Enter}`)
    await usuario.click(enviar)
    expect(borrarCuentaService).not.toHaveBeenCalled()
  })

  it('borra la cuenta, limpia los datos del usuario, conserva los del dispositivo y vuelve al mapa sin sesión', async () => {
    borrarCuentaService.mockResolvedValue({ data: { message: 'Cuenta borrada' } })
    localStorage.setItem(CLAVE_PREGUNTA, 'hoy')
    localStorage.setItem('mapa-pregunta-huecos:otra-persona', 'hoy')
    localStorage.setItem(CLAVE_TEMA, 'dark')
    const { usuario, enviar } = await rellenarBorrado()
    await usuario.click(enviar)

    expect(await screen.findByRole('heading', { name: 'Mapa del barrio' })).toBeVisible()
    expect(borrarCuentaService).toHaveBeenCalledExactlyOnceWith(ACTUAL)
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeVisible()
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(localStorage.getItem(CLAVE_PREGUNTA)).toBeNull()
    expect(localStorage.getItem('mapa-pregunta-huecos:otra-persona')).toBe('hoy')
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('dark')
  })

  it.each([
    [400, 'Falta la contraseña'],
    [403, 'La contraseña actual no es correcta'],
    [409, 'Eres el único administrador: nombra a otro antes de borrar tu cuenta'],
    [429, 'Demasiados intentos. Inténtalo de nuevo más tarde.']
  ])('muestra el mensaje del servidor con un %i y no toca la sesión ni los datos', async (status, mensaje) => {
    borrarCuentaService.mockRejectedValue(rechazo(status, mensaje))
    localStorage.setItem(CLAVE_PREGUNTA, 'hoy')
    const { usuario, seccion, enviar, clave } = await rellenarBorrado()
    await usuario.click(enviar)
    expect(await seccion.findByRole('alert')).toHaveTextContent(mensaje)
    expect(clave).toHaveFocus()
    expect(enviar).toBeEnabled()
    expect(localStorage.getItem('authToken')).toBe('token-viejo')
    expect(localStorage.getItem(CLAVE_PREGUNTA)).toBe('hoy')
  })

  it('ante un error inesperado no da la cuenta por borrada', async () => {
    borrarCuentaService.mockRejectedValue(rechazo(500, 'detalle interno'))
    const { usuario, seccion, enviar } = await rellenarBorrado()
    await usuario.click(enviar)
    expect(await seccion.findByRole('alert')).toHaveTextContent('No hemos podido confirmar el borrado. Inténtalo de nuevo.')
    expect(localStorage.getItem('authToken')).toBe('token-viejo')
  })

  it('mientras se borra no se puede repetir ni cancelar', async () => {
    borrarCuentaService.mockReturnValue(pendiente().promesa)
    const { usuario, enviar, cancelar, clave } = await rellenarBorrado()
    await usuario.click(enviar)
    expect(enviar).toBeDisabled()
    expect(cancelar).toBeDisabled()
    await usuario.click(clave)
    await usuario.keyboard('{Escape}{Enter}')
    expect(clave).toBeInTheDocument()
    expect(borrarCuentaService).toHaveBeenCalledTimes(1)
  })

  it('una respuesta tardía no cierra la sesión de otra cuenta', async () => {
    const { promesa, resolver } = pendiente()
    borrarCuentaService.mockReturnValue(promesa)
    localStorage.setItem(CLAVE_PREGUNTA, 'hoy')
    const { usuario, enviar } = await rellenarBorrado()
    await usuario.click(enviar)
    localStorage.setItem('authToken', 'token-de-otra-cuenta')
    await act(async () => resolver({ data: { message: 'Cuenta borrada' } }))
    await waitFor(() => expect(localStorage.getItem(CLAVE_PREGUNTA)).toBeNull())
    expect(localStorage.getItem('authToken')).toBe('token-de-otra-cuenta')
  })

  it.each(['Cancelar', 'Escape'])('%s abandona el borrado, vacía la contraseña y devuelve el foco', async (via) => {
    const { usuario, seccion, cancelar } = await rellenarBorrado()
    if (via === 'Escape') await usuario.keyboard('{Escape}')
    else await usuario.click(cancelar)
    const abrir = seccion.getByRole('button', { name: 'Borrar cuenta' })
    expect(abrir).toHaveFocus()
    await usuario.click(abrir)
    expect(seccion.getByLabelText('Contraseña')).toHaveValue('')
    expect(seccion.getByRole('checkbox')).not.toBeChecked()
    expect(borrarCuentaService).not.toHaveBeenCalled()
  })
})
