import userEvent from '@testing-library/user-event'
import { fireEvent, render, renderListaPrivada, screen, waitFor, within } from '../../test/utils'
import { verifyService } from '../../services/auth.service'
import { simularDialogoNativo } from '../../pages/calles/simularDialogoNativo.test-utils'
import { createCarsService, deleteCarsService, getAllCarsService, updateCarsService } from '../../services/cars.service'
import CarList from './CarList'

vi.mock('../../services/auth.service', () => ({ verifyService: vi.fn() }))
vi.mock('../../services/cars.service', () => ({
  createCarsService: vi.fn(),
  deleteCarsService: vi.fn(),
  getAllCarsService: vi.fn(),
  updateCarsService: vi.fn()
}))

simularDialogoNativo()

describe('S1: carga de coches', () => {
  beforeEach(() => {
    getAllCarsService.mockReset()
    localStorage.setItem('authToken', 'sesion-de-prueba')
    verifyService.mockResolvedValue({ data: { _id: 'usuario' } })
  })
  afterEach(() => {
    getAllCarsService.mockReset()
    localStorage.removeItem('authToken')
  })

  it('muestra un fallo de red y reintenta en la misma página', async () => {
    getAllCarsService.mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce({ data: [{ _id: 'ibiza', modelo: 'Ibiza' }] })
    renderListaPrivada(<CarList />, '/cars')

    expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido cargar tus coches.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText('Coches registrados: 0')).not.toBeInTheDocument()
    expect(localStorage.getItem('authToken')).toBe('sesion-de-prueba')
    expect(getAllCarsService).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'Ibiza' })).toBeVisible()
    expect(screen.getByText('Coches registrados: 1')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/cars')
    expect(getAllCarsService).toHaveBeenCalledTimes(2)
  })

  it('un 401 de la sesión vigente cierra sesión y abre Entrar', async () => {
    getAllCarsService.mockRejectedValueOnce({ response: { status: 401 } })
    renderListaPrivada(<CarList />, '/cars')

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeVisible()
    expect(window.location.pathname).toBe('/login')
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    expect(getAllCarsService).toHaveBeenCalledTimes(1)
  })

  it('un 401 de la sesión anterior no cierra la sesión nueva', async () => {
    let rechazar
    getAllCarsService.mockImplementationOnce(() => new Promise((_, reject) => { rechazar = reject }))
      .mockResolvedValueOnce({ data: [{ _id: 'nuevo', modelo: 'León' }] })
    renderListaPrivada(<CarList />, '/cars')

    // antes se ve el estado «Comprobando tu sesión…», así que se espera a este por su texto
    expect(await screen.findByText('Cargando coches…')).toHaveAttribute('role', 'status')
    localStorage.setItem('authToken', 'sesion-nueva')
    rechazar({ response: { status: 401 } })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido cargar tus coches.')
    expect(window.location.pathname).toBe('/cars')
    expect(screen.queryByRole('heading', { name: 'Entrar' })).not.toBeInTheDocument()
    expect(localStorage.getItem('authToken')).toBe('sesion-nueva')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'León' })).toBeVisible()
    expect(getAllCarsService).toHaveBeenCalledTimes(2)
  })
})

it('permite añadir, editar y eliminar un coche desde controles con nombre', async () => {
  const usuario = userEvent.setup()
  const coche = { _id: 'ibiza', modelo: 'Ibiza', matricula: '1234ABC', color: 'Rojo' }
  getAllCarsService.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [coche] })
  createCarsService.mockResolvedValue({})
  updateCarsService.mockResolvedValue({})
  deleteCarsService.mockResolvedValue({})

  render(<CarList />)
  await usuario.click(await screen.findByRole('button', { name: 'Agregar mi primer coche' }))
  const dialogo = within(screen.getByRole('dialog', { name: 'Agregar nuevo coche' }))
  await usuario.type(dialogo.getByRole('textbox', { name: 'Modelo del coche' }), coche.modelo)
  await usuario.type(dialogo.getByRole('textbox', { name: 'Matrícula' }), coche.matricula)
  await usuario.type(dialogo.getByRole('textbox', { name: 'Color' }), coche.color)
  await usuario.click(dialogo.getByRole('button', { name: 'Agregar coche' }))
  expect(await screen.findByRole('heading', { name: 'Ibiza' })).toBeInTheDocument()
  expect(createCarsService).toHaveBeenCalledWith({ modelo: coche.modelo, matricula: coche.matricula, color: coche.color })
  await usuario.click(dialogo.getByRole('button', { name: 'Cerrar' }))

  await usuario.click(screen.getByRole('button', { name: /Editar/ }))
  const color = screen.getByRole('textbox', { name: 'Color' })
  await usuario.clear(color)
  await usuario.type(color, 'Azul')
  await usuario.click(screen.getByRole('button', { name: 'Guardar Cambios' }))
  expect(await screen.findByText('Azul')).toBeVisible()
  expect(updateCarsService).toHaveBeenCalledWith(coche._id, { modelo: coche.modelo, matricula: coche.matricula, color: 'Azul' })

  await usuario.click(screen.getByRole('button', { name: 'Eliminar Ibiza, 1234ABC' }))
  const confirmacion = within(screen.getByRole('dialog', { name: '¿Eliminar este coche?' }))
  await usuario.click(confirmacion.getByRole('button', { name: 'Eliminar' }))
  expect(await screen.findByText('No tienes coches registrados')).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Ibiza' })).not.toBeInTheDocument()
  expect(deleteCarsService).toHaveBeenCalledWith(coche._id)
})

it('S1: un modelo vacío no llega al servicio y Escape cierra el diálogo sin crear', async () => {
  const usuario = userEvent.setup()
  getAllCarsService.mockResolvedValue({ data: [] })
  createCarsService.mockClear()

  render(<CarList />)
  await usuario.click(await screen.findByRole('button', { name: 'Agregar coche' }))
  const elemento = screen.getByRole('dialog', { name: 'Agregar nuevo coche' })
  const dialogo = within(elemento)
  await usuario.type(dialogo.getByRole('textbox', { name: 'Matrícula' }), '1234ABC')
  await usuario.click(dialogo.getByRole('button', { name: 'Agregar coche' }))
  expect(dialogo.getByRole('alert')).toHaveTextContent('El modelo es obligatorio')
  expect(createCarsService).not.toHaveBeenCalled()

  expect(fireEvent(elemento, new Event('cancel', { cancelable: true }))).toBe(false)
  expect(screen.queryByRole('dialog', { name: 'Agregar nuevo coche' })).not.toBeInTheDocument()
  expect(createCarsService).not.toHaveBeenCalled()
})

describe('S11: eliminar un coche pide confirmación', () => {
  const ibiza = { _id: 'ibiza', modelo: 'Ibiza', matricula: '1234ABC', color: 'Rojo' }
  const leon = { _id: 'leon', modelo: 'León', matricula: '5678DEF', color: 'Azul' }
  const buscarDialogo = () => screen.queryByRole('dialog', { name: '¿Eliminar este coche?' })
  const pedirEliminar = async (usuario) => {
    render(<CarList />, { route: '/cars' })
    const boton = await screen.findByRole('button', { name: 'Eliminar Ibiza, 1234ABC' })
    await usuario.click(boton)
    return { boton, dialogo: buscarDialogo() }
  }
  beforeEach(() => {
    getAllCarsService.mockReset().mockResolvedValue({ data: [ibiza, leon] })
    deleteCarsService.mockReset().mockResolvedValue({})
  })

  it('nombra el coche, empieza en Cancelar y todavía no borra nada', async () => {
    const { dialogo } = await pedirEliminar(userEvent.setup())

    expect(dialogo).toHaveAccessibleDescription('Se eliminará Ibiza, 1234ABC. Esta acción no se puede deshacer.')
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expect(deleteCarsService).not.toHaveBeenCalled()
  })

  it.each([
    ['Cancelar', (usuario, dialogo) => usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))],
    ['Escape', (_, dialogo) => fireEvent(dialogo, new Event('cancel', { cancelable: true }))],
  ])('%s cierra sin borrar y devuelve el foco al botón', async (_, salir) => {
    const usuario = userEvent.setup()
    const { boton, dialogo } = await pedirEliminar(usuario)
    await salir(usuario, dialogo)

    expect(buscarDialogo()).not.toBeInTheDocument()
    expect(boton).toHaveFocus()
    expect(deleteCarsService).not.toHaveBeenCalled()
    expect(screen.getByText('Coches registrados: 2')).toBeVisible()
  })

  it('confirmar borra solo ese coche y envía una sola petición', async () => {
    const borrado = Promise.withResolvers()
    deleteCarsService.mockReturnValue(borrado.promise)
    const { dialogo } = await pedirEliminar(userEvent.setup())
    const confirmar = within(dialogo).getByRole('button', { name: 'Eliminar' })

    fireEvent.click(confirmar)
    fireEvent.click(confirmar)
    expect(deleteCarsService).toHaveBeenCalledExactlyOnceWith('ibiza')
    expect(confirmar).toBeDisabled()

    borrado.resolve({})
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ibiza' })).not.toBeInTheDocument())
    expect(buscarDialogo()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'León' })).toBeVisible()
  })

  it('si el borrado falla se sigue abriendo /error', async () => {
    deleteCarsService.mockRejectedValue(new Error('Sin conexión'))
    const usuario = userEvent.setup()
    const { dialogo } = await pedirEliminar(usuario)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    await waitFor(() => expect(window.location.pathname).toBe('/error'))
  })
})

describe('S4/S5: errores de matrícula al editar', () => {
  const coche = { _id: 'ibiza', modelo: 'Ibiza', matricula: '1234ABC', color: 'Rojo' }
  const editarMatricula = async (usuario, valor) => {
    render(<CarList />, { route: '/cars' })
    await usuario.click(await screen.findByRole('button', { name: /Editar/ }))
    const matricula = screen.getByRole('textbox', { name: 'Matrícula' })
    await usuario.clear(matricula)
    await usuario.type(matricula, valor)
    await usuario.click(screen.getByRole('button', { name: 'Guardar Cambios' }))
  }
  beforeEach(() => {
    getAllCarsService.mockReset().mockResolvedValue({ data: [coche] })
    updateCarsService.mockReset()
  })

  it('un 409 se muestra en la tarjeta, sin ir a /error ni cambiar el coche', async () => {
    const usuario = userEvent.setup()
    updateCarsService.mockRejectedValue({ response: { status: 409, data: { errorMessage: 'Ya tienes un coche con esa matrícula.' } } })

    await editarMatricula(usuario, '9999ZZZ')

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes un coche con esa matrícula.')
    expect(window.location.pathname).toBe('/cars')
    expect(screen.getByRole('textbox', { name: 'Matrícula' })).toHaveValue('9999ZZZ')
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByText('1234ABC')).toBeVisible()
  })

  it('un 400 de formato se muestra en la tarjeta', async () => {
    const usuario = userEvent.setup()
    const mensaje = 'La matrícula debe tener de 4 a 10 letras y números, con al menos un número.'
    updateCarsService.mockRejectedValue({ response: { status: 400, data: { errorMessage: mensaje } } })

    await editarMatricula(usuario, 'x')

    expect(await screen.findByRole('alert')).toHaveTextContent(mensaje)
    expect(window.location.pathname).toBe('/cars')
  })

  it('al guardar, la tarjeta muestra la matrícula como la guarda el servidor', async () => {
    const usuario = userEvent.setup()
    updateCarsService.mockResolvedValue({})

    await editarMatricula(usuario, '9999 zzz')

    expect(await screen.findByText('9999ZZZ')).toBeVisible()
    expect(updateCarsService).toHaveBeenCalledWith(coche._id, { modelo: 'Ibiza', matricula: '9999 zzz', color: 'Rojo' })
  })

  it('otro fallo al editar sigue abriendo /error', async () => {
    const usuario = userEvent.setup()
    updateCarsService.mockRejectedValue({ response: { status: 500, data: {} } })

    await editarMatricula(usuario, '9999ZZZ')

    await waitFor(() => expect(window.location.pathname).toBe('/error'))
  })
})
