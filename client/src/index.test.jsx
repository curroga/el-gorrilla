import { flushSync } from 'react-dom'

const sonda = vi.hoisted(() => ({}))

vi.mock('./App', async () => {
  const { useLocation, useNavigate } = await import('react-router')
  return {
    default: function Sonda() {
      sonda.navegar = useNavigate()
      return <p data-testid="ruta">{useLocation().pathname}</p>
    }
  }
})

it('el router de la app pinta cada navegación en la misma pulsación', async () => {
  localStorage.clear()
  document.body.innerHTML = '<div id="root"></div>'
  await import('./index')
  const ruta = await vi.waitFor(() => {
    const nodo = document.querySelector('[data-testid="ruta"]')
    expect(nodo).not.toBeNull()
    return nodo
  })

  flushSync(() => sonda.navegar('/otra'))

  expect(ruta.textContent).toBe('/otra')
})
