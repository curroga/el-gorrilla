// Transición (fase 1): las pantallas que aún no se han rediseñado usan colores fijos pensados
// para fondo claro. Este envoltorio las deja siempre en el tema claro (tokens.css le da los
// valores claros) mientras el resto de la app sigue el tema elegido. Se quita en T8–T10.
function PantallaAntigua({ children }) {
  return <div className="pantalla-antigua">{children}</div>
}

export default PantallaAntigua
