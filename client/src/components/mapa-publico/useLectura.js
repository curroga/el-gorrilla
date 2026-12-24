import { useCallback, useEffect, useRef, useState } from 'react'
import { getCallesPublicasService } from '../../services/calles.service'
import useCambiosPublicos from '../../hooks/useCambiosPublicos'

const MINUTO = 60_000
// Lo que se espera a la lectura que comprueba un corte: sin red puede quedarse colgada.
const COMPROBACION = 8_000

// Minutos completos desde `momento`. Se cuentan aquí y no con las lecturas: sin conexión no hay
// ninguna, y es justo cuando la edad de los datos importa.
function useMinutosDesde(momento) {
  const [ahora, setAhora] = useState(momento)

  useEffect(() => {
    if (!momento) return undefined
    let reloj
    const poner = () => {
      const pasado = Math.max(0, Date.now() - momento)
      setAhora(momento + pasado)
      clearTimeout(reloj)
      reloj = setTimeout(poner, MINUTO - pasado % MINUTO)
    }
    poner()
    // Con la pestaña oculta o el móvil dormido el temporizador se para.
    document.addEventListener('visibilitychange', poner)
    return () => {
      clearTimeout(reloj)
      document.removeEventListener('visibilitychange', poner)
    }
  }, [momento])

  return Math.max(0, Math.floor((ahora - momento) / MINUTO))
}

/**
 * Lista pública de calles y lo fiable que es ahora mismo.
 * minutos: los pasados desde la última lectura buena. sinConexion: hay datos, pero ya no se refrescan.
 */
export default function useLectura() {
  const [{ datos, recibidaEn }, setLectura] = useState({ datos: [], recibidaEn: 0 })
  const [estado, setEstado] = useState('cargando')
  const [sinConexion, setSinConexion] = useState(false)
  const [consulta, setConsulta] = useState(0)
  // Lectura pública en curso y si llegó algún aviso en vivo mientras tanto.
  const lectura = useRef({ actual: null, otra: false })
  const ultima = useRef(null)
  const comprobacion = useRef(null)

  // Una lectura del usuario (carga inicial, Reintentar, tras aparcar o salir) sustituye
  // a la que haya en curso y muestra su error. Una en vivo nunca aborta la que está en
  // curso: los avisos que llegan mientras tanto se juntan en una sola lectura más,
  // que empieza cuando termine la actual (con éxito o con error).
  const leer = useCallback((delUsuario) => {
    const estado = lectura.current
    estado.actual?.abort()
    estado.otra = false
    const peticion = new AbortController()
    estado.actual = peticion
    // Sin una lectura previa no hay marcadores que conservar: el fallo se muestra.
    const enSegundoPlano = !delUsuario && ultima.current !== null
    getCallesPublicasService(peticion.signal).then(({ data }) => {
      if (peticion.signal.aborted) return
      if (!Array.isArray(data)) throw new Error('Lista de calles no válida')
      ultima.current = Date.now()
      setLectura({ datos: data, recibidaEn: ultima.current })
      setEstado('listo')
      setSinConexion(false)
    }).catch(() => {
      if (peticion.signal.aborted) return
      // Un fallo en segundo plano conserva los últimos marcadores y avisa de su edad.
      if (enSegundoPlano) setSinConexion(true)
      else setEstado('error')
    }).finally(() => {
      if (estado.actual !== peticion) return
      estado.actual = null
      if (estado.otra) leer(false)
    })
  }, [])

  useEffect(() => {
    const estado = lectura.current
    return () => {
      clearTimeout(comprobacion.current)
      estado.actual?.abort()
      estado.actual = null
    }
  }, [])

  useEffect(() => {
    leer(true)
  }, [consulta, leer])

  // Las lecturas en vivo no cambian `consulta`, para no reactivar AvisosAparcados.
  useCambiosPublicos(() => {
    if (lectura.current.actual) lectura.current.otra = true
    else leer(false)
  }, {
    // Perder el canal no es perder la conexión (un 429, un proxy que corta los eventos): lo dice una
    // lectura, y si falla pone el aviso ella misma. Si alguna ha ido bien desde que empezó el corte,
    // los datos siguen siendo buenos.
    alPerder: (desde) => {
      const vieja = () => ultima.current !== null && ultima.current <= desde
      if (!vieja()) return
      if (!lectura.current.actual) leer(false)
      clearTimeout(comprobacion.current)
      comprobacion.current = setTimeout(() => { if (vieja()) setSinConexion(true) }, COMPROBACION)
    }
  })

  const refrescar = () => setConsulta((valor) => valor + 1)

  return {
    datos,
    recibidaEn,
    minutos: useMinutosDesde(recibidaEn),
    estado,
    sinConexion: sinConexion && estado === 'listo',
    consulta,
    refrescar,
    // Tras un error a la vista: vuelve a contarse la carga.
    reintentar: () => {
      setEstado('cargando')
      refrescar()
    },
    // Desde el aviso de datos viejos: si vuelve a fallar, el aviso se queda como estaba.
    releer: () => leer(false)
  }
}
