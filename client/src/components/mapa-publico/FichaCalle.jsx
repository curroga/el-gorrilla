import { useEffect, useRef, useState } from 'react'
import CuentaNecesaria from '../CuentaNecesaria'
import { IconoCoche, IconoLlegar } from '../iconos'
import Azulejo from './Azulejo'
import SelectorCoche from './SelectorCoche'
import PreguntaVecinal from './PreguntaVecinal'
import { reservarPreguntaHuecos, RESPUESTAS_LLEGADA } from '../../utils/avisosMapa'
import { textoDistancia } from '../../utils/distancia'
import { PALABRAS, SimboloEstado } from './SimboloEstado'

const RESPUESTAS_HUECOS = [
  { texto: 'Ninguno', evento: { tipo: 'huecos_vistos', valor: 'ninguno' } },
  { texto: '1 o 2', evento: { tipo: 'huecos_vistos', valor: 'pocos' } },
  { texto: 'Varios', evento: { tipo: 'huecos_vistos', valor: 'varios' } }
]

function Procedencia({ calle: { senal, historico, vivo, caducado } }) {
  const id = 'ficha-procedencia'
  return (
    <>
      <h3 id={id}>De dónde sale el dato</h3>
      <ul className="mapa-fuentes" aria-labelledby={id}>
        {vivo && <li><b>Ahora:</b> <span>{senal.fuente}</span></li>}
        {caducado && <li>El aviso de un vecino ya ha caducado</li>}
        {!vivo && !caducado && (historico
          ? <li><b>Ahora:</b> <span>nadie ha avisado hace poco</span></li> : <li>Nadie ha avisado todavía</li>)}
        {historico ? <li><b>A esta hora:</b> <span>{historico}</span></li>
          : (vivo || caducado) && <li><b>A esta hora:</b> <span>todavía sin histórico</span></li>}
      </ul>
    </>
  )
}

// Ficha de una calle. Solo el contenido: el marco (hoja o panel) pone «volver» y el desplazamiento.
export default function FichaCalle({
  calle, autenticado, usuarioId, reanudar, minutosAviso, aviso, recibidaEn, alAparcar, refrescar
}) {
  const titulo = useRef(null)
  const [accion, setAccion] = useState(null)
  const [selectorAbierto, setSelectorAbierto] = useState(reanudar === 'aparcar')
  const [preguntarHuecos, setPreguntarHuecos] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const { nombre, senal, metros, posicion, vivo } = calle
  const conSelector = autenticado && selectorAbierto

  useEffect(() => {
    // Sin desplazar: la hoja todavía está cambiando de alto.
    if (!conSelector) titulo.current.focus({ preventScroll: true })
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
    <section className="mapa-ficha" aria-labelledby="ficha">
      <Azulejo id="ficha" ref={titulo} nombre={nombre} />
      <p className={`mapa-estado-ficha mapa-estado-${senal.estado}`}>
        <SimboloEstado estado={senal.estado} /><span>{senal.fraseFicha ?? senal.frase}</span>
      </p>
      <p className="mapa-resumen">{metros !== null && `${textoDistancia(metros)} · `}{PALABRAS[senal.estado]}</p>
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
        <div className="mapa-acciones" data-resumen="">
          <button type="button" className="boton boton-primario" onClick={iniciar}>
            <IconoCoche tamano={20} /> Aparcar aquí
          </button>
          {posicion && <a className="boton boton-secundario" target="_blank" rel="noopener noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${posicion.join(',')}`}>
            <IconoLlegar tamano={20} /> Cómo llegar
          </a>}
        </div>
      )}
      {autenticado && preguntarHuecos && <PreguntaVecinal calleId={calle.id} pregunta={`¿Viste más sitios libres en ${nombre}?`}
        opciones={RESPUESTAS_HUECOS} exito="Gracias, tus vecinos lo verán en los próximos minutos"
        alCerrar={() => setPreguntarHuecos(false)} alEnviar={refrescar} />}
      <Procedencia calle={calle} />
      <PreguntaVecinal calleId={calle.id} pregunta="¿Había sitio?" opciones={RESPUESTAS_LLEGADA}
        visible={vivo} senal={aviso} pendiente={reanudar} exito="Respuesta registrada."
        alPedirCuenta={autenticado ? undefined : setAccion} alEnviar={refrescar} />
      <CuentaNecesaria abierta={accion !== null} alCerrar={() => setAccion(null)} accionPendiente={accion} />
    </section>
  )
}
