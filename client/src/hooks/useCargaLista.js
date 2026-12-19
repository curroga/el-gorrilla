import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AuthContext, cerrarSesion } from '../context/auth.context'

export default function useCargaLista(solicitarLista) {
  const { authenticaUser } = useContext(AuthContext)
  const [lista, setLista] = useState(null)
  const [estado, setEstado] = useState('cargando')
  const peticionActual = useRef(null)

  const cargar = useCallback(async () => {
    if (peticionActual.current === null) return
    const peticion = { token: localStorage.getItem('authToken') }
    peticionActual.current = peticion
    // Tras un alta se conserva la lista visible mientras se actualiza.
    setEstado((anterior) => anterior === 'error' ? 'cargando' : anterior)

    try {
      const { data } = await solicitarLista()
      if (peticionActual.current !== peticion) return
      setLista(data)
      setEstado('listo')
    } catch (error) {
      if (peticionActual.current !== peticion) return
      if (error.response?.status === 401 && peticion.token === localStorage.getItem('authToken')) {
        // IsPrivate vuelve a Entrar conservando la ruta; no hay una segunda redirección aquí.
        cerrarSesion(authenticaUser)
      } else {
        setEstado('error')
      }
    }
  }, [solicitarLista, authenticaUser])

  useEffect(() => {
    peticionActual.current = {}
    cargar()
    return () => { peticionActual.current = null }
  }, [cargar])

  return { lista, setLista, estado, cargar }
}
