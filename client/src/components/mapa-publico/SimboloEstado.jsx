const trazos = {
  libre: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z',
  pocas: 'M8 1.8 14.6 13.6H1.4Z',
  dificil: 'M8 2.4a5.6 5.6 0 1 0 0 11.2A5.6 5.6 0 0 0 8 2.4Z',
  'sin-datos': 'M5.2 6a2.8 2.8 0 1 1 4.4 2.3C8.5 9 8 9.5 8 10.5M8 13v.1'
}

// La palabra acompaña siempre al símbolo y al color.
export const PALABRAS = { libre: 'Más probable', pocas: 'Posible', dificil: 'Difícil', 'sin-datos': 'Sin datos' }

export function SimboloEstado({ estado }) {
  return (
    <svg className="mapa-simbolo" width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
      <path d={trazos[estado]} className={`mapa-estado-${estado}`} />
    </svg>
  )
}
