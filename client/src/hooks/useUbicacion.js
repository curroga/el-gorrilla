import { useCallback, useEffect, useRef, useState } from 'react'

const DENEGADA = 1
const OPCIONES = { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }

// Ubicación de la persona, solo cuando pulsa y con una única lectura por pulsación: no se
// sigue su movimiento. Vive en este estado y nada más; no se guarda, ni se envía, ni va a la URL.
// estado: inactiva → pidiendo → lista | denegada | fallida (sin señal, sin tiempo o sin soporte).
export default function useUbicacion() {
  const [{ estado, posicion }, setUbicacion] = useState({ estado: 'inactiva', posicion: null })
  const pendiente = useRef(false)
  const montado = useRef(true)

  useEffect(() => {
    montado.current = true
    return () => { montado.current = false }
  }, [])

  const pedir = useCallback(() => {
    if (pendiente.current) return
    const terminar = (siguiente) => {
      pendiente.current = false
      if (montado.current) setUbicacion(siguiente)
    }
    // Un fallo pasajero no invalida la última posición; retirar el permiso, sí.
    const fallar = (error) => terminar((antes) => error?.code === DENEGADA
      ? { estado: 'denegada', posicion: null } : { ...antes, estado: 'fallida' })
    if (!navigator.geolocation) {
      fallar()
      return
    }
    pendiente.current = true
    setUbicacion((antes) => ({ ...antes, estado: 'pidiendo' }))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => terminar({ estado: 'lista', posicion: [coords.latitude, coords.longitude] }), fallar, OPCIONES)
  }, [])

  return { estado, posicion, pedir }
}
