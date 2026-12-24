import { useSyncExternalStore } from 'react'

// El mismo corte que styles/mapa-publico.css, portada.css y shell.css: por debajo, hoja y barra flotante.
const ANCHO = '(min-width: 48rem)'

const suscribir = (avisar) => {
  const consulta = window.matchMedia?.(ANCHO)
  consulta?.addEventListener('change', avisar)
  return () => consulta?.removeEventListener('change', avisar)
}
const leer = () => window.matchMedia?.(ANCHO).matches ?? false

export default function useEscritorio() {
  return useSyncExternalStore(suscribir, leer)
}
