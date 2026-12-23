import { createContext, useState, useEffect } from "react"
import { verifyService } from "../services/auth.service"
import { Logo } from "../components/iconos"

const AuthContext = createContext()

export function cerrarSesion(authenticaUser) {
  localStorage.removeItem('authToken')
  authenticaUser()
}

function AuthWrapper(props){
  // todos los estados y funciones globales
  const [isLoggedIn, setIsloggedIn] = useState(false) // verdadero o falso si el usuario esta logeado
  const [isAdminIn, setIsadminIn] = useState(false) // verdadero o faso si el user es admin
  const [user, setUser ] = useState(null) // si necesimatos el id del usuario lo almacenamos aqui
  const [isFetching, setIsFetching] = useState(true)

  useEffect(() => {
    authenticaUser()
  }, []) // comoponente que envuelve a App

  const salirDeSesion = () => {
    setIsloggedIn(false)
    setIsadminIn(false)
    setUser(null)
    setIsFetching(false)
  }

  const authenticaUser = async () => {
    try {
      if (!localStorage.getItem("authToken")) {
        salirDeSesion()
        return
      }

      setIsFetching(true)
      const { data } = await verifyService()
      setIsloggedIn(true)
      setIsadminIn(data.role === "admin")
      setUser(data)
      setIsFetching(false)
    } catch {
      salirDeSesion()
    }
  }

  const passedContext = {
    isLoggedIn,
    user,
    authenticaUser,
    isAdminIn
  }

  if (isFetching === true){ // clausula de guardia
    return(
       <div className="App">  {/*le doy className para que me mantenga todo los estilos en mi aplicacion*/}
        <div className="sesion-cargando">
          <Logo tamano={48} />
          <p role="status">Comprobando tu sesión…</p>
        </div>
      </div>
    )
  }
  return (
    <AuthContext.Provider value={passedContext}>
      {props.children}
    </AuthContext.Provider>
  )
}

export {
  AuthContext,
  AuthWrapper
}