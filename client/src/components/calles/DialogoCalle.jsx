import { useLayoutEffect, useRef } from 'react'

export default function DialogoCalle({ tituloId, onClose, children }) {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const dialogo = ref.current
    dialogo.showModal()
    return () => {
      if (dialogo.open) dialogo.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="calles-dialogo"
      aria-labelledby={tituloId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      {children}
    </dialog>
  )
}
