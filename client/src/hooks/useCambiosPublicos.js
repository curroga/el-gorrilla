import { useEffect, useRef } from 'react'
import service from '../services/config.service'

const CADA = 60_000
// Espera antes de crear otra conexión si la anterior quedó cerrada (doblando hasta el máximo).
const ESPERA_INICIAL = 5_000
const ESPERA_MAXIMA = 60_000
const CERRADA = 2 // EventSource.CLOSED
// Misma URL base que `getCallesPublicasService`; el canal no lleva sesión.
export const urlCambiosPublicos = () => `${service.defaults.baseURL}/calle/publico/cambios`

// Avisa de que conviene volver a leer la lista pública: cuando el servidor notifica
// un `cambio`, cuando la conexión se recupera tras un error, al volver a la pestaña
// y cada minuto mientras está visible (los minutos y la caducidad cambian solos).
// Si la conexión queda cerrada (un 429 o una respuesta que no es SSE), el navegador
// no reintenta: se crea otra tras 5 s, doblando la espera hasta 60 s; una apertura
// con éxito vuelve a la espera inicial.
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
    let reintento = null
    let espera = ESPERA_INICIAL
    let caida = false
    const conectar = () => {
      reintento = null
      // Sin credenciales: el canal es público y no envía la sesión.
      const actual = new EventSource(url)
      fuente = actual
      actual.addEventListener('cambio', lanzar)
      actual.addEventListener('error', () => {
        if (actual !== fuente) return
        caida = true
        // Mientras está CONNECTING el propio navegador vuelve a intentarlo.
        if (actual.readyState !== CERRADA) return
        actual.close()
        reintento = setTimeout(conectar, espera)
        espera = Math.min(espera * 2, ESPERA_MAXIMA)
      })
      actual.addEventListener('open', () => {
        if (actual !== fuente) return
        espera = ESPERA_INICIAL
        // Lo ocurrido mientras estuvo caída no se notificó: se recupera leyendo de nuevo.
        if (caida) lanzar()
        caida = false
      })
    }
    if (typeof EventSource !== 'undefined') conectar()

    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      clearInterval(intervalo)
      clearTimeout(reintento)
      fuente?.close()
    }
  }, [url, cada])
}
