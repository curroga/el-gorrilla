import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '../../test/utils'
import { arrastrar, lineaPintada, simularLeaflet, tocarMapa } from '../maps/leafletEnJsdom.test-utils'
import AddCalles from './AddCalles'

vi.mock('../../services/calles.service', () => ({ createCallesService: vi.fn() }))

import { createCallesService } from '../../services/calles.service'

const MARCADOR = [37.17913079459059, -5.775956770000562]
const boton = (name) => screen.getByRole('button', { name })
const pulsar = (name) => fireEvent.click(boton(name))
const puntos = () => screen.queryAllByTitle(/^Punto \d+/)
const enviada = () => createCallesService.mock.calls.at(-1)[0]

// Rellena el paso 1 y deja el mapa del paso 2 listo para dibujar.
function abrirMapa({ dibujar = true, detalles = [] } = {}) {
  const actualizarLista = vi.fn()
  render(<AddCalles actualizarLista={actualizarLista} detalles={detalles} />)
  fireEvent.change(screen.getByLabelText('Nombre de la calle'), { target: { value: 'Calle Real' } })
  fireEvent.change(screen.getByLabelText('Capacidad de la calle'), { target: { value: '10' } })
  pulsar('Continuar')
  if (dibujar) pulsar('Dibujar el trazado')
  return actualizarLista
}

describe('AddCalles: trazado (S13)', () => {
  simularLeaflet()
  beforeEach(() => {
    createCallesService.mockReset()
    createCallesService.mockResolvedValue({})
  })

  it('cada toque añade un punto al final y se envían como [lat, lng] con 6 decimales', async () => {
    const actualizarLista = abrirMapa()
    expect(screen.getByText(/Toca la calle de una punta a la otra/)).toHaveTextContent('0 puntos')
    tocarMapa(-100, 0)
    tocarMapa(0, 0)
    tocarMapa(100, -50)

    expect(screen.getByText(/Toca la calle de una punta a la otra/)).toHaveTextContent('3 puntos')
    expect(puntos()).toHaveLength(3)
    expect(lineaPintada()).toHaveLength(3)

    pulsar('Crear calle')
    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    const { trazado, positionMarker } = enviada()
    // sin marcador colocado, la calle se sitúa en el centro de lo dibujado y no en el sitio por defecto
    expect(positionMarker).not.toEqual(MARCADOR)
    expect(positionMarker[1]).toBeGreaterThan(trazado[0][1])
    expect(positionMarker[1]).toBeLessThan(trazado[2][1])
    expect(trazado).toHaveLength(3)
    expect(trazado[1]).toEqual([expect.closeTo(37.179131, 4), expect.closeTo(-5.775957, 4)])
    expect(trazado[0][1]).toBeLessThan(trazado[1][1])
    expect(trazado[2][0]).toBeGreaterThan(trazado[1][0])
    for (const valor of trazado.flat()) expect(valor).toBe(Number(valor.toFixed(6)))
  })

  it('un marcador ya colocado se respeta aunque luego se dibuje', async () => {
    const actualizarLista = abrirMapa({ dibujar: false })
    tocarMapa(100, 100)
    pulsar('Dibujar el trazado')
    tocarMapa(-100, -100)
    tocarMapa(-50, -100)
    pulsar('Crear calle')

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    const { trazado, positionMarker } = enviada()
    expect(positionMarker[0]).toBeLessThan(trazado[0][0])
    expect(positionMarker[1]).toBeGreaterThan(trazado[1][1])
  })

  it('al colocar el marcador, tocar el mapa lo mueve como siempre y no dibuja', async () => {
    const actualizarLista = abrirMapa({ dibujar: false })
    expect(boton('Colocar el marcador')).toHaveAttribute('aria-pressed', 'true')
    expect(boton('Dibujar el trazado')).toHaveAttribute('aria-pressed', 'false')
    tocarMapa(100, 0)
    pulsar('Crear calle')

    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(enviada().positionMarker[1]).toBeGreaterThan(MARCADOR[1])
    expect(enviada()).not.toHaveProperty('trazado')
  })

  it('dibujando se puede tocar encima de otra calle y encima de un punto ya puesto', () => {
    abrirMapa({ detalles: [{ _id: 'otra', name: 'Calle Otra', positionMarker: MARCADOR }] })
    expect(screen.getByAltText('Calle Otra')).not.toHaveClass('leaflet-interactive')
    tocarMapa(0, 0)
    fireEvent.click(puntos()[0], { clientX: 195 + 15, clientY: 264 })

    const [[ax], [bx]] = lineaPintada()
    expect(bx - ax).toBe(15)
  })

  it('«Deshacer» quita el último punto y «Borrar trazado» los quita todos', async () => {
    const actualizarLista = abrirMapa()
    tocarMapa(-100)
    tocarMapa(0, 60)
    tocarMapa(100)
    const [primero, segundo] = lineaPintada()

    pulsar('Deshacer')
    expect(lineaPintada()).toEqual([primero, segundo])
    pulsar('Borrar trazado')
    expect(puntos()).toHaveLength(0)
    expect(lineaPintada()).toBeNull()

    pulsar('Crear calle')
    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
    expect(enviada()).not.toHaveProperty('trazado')
  })

  it('un punto se corrige arrastrándolo, sin añadir otro', () => {
    abrirMapa()
    tocarMapa(-100)
    tocarMapa(100)
    const [primero, segundo] = lineaPintada()

    arrastrar(puntos()[0], 20, 30)

    expect(lineaPintada()).toEqual([[primero[0] + 20, primero[1] + 30], segundo])
  })

  it('un punto se corrige también en navegadores sin `Array.prototype.with`', () => {
    const original = Object.getOwnPropertyDescriptor(Array.prototype, 'with')
    delete Array.prototype.with
    try {
      abrirMapa()
      tocarMapa(-100)
      tocarMapa(100)
      const [primero, segundo] = lineaPintada()
      arrastrar(puntos()[0], 20, 30)
      expect(lineaPintada()).toEqual([[primero[0] + 20, primero[1] + 30], segundo])
    } finally {
      if (original) Object.defineProperty(Array.prototype, 'with', original)
    }
  })

  it('el aviso de punto repetido se va al mover el mapa y al cambiar de modo', () => {
    const REPETIDO = 'Ya hay un punto ahí. Mueve el mapa antes de añadir otro.'
    abrirMapa()
    const repetir = () => {
      pulsar('Añadir punto en el centro')
      expect(screen.getByText(REPETIDO)).toBeVisible()
    }
    pulsar('Añadir punto en el centro')
    repetir()
    pulsar('Colocar el marcador')
    expect(screen.queryByText(REPETIDO)).not.toBeInTheDocument()
    pulsar('Dibujar el trazado')
    expect(screen.queryByText(REPETIDO)).not.toBeInTheDocument()

    repetir()
    const mapa = document.querySelector('.leaflet-container')
    fireEvent.focus(mapa)
    fireEvent.keyDown(mapa, { keyCode: 39 })
    expect(screen.queryByText(REPETIDO)).not.toBeInTheDocument()
    expect(puntos()).toHaveLength(1)
  })

  it('un solo punto se explica junto al control y no se envía nada', async () => {
    const actualizarLista = abrirMapa()
    tocarMapa(0)
    expect(screen.getByText('Con un solo punto no se puede guardar: añade otro o borra el trazado.')).toBeVisible()

    pulsar('Crear calle')
    expect(screen.getByRole('alert')).toHaveTextContent('No se ha guardado: el trazado tiene un solo punto.')
    expect(createCallesService).not.toHaveBeenCalled()

    tocarMapa(100)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Con un solo punto/)).not.toBeInTheDocument()
    pulsar('Crear calle')
    await waitFor(() => expect(actualizarLista).toHaveBeenCalledTimes(1))
  })

  it('se dibuja con el teclado: flechas para mover el mapa y un botón para el centro', async () => {
    const usuario = userEvent.setup()
    abrirMapa({ dibujar: false })
    const conTeclado = async (name) => {
      boton(name).focus()
      await usuario.keyboard('{Enter}')
    }
    await conTeclado('Dibujar el trazado')
    await conTeclado('Añadir punto en el centro')
    // repetir en el mismo sitio no añade un punto encima de otro: lo explica
    await conTeclado('Añadir punto en el centro')
    expect(puntos()).toHaveLength(1)
    expect(screen.getByText('Ya hay un punto ahí. Mueve el mapa antes de añadir otro.')).toBeVisible()

    const mapa = document.querySelector('.leaflet-container')
    fireEvent.focus(mapa)
    fireEvent.keyDown(mapa, { keyCode: 39 })
    await waitFor(async () => {
      await conTeclado('Añadir punto en el centro')
      expect(puntos()).toHaveLength(2)
    })
    await conTeclado('Deshacer')
    expect(puntos()).toHaveLength(1)
    await conTeclado('Deshacer')
    expect(puntos()).toHaveLength(0)
    // sin puntos no se desactiva de golpe: quien usa el teclado no pierde el foco
    expect(boton('Deshacer')).toHaveFocus()
    expect(boton('Deshacer')).toHaveAttribute('aria-disabled', 'true')
  })

  it('un 400 del servidor se muestra en el formulario y conserva lo dibujado', async () => {
    const TRAZADO_MSG = 'El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos'
    createCallesService.mockRejectedValue({ response: { status: 400, data: { errorMessage: TRAZADO_MSG } } })
    abrirMapa()
    tocarMapa(-100)
    tocarMapa(100)
    pulsar('Crear calle')

    expect(await screen.findByRole('alert')).toHaveTextContent(TRAZADO_MSG)
    expect(puntos()).toHaveLength(2)
    pulsar('Anterior')
    pulsar('Continuar')
    expect(lineaPintada()).toHaveLength(2)
  })
})
