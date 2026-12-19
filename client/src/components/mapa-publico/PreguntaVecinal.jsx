import { useId, useState } from 'react'
import { registrarEventoVecinalService } from '../../services/calles.service'
import { mismoAviso } from '../../utils/avisosMapa'

export default function PreguntaVecinal({
  calleId, pregunta, opciones, exito, visible = true, senal, pendiente, alPedirCuenta, alCerrar, alEnviar
}) {
  const id = useId()
  const [elegida, setElegida] = useState(() => visible ? opciones.find(({ evento }) => evento.tipo === pendiente) : undefined)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  // Se recuerda a qué aviso se respondió: si llega otro aviso reciente, se puede responder de nuevo.
  const [respondida, setRespondida] = useState(null)
  const enviado = respondida !== null
    && (!visible || respondida.senal === senal || mismoAviso(respondida.senal, senal))
  if (!visible && !enviando && !enviado) return null

  const responder = async ({ evento }) => {
    if (!visible || enviando) return
    if (alPedirCuenta) {
      alPedirCuenta(evento.tipo)
      return
    }
    setEnviando(true)
    setError('')
    try {
      await registrarEventoVecinalService(calleId, evento)
    } catch (fallo) {
      const { status, data } = fallo?.response ?? {}
      const mensaje = status === 404 && typeof data === 'string' ? data : data?.errorMessage
      setError(typeof mensaje === 'string' && mensaje ? mensaje : 'No se ha podido enviar la respuesta.')
      setEnviando(false)
      return
    }
    setRespondida({ senal })
    setElegida(undefined)
    setEnviando(false)
    alEnviar?.()
  }

  return (
    <section className="mapa-pregunta" aria-labelledby={id}>
      <h3 id={id} className={enviado ? 'solo-lector' : undefined}>{pregunta}</h3>
      <p role="status">{enviado ? exito : enviando ? 'Enviando…' : ''}</p>
      {!enviado && <>
        {error && <p role="alert">{error}</p>}
        {elegida && <p>Respuesta elegida: {elegida.texto}</p>}
        <div className="mapa-pregunta-acciones">
          {elegida ? <>
            <button type="button" className="boton boton-secundario" disabled={enviando}
              onClick={() => responder(elegida)}>Confirmar respuesta</button>
            <button type="button" className="boton boton-texto" disabled={enviando}
              onClick={() => { setElegida(undefined); setError('') }}>Cancelar</button>
          </> : opciones.map((opcion) => (
            <button key={opcion.texto} type="button" className="boton boton-secundario" disabled={enviando}
              onClick={() => responder(opcion)}>{opcion.texto}</button>
          ))}
          {alCerrar && <button type="button" className="boton boton-texto" disabled={enviando}
            onClick={alCerrar}>Ahora no</button>}
        </div>
      </>}
    </section>
  )
}
