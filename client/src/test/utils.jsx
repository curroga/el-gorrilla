import { render } from '@testing-library/react'
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext, AuthWrapper } from '../context/auth.context'
import IsPrivate from '../components/IsPrivate'
import Login from '../components/Login'
import { ThemeWrapper } from '../context/theme.context'
import { OPCIONES_ROUTER } from '../utils/router'
import { mockUser } from './mocks/handlers'

// Mismos campos que expone el AuthContext real (src/context/auth.context.js:passedContext)
export function crearAuthContext(valores = {}) {
  return {
    isLoggedIn: true,
    user: mockUser,
    isAdminIn: true,
    authenticaUser: vi.fn(),
    ...valores
  }
}

export const authAnonimo = () =>
  crearAuthContext({ isLoggedIn: false, user: null, isAdminIn: false })

// Custom render that wraps components with necessary providers.
// `initialEntries` (p. ej. [{ pathname: '/login', state: {...} }]) usa MemoryRouter
// para poder pasar estado de navegación; si no, BrowserRouter en `route`.
export function renderWithProviders(
  ui,
  {
    authContext = crearAuthContext(),
    route = '/',
    initialEntries,
    ...renderOptions
  } = {}
) {
  if (!initialEntries) window.history.pushState({}, 'Test page', route)

  function Wrapper({ children }) {
    const Router = initialEntries ? MemoryRouter : BrowserRouter
    const routerProps = initialEntries ? { initialEntries } : {}
    return (
      <ThemeWrapper>
        <AuthContext.Provider value={authContext}>
          <Router {...OPCIONES_ROUTER} {...routerProps}>
            {children}
          </Router>
        </AuthContext.Provider>
      </ThemeWrapper>
    )
  }

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    authContext
  }
}

// Recorre el mismo límite privado y formulario que usa la aplicación.
export function renderListaPrivada(lista, route) {
  return renderWithProviders(
    <AuthWrapper>
      <Routes>
        <Route path={route.split(/[?#]/)[0]} element={<IsPrivate>{lista}</IsPrivate>} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </AuthWrapper>, { route }
  )
}

// Re-export everything from testing-library
export * from '@testing-library/react'
export { renderWithProviders as render }
