import { useEffect, useRef, useState } from 'react'
import CuentaNecesaria from '../CuentaNecesaria'
import { IconoCoche } from '../iconos'
import SelectorCoche from './SelectorCoche'
import PreguntaVecinal from './PreguntaVecinal'
import { reservarPreguntaHuecos, RESPUESTAS_LLEGADA } from '../../utils/avisosMapa'
import { SimboloEstado } from './SimboloEstado'

const RESPUESTAS_HUECOS = [
  { texto: 'Ninguno', evento: { tipo: 'huecos_vistos', valor: 'ninguno' } },
  { texto: '1 o 2', evento: { tipo: 'huecos_vistos', valor: 'pocos' } },
  { texto: 'Varios', evento: { tipo: 'huecos_vistos', valor: 'varios' } }
]

export default function FichaCalle({
  calle, autenticado, usuarioId, reanudar, minutosAviso, aviso, recibidaEn, alVolver, alAparcar, refrescar
}) {
  const titulo = useRef(null)
  const [accion, setAccion] = useState(null)
  const [selectorAbierto, setSelectorAbierto] = useState(reanudar === 'aparcar')
  const [preguntarHuecos, setPreguntarHuecos] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const { nombre, senal, historico } = calle
  const conSelector = autenticado && selectorAbierto

  useEffect(() => {
    if (!conSelector) titulo.current.focus()
  }, [conSelector])

  const iniciar = () => {
    if (autenticado) {
      setConfirmado(false)
      setPreguntarHuecos(false)
      setSelectorAbierto(true)
    } else {
      setAccion('aparcar')
    }
  }

  return (
    <section className="mapa-hoja mapa-ficha" aria-labelledby="ficha">
      <button type="button" className="boton boton-texto mapa-volver" onClick={alVolver}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        Volver a la lista de calles
      </button>
      <p className="mapa-barrio">Tu barrio</p>
      <h2 id="ficha" ref={titulo} tabIndex={-1}>{nombre}</h2>
      <p className={`mapa-estado-ficha mapa-estado-${senal.estado}`}><SimboloEstado estado={senal.estado} />{senal.fraseFicha ?? senal.frase}</p>
      <h3>De dónde sale el dato</h3>
      <ul className="mapa-fuentes">
        <li>{senal.fuenteFicha ?? senal.fuente}</li>
        {historico && senal.fuente !== historico.fuente && <li>{historico.ficha}</li>}
      </ul>
      <p role="status">{confirmado ? 'Aparcamiento registrado.' : ''}</p>
      {conSelector ? (
        <SelectorCoche calleId={calle.id} alCancelar={() => setSelectorAbierto(false)}
          alConfirmar={(cocheId, aparcadoEn, indicacion) => {
            if (titulo.current) {
              setSelectorAbierto(false)
              setConfirmado(true)
              // El servidor ve la edad exacta: su «si» prevalece sobre los minutos redondeados.
              // Sin cabecera se estima con la lectura pública; la cuota diaria se aplica siempre.
              const minutos = indicacion === 'si' ? null : minutosAviso
              setPreguntarHuecos(indicacion !== 'no' && reservarPreguntaHuecos(usuarioId, minutos, recibidaEn, aparcadoEn))
            }
            alAparcar(cocheId)
          }} />
      ) : (
        <button type="button" className="boton boton-primario" onClick={iniciar}>
          <IconoCoche tamano={20} /> Aparcar aquí
        </button>
      )}
      {autenticado && preguntarHuecos && <PreguntaVecinal calleId={calle.id} pregunta={`¿Viste más sitios libres en ${nombre}?`}
        opciones={RESPUESTAS_HUECOS} exito="Gracias, tus vecinos lo verán en los próximos minutos"
        alCerrar={() => setPreguntarHuecos(false)} alEnviar={refrescar} />}
      <PreguntaVecinal calleId={calle.id} pregunta="¿Fuiste?" opciones={RESPUESTAS_LLEGADA}
        visible={minutosAviso !== null} senal={aviso} pendiente={reanudar} exito="Respuesta registrada."
        alPedirCuenta={autenticado ? undefined : setAccion} alEnviar={refrescar} />
      <CuentaNecesaria abierta={accion !== null} alCerrar={() => setAccion(null)} accionPendiente={accion} />
    </section>
  )
}
