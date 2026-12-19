import { useContext } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AuthContext } from '../context/auth.context'
import { rutaActual } from '../utils/volverA'

// Sin sesión lleva a /login recordando dónde estaba, para volver tras entrar (S2).
function IsPrivate(props) {
  const { isLoggedIn } = useContext(AuthContext)
  const location = useLocation()

  if (isLoggedIn === true) {
    return props.children
  }
  return <Navigate to="/login" replace state={{ volverA: rutaActual(location) }} />
}

export default IsPrivate
