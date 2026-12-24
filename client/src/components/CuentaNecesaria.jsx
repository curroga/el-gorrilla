import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { RESPUESTAS_LLEGADA } from '../utils/avisosMapa'
import { estadoDeVuelta, rutaActual, rutaDeVuelta } from '../utils/volverA'
import '../styles/formulario.css'
import '../styles/cuenta-necesaria.css'

// La hoja dice para qué hace falta la cuenta: no es lo mismo aparcar que responder.
const APARCAR = {
  titulo: 'Para avisar de que aparcas necesitas una cuenta',
  texto: 'Así tus vecinos sabrán que ese hueco ya no está'
}
const RESPONDER = {
  titulo: 'Para responder necesitas una cuenta',
  texto: 'Así tus vecinos sabrán si había sitio'
}

const ENFOCABLES = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Hoja inferior que aparece al tocar una acción sin sesión (S2, propuesta §2).
// «Crear cuenta» / «Ya tengo cuenta» llevan a /signup o /login con `{ volverA, accionPendiente }`
// en el estado de navegación, para volver aquí y terminar la acción.
function CuentaNecesaria({ abierta, alCerrar, volverA, accionPendiente }) {
  const location = useLocation()
  const navigate = useNavigate()
  const dialogoRef = useRef(null)
  const primerBotonRef = useRef(null)
  const idTitulo = useId()
  const idTexto = useId()

  // Al abrir, el foco entra en el diálogo; al cerrar, vuelve a quien lo tenía.
  useEffect(() => {
    if (!abierta) return undefined
    const previo = document.activeElement
    primerBotonRef.current?.focus()
    return () => {
      if (previo && typeof previo.focus === 'function' && document.contains(previo)) previo.focus()
    }
  }, [abierta])

  if (!abierta) return null

  const { titulo, texto } = RESPUESTAS_LLEGADA.some(({ evento }) => evento.tipo === accionPendiente) ? RESPONDER : APARCAR

  const ir = (ruta) => {
    const vuelta = rutaDeVuelta(volverA ?? rutaActual(location))
    alCerrar?.()
    navigate(ruta, { state: estadoDeVuelta(vuelta, accionPendiente) })
  }

  const alPulsarTecla = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      alCerrar?.()
      return
    }
    if (e.key !== 'Tab') return
    // Mantener el foco dentro del diálogo modal.
    const enfocables = [...dialogoRef.current.querySelectorAll(ENFOCABLES)]
    if (enfocables.length === 0) return
    const primero = enfocables[0]
    const ultimo = enfocables[enfocables.length - 1]
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault()
      ultimo.focus()
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault()
      primero.focus()
    }
  }

  return createPortal(
    <div className="cuenta-necesaria">
      <div className="hoja-velo" onClick={() => alCerrar?.()} aria-hidden="true" />
      <div
        ref={dialogoRef}
        className="hoja"
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idTexto}
        onKeyDown={alPulsarTecla}
      >
        <span className="hoja-asa" aria-hidden="true" />
        <h2 id={idTitulo} className="hoja-titulo">{titulo}</h2>
        <p id={idTexto} className="hoja-texto">{texto}</p>
        <div className="hoja-acciones">
          <button ref={primerBotonRef} type="button" className="boton boton-primario" onClick={() => ir('/signup')}>
            Crear cuenta
          </button>
          <button type="button" className="boton boton-secundario" onClick={() => ir('/login')}>
            Ya tengo cuenta
          </button>
          <button type="button" className="boton boton-texto" onClick={() => alCerrar?.()}>
            Ahora no
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default CuentaNecesaria
