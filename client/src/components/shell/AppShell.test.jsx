import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, screen, within, fireEvent } from '@testing-library/react'
import { render, crearAuthContext, authAnonimo } from '../../test/utils'
import { mockSistemaOscuro } from '../../test/matchMedia'
import { CLAVE_TEMA } from '../../utils/tema'
import AppShell from './AppShell'

const montar = (opciones) => render(<AppShell><p>contenido</p></AppShell>, opciones)
const botonMenu = () => screen.getByRole('button', { name: 'Menú' })
const abrirMenu = () => fireEvent.click(botonMenu())
const panel = () => document.getElementById(botonMenu().getAttribute('aria-controls'))

describe('AppShell (S2, S13)', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
    mockSistemaOscuro(false)
  })

  describe('barra de pestañas', () => {
    it('tiene Mapa, Mis coches y Perfil con sus rutas', () => {
      montar({ authContext: authAnonimo() })
      const nav = screen.getByRole('navigation', { name: 'Principal' })
      const enlaces = within(nav).getAllByRole('link')
      expect(enlaces.map((a) => a.getAttribute('href'))).toEqual(['/', '/cars', '/profile'])
      expect(within(nav).getByRole('link', { name: /^Mapa/ })).toHaveAttribute('href', '/')
      expect(within(nav).getByRole('link', { name: /^Mis coches/ })).toHaveAttribute('href', '/cars')
      expect(within(nav).getByRole('link', { name: /^Perfil/ })).toHaveAttribute('href', '/profile')
    })

    it('marca la pestaña activa con aria-current y solo esa', () => {
      montar({ route: '/cars' })
      const nav = screen.getByRole('navigation', { name: 'Principal' })
      expect(within(nav).getByRole('link', { name: /^Mis coches/ })).toHaveAttribute('aria-current', 'page')
      expect(within(nav).getByRole('link', { name: /^Mapa/ })).not.toHaveAttribute('aria-current')
      expect(within(nav).getByRole('link', { name: /^Perfil/ })).not.toHaveAttribute('aria-current')
    })

    it('en / la activa es Mapa', () => {
      montar({ route: '/' })
      const nav = screen.getByRole('navigation', { name: 'Principal' })
      expect(within(nav).getByRole('link', { name: /^Mapa/ })).toHaveAttribute('aria-current', 'page')
    })

    const marcadas = () => within(screen.getByRole('navigation', { name: 'Principal' })).getAllByRole('link')
      .filter((a) => a.hasAttribute('aria-current')).map((a) => [a.getAttribute('href'), a.getAttribute('aria-current')])

    it.each([
      ['/cars', '/cars'], ['/profile', '/profile'], ['/profile/apariencia?x=1#tema', '/profile'], ['/?calle=feria#ficha', '/']
    ])('en /login y /signup marca la pestaña a la que se volverá: %s', (volverA, href) => {
      const { unmount } = montar({ authContext: authAnonimo(), initialEntries: [{ pathname: '/login', state: { volverA } }] })
      expect(marcadas()).toEqual([[href, 'true']])
      // Pasar de Entrar a Crear cuenta la conserva.
      abrirMenu()
      fireEvent.click(within(panel()).getByRole('link', { name: 'Crear cuenta' }))
      expect(marcadas()).toEqual([[href, 'true']])
      unmount()
      montar({ authContext: authAnonimo(), initialEntries: [{ pathname: '/signup', state: { volverA } }] })
      expect(marcadas()).toEqual([[href, 'true']])
    })

    it.each(['/calles', '//otra.example/cars', '/carsharing', undefined])('en /login no marca ninguna si se vuelve a %s', (volverA) => {
      montar({ authContext: authAnonimo(), initialEntries: [{ pathname: '/login', state: { volverA } }] })
      expect(marcadas()).toEqual([])
    })

    it.each([['/cars', '/cars'], ['/profile', '/profile'], ['/profile/apariencia', '/profile'], ['/', '/']])(
      'con sesión %s marca la suya como página', (route, href) => {
        montar({ route })
        expect(marcadas()).toEqual([[href, 'page']])
      })

    it('sin sesión avisa a lectores de pantalla de que Mis coches y Perfil piden cuenta', () => {
      montar({ authContext: authAnonimo() })
      const nav = screen.getByRole('navigation', { name: 'Principal' })
      expect(within(nav).getByRole('link', { name: 'Mis coches (necesita cuenta)' })).toBeInTheDocument()
      expect(within(nav).getByRole('link', { name: 'Perfil (necesita cuenta)' })).toBeInTheDocument()
    })
  })

  describe('S10: secciones con ancho de escritorio', () => {
    let ancha
    let oyentes
    beforeEach(() => {
      ancha = true
      oyentes = new Set()
      window.matchMedia = vi.fn((media) => ({
        get matches() { return media === '(min-width: 48rem)' && ancha },
        media,
        addEventListener: (_, avisar) => { if (media.includes('min-width')) oyentes.add(avisar) },
        removeEventListener: (_, avisar) => oyentes.delete(avisar)
      }))
    })
    const navegacion = () => screen.getByRole('navigation', { name: 'Principal' })
    const marcadas = () => within(navegacion()).getAllByRole('link')
      .filter((a) => a.hasAttribute('aria-current')).map((a) => [a.getAttribute('href'), a.getAttribute('aria-current')])

    it('van en la barra superior, entre la marca y Entrar, y no hay otra navegación', () => {
      montar({ authContext: authAnonimo() })
      const cabecera = screen.getByRole('banner')
      expect(screen.getAllByRole('navigation')).toEqual([navegacion()])
      expect(cabecera).toContainElement(navegacion())
      const enlaces = within(cabecera).getAllByRole('link').map((a) => a.getAttribute('href'))
      expect(enlaces).toEqual(['/', '/', '/cars', '/profile', '/login'])
      for (const enlace of within(navegacion()).getAllByRole('link')) expect(enlace.querySelector('svg')).not.toBeNull()
      expect(within(navegacion()).getByRole('link', { name: 'Perfil (necesita cuenta)' })).toBeInTheDocument()
    })

    it.each([['/', '/'], ['/cars', '/cars'], ['/profile/apariencia', '/profile']])('en %s marca la suya', (route, href) => {
      montar({ route })
      expect(marcadas()).toEqual([[href, 'page']])
    })

    it('al entrar marca la sección a la que se volverá', () => {
      montar({ authContext: authAnonimo(), initialEntries: [{ pathname: '/login', state: { volverA: '/cars' } }] })
      expect(marcadas()).toEqual([['/cars', 'true']])
    })

    it('al estrechar la ventana baja a las pestañas, y siempre hay una sola', () => {
      montar()
      act(() => { ancha = false; oyentes.forEach((avisar) => avisar()) })
      expect(screen.getAllByRole('navigation')).toEqual([navegacion()])
      expect(screen.getByRole('banner')).not.toContainElement(navegacion())
      expect(navegacion()).toHaveClass('barra-pestanas')
      act(() => { ancha = true; oyentes.forEach((avisar) => avisar()) })
      expect(screen.getByRole('banner')).toContainElement(navegacion())
    })
  })

  describe('barra superior y menú de visitante', () => {
    it('muestra la marca y un enlace Entrar a /login', () => {
      montar({ authContext: authAnonimo() })
      const cabecera = screen.getByRole('banner')
      expect(within(cabecera).getByRole('link', { name: 'El Gorrilla' })).toHaveAttribute('href', '/')
      expect(within(cabecera).getAllByRole('link', { name: 'Entrar' })[0]).toHaveAttribute('href', '/login')
    })

    it('el botón de menú abre y cierra el panel con aria-expanded y aria-controls', () => {
      montar({ authContext: authAnonimo() })
      expect(botonMenu()).toHaveAttribute('aria-expanded', 'false')
      expect(panel()).not.toBeVisible()
      abrirMenu()
      expect(botonMenu()).toHaveAttribute('aria-expanded', 'true')
      expect(panel()).toBeVisible()
      abrirMenu()
      expect(botonMenu()).toHaveAttribute('aria-expanded', 'false')
      expect(panel()).not.toBeVisible()
    })

    it('el panel tiene Entrar, Crear cuenta y el control de Tema', () => {
      montar({ authContext: authAnonimo() })
      abrirMenu()
      const menu = within(panel())
      expect(menu.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
      expect(menu.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/signup')
      const grupo = menu.getByRole('group', { name: 'Tema' })
      const radios = within(grupo).getAllByRole('radio')
      expect(radios.map((r) => r.closest('label').textContent.trim())).toEqual(['Auto', 'Claro', 'Oscuro'])
      expect(within(grupo).getByRole('radio', { name: 'Auto' })).toBeChecked()
      expect(menu.getByText('Se guarda en este dispositivo.')).toBeInTheDocument()
      expect(menu.queryByRole('button', { name: 'Salir' })).not.toBeInTheDocument()
    })

    it('elegir Oscuro o Claro cambia data-theme y lo guarda', () => {
      montar({ authContext: authAnonimo() })
      abrirMenu()
      fireEvent.click(screen.getByRole('radio', { name: 'Oscuro' }))
      expect(document.documentElement.dataset.theme).toBe('dark')
      expect(localStorage.getItem(CLAVE_TEMA)).toBe('dark')
      expect(screen.getByRole('radio', { name: 'Oscuro' })).toBeChecked()
      expect(screen.getByRole('radio', { name: 'Auto' })).not.toBeChecked()

      fireEvent.click(screen.getByRole('radio', { name: 'Claro' }))
      expect(document.documentElement.dataset.theme).toBe('light')
      expect(localStorage.getItem(CLAVE_TEMA)).toBe('light')

      fireEvent.click(screen.getByRole('radio', { name: 'Auto' }))
      expect(localStorage.getItem(CLAVE_TEMA)).toBe('auto')
      expect(document.documentElement.dataset.theme).toBe('light')
    })

    it('Escape cierra el menú y devuelve el foco al botón', () => {
      montar({ authContext: authAnonimo() })
      abrirMenu()
      fireEvent.keyDown(panel(), { key: 'Escape' })
      expect(botonMenu()).toHaveAttribute('aria-expanded', 'false')
      expect(botonMenu()).toHaveFocus()
    })

    it('elegir un enlace del menú lo cierra', () => {
      montar({ authContext: authAnonimo() })
      abrirMenu()
      fireEvent.click(within(panel()).getByRole('link', { name: 'Crear cuenta' }))
      expect(botonMenu()).toHaveAttribute('aria-expanded', 'false')
      expect(window.location.pathname).toBe('/signup')
    })
  })

  describe('con sesión', () => {
    it('no muestra Entrar arriba y el menú tiene el usuario y Salir', () => {
      montar({ authContext: crearAuthContext({ isAdminIn: false }) })
      expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument()
      abrirMenu()
      const menu = within(panel())
      expect(menu.getByText('testuser')).toBeInTheDocument()
      expect(menu.getByRole('button', { name: 'Salir' })).toBeInTheDocument()
      expect(menu.queryByRole('link', { name: 'Crear cuenta' })).not.toBeInTheDocument()
      expect(menu.getByRole('link', { name: 'Mapa de calles' })).toHaveAttribute('href', '/calles')
      expect(menu.queryByRole('link', { name: 'Gestionar calles' })).not.toBeInTheDocument()
    })

    it('un admin tiene Gestionar calles hacia /calles', () => {
      montar({ authContext: crearAuthContext({ isAdminIn: true }) })
      abrirMenu()
      expect(within(panel()).getByRole('link', { name: 'Gestionar calles' })).toHaveAttribute('href', '/calles')
    })

    it('Salir borra el token, revalida la sesión y vuelve al mapa', () => {
      localStorage.setItem('authToken', 'token-de-prueba')
      const { authContext } = montar({ authContext: crearAuthContext(), route: '/profile' })
      abrirMenu()
      fireEvent.click(within(panel()).getByRole('button', { name: 'Salir' }))
      expect(localStorage.getItem('authToken')).toBeNull()
      expect(authContext.authenticaUser).toHaveBeenCalledTimes(1)
      expect(window.location.pathname).toBe('/')
    })
  })

  it('la barra solo flota y hace sitio al buscador en el mapa', () => {
    const { unmount } = montar({ route: '/' })
    expect(screen.getByRole('banner')).toHaveClass('barra-flotante')
    unmount()
    montar({ route: '/cars' })
    expect(screen.getByRole('banner')).not.toHaveClass('barra-flotante')
    expect(screen.getByRole('banner').querySelector('.barra-hueco')).toBeNull()
  })

  it('pinta el contenido dentro de main', () => {
    montar({ authContext: authAnonimo() })
    expect(within(screen.getByRole('main')).getByText('contenido')).toBeInTheDocument()
  })
})
