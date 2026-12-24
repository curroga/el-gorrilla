import { useEffect, useId, useRef, useState } from 'react'
import { getAllCarsService } from '../../services/cars.service'
import { deleteCochesEnCallesService, getAllCallesService } from '../../services/calles.service'
import { aparcadosPropios } from '../../utils/avisosMapa'

function AvisoAparcado({ aparcado, nombre, sesionVigente, alCerrar, alSalir }) {
  const id = useId()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const { calleId, cocheId, modelo, matricula, antiguo } = aparcado
  const salir = async () => {
    if (enviando || !sesionVigente()) return
    setEnviando(true)
    setError('')
    try {
      await deleteCochesEnCallesService(calleId, cocheId, { soloPropietario: true })
    } catch (error) {
      if (!sesionVigente()) return
      const limite = error.response?.status === 429 && error.response.data?.errorMessage
      setError(limite || 'No se ha podido avisar de que te vas.')
      setEnviando(false)
      return
    }
    if (!sesionVigente()) return
    alCerrar()
    alSalir()
  }

  return (
    <section className="mapa-aparcado" aria-labelledby={id}>
      <h2 id={id}>{antiguo ? `¿Sigues aparcado en ${nombre}?` : `¿Te vas de ${nombre}?`}</h2>
      {(modelo || matricula) && <p>{[modelo, matricula].filter(Boolean).join(' · ')}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="mapa-pregunta-acciones">
        <button type="button" className="boton boton-primario" disabled={enviando} onClick={salir}>Me voy</button>
        <button type="button" className="boton boton-secundario" disabled={enviando}
          onClick={alCerrar}>{antiguo ? 'Sigo aparcado' : 'Ahora no'}</button>
      </div>
    </section>
  )
}

export default function AvisosAparcados({ calles, cochesMovidos, alSalir, consulta }) {
  const [aparcados, setAparcados] = useState([])
  const sesionVigente = useRef(() => false)
  const reintentar = useRef(() => {})
  useEffect(() => {
    let vigente = true
    // pendiente → consultando → hecha; si falla una lectura vuelve a «fallida» y se puede reintentar.
    let lectura = 'pendiente'
    sesionVigente.current = () => vigente
    const alCambiarSesion = ({ key }) => {
      if (key !== 'authToken' && key !== null) return
      vigente = false
      setAparcados([])
    }
    window.addEventListener('storage', alCambiarSesion)
    async function consultar() {
      const { data: propios } = await getAllCarsService()
      if (!vigente || !Array.isArray(propios) || propios.length === 0) return
      const { data: privadas } = await getAllCallesService()
      if (vigente) setAparcados(aparcadosPropios(propios, privadas))
    }
    const lanzar = () => {
      if (!vigente || lectura === 'consultando' || lectura === 'hecha') return
      lectura = 'consultando'
      consultar().then(() => {
        lectura = 'hecha'
      }, () => {
        // Sin las dos lecturas no se puede afirmar dónde está un coche: se reintentan las dos más tarde.
        lectura = 'fallida'
      })
    }
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') lanzar()
    }
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    reintentar.current = lanzar
    lanzar()
    return () => {
      vigente = false
      reintentar.current = () => {}
      window.removeEventListener('storage', alCambiarSesion)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [])

  useEffect(() => {
    // Cada refresco del mapa reintenta las lecturas privadas si la última falló.
    reintentar.current()
  }, [consulta])

  // De uno en uno: varios avisos a la vez dejarían sin mapa a una pantalla pequeña.
  const nombreDe = (aparcado) => calles.find(({ id }) => id === aparcado.calleId)?.nombre
  const aparcado = aparcados.find((uno) => nombreDe(uno) && !cochesMovidos.includes(uno.cocheId))
  if (!aparcado) return null
  return <AvisoAparcado key={aparcado.cocheId} aparcado={aparcado} nombre={nombreDe(aparcado)}
    sesionVigente={sesionVigente.current} alSalir={alSalir}
    alCerrar={() => setAparcados((lista) => lista.filter(({ cocheId }) => cocheId !== aparcado.cocheId))} />
}
