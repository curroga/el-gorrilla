import { useEffect, useRef } from 'react'
import service from '../services/config.service'

const CADA = 60_000
// Espera antes de crear otra conexión tras un fallo (doblando hasta el máximo),
// con hasta un 20 % de variación al azar para que los clientes no vuelvan a la vez.
const ESPERA_INICIAL = 5_000
const ESPERA_MAXIMA = 60_000
const VARIACION = 0.2
// Misma URL base que `getCallesPublicasService`; el canal no lleva sesión.
export const urlCambiosPublicos = () => `${service.defaults.baseURL}/calle/publico/cambios`

// Avisa de que conviene volver a leer la lista pública: cuando el servidor notifica
// un `cambio`, cuando la conexión se recupera tras un error, al volver a la pestaña
// y cada minuto mientras está visible (los minutos y la caducidad cambian solos).
// Cualquier fallo de la conexión la cierra y se crea otra tras 5 s, doblando la
// espera hasta 60 s; una apertura con éxito vuelve a la espera inicial. No se deja
// reintentar al navegador: sin servidor (o tras una caída) lo haría cada 3-5 s sin
// límite, y tras un 429 o una respuesta que no es SSE no lo haría nunca.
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
        actual.close()
        const variacion = 1 - VARIACION + 2 * VARIACION * Math.random()
        reintento = setTimeout(conectar, Math.round(espera * variacion))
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
