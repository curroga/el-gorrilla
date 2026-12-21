import { useEffect, useRef } from 'react'
import service from '../services/config.service'

const CADA = 60_000
// Misma URL base que `getCallesPublicasService`; el canal no lleva sesión.
export const urlCambiosPublicos = () => `${service.defaults.baseURL}/calle/publico/cambios`

// Avisa de que conviene volver a leer la lista pública: cuando el servidor notifica
// un `cambio`, cuando la conexión se recupera tras un error, al volver a la pestaña
// y cada minuto mientras está visible (los minutos y la caducidad cambian solos).
// El aviso no trae datos: quien lo recibe vuelve a pedir la lista pública.
export default function useCambiosPublicos(alCambiar, { url = urlCambiosPublicos(), cada = CADA } = {}) {
  const avisar = useRef(alCambiar)

  useEffect(() => {
    avisar.current = alCambiar
  })

  useEffect(() => {
    const lanzar = () => avisar.current()
    const alVolver = () => {
      if (document.visibilityState === 'visible') lanzar()
    }
    document.addEventListener('visibilitychange', alVolver)
    const intervalo = setInterval(alVolver, cada)

    let fuente = null
    if (typeof EventSource !== 'undefined') {
      let caida = false
      // Sin credenciales: el canal es público y no envía la sesión.
      fuente = new EventSource(url)
      fuente.addEventListener('cambio', lanzar)
      fuente.addEventListener('error', () => { caida = true })
      fuente.addEventListener('open', () => {
        // Lo ocurrido mientras estuvo caída no se notificó: se recupera leyendo de nuevo.
        if (caida) lanzar()
        caida = false
      })
    }

    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      clearInterval(intervalo)
      fuente?.close()
    }
  }, [url, cada])
}
