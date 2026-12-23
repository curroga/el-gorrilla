import { useId, useLayoutEffect, useRef, useState } from 'react'

// Borrar un coche no se puede deshacer: nada se envía hasta confirmar aquí.
function DialogoEliminarCoche({ coche, onConfirmar, onCancelar }) {
  const id = useId()
  const dialogo = useRef(null)
  const botonCancelar = useRef(null)
  const [eliminando, setEliminando] = useState(false)

  useLayoutEffect(() => {
    const modal = dialogo.current
    modal.showModal()
    // la opción segura recibe el foco, para que un Intro de más no borre el coche
    botonCancelar.current.focus()
    return () => { if (modal.open) modal.close() }
  }, [])

  // con la petición en marcha ya no se puede cancelar: cerrar daría a entender que sí
  const cancelar = () => {
    if (eliminando) return
    // se cierra antes de avisar: con el diálogo abierto, el resto de la página no admite el foco
    dialogo.current.close()
    onCancelar()
  }

  const confirmar = async () => {
    setEliminando(true)
    await onConfirmar()
  }

  return (
    <dialog ref={dialogo} className="coches-dialogo" aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-texto`}
      onCancel={(event) => {
        event.preventDefault()
        cancelar()
      }}>
      <div className="coches-formulario">
        <h2 id={`${id}-titulo`}>¿Eliminar este coche?</h2>
        <p id={`${id}-texto`} className="coches-dialogo-texto">
          Se eliminará <strong>{coche.modelo}, {coche.matricula}</strong>. Esta acción no se puede deshacer.
        </p>
        <div className="coches-acciones">
          <button ref={botonCancelar} type="button" className="boton boton-secundario" onClick={cancelar} disabled={eliminando}>Cancelar</button>
          <button type="button" className="boton boton-secundario coches-eliminar" onClick={confirmar} disabled={eliminando}>Eliminar</button>
        </div>
      </div>
    </dialog>
  )
}

export default DialogoEliminarCoche
