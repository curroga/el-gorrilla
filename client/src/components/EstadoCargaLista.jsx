export default function EstadoCargaLista({ estado, mensajeCarga, mensajeError, reintentar }) {
  if (estado === 'cargando') return <p role="status">{mensajeCarga}</p>
  if (estado !== 'error') return null

  return (
    <div>
      <p role="alert">{mensajeError}</p>
      <button type="button" className="boton boton-secundario" onClick={reintentar}>Reintentar</button>
    </div>
  )
}
