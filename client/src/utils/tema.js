// Preferencia de tema (S10): "auto" (sigue al sistema), "light" o "dark".
// index.html lleva una copia en línea de resolverTema + aplicarTema para pintar el tema
// correcto antes de que cargue React; src/utils/tema.test.js comprueba que coinciden.

export const CLAVE_TEMA = 'gorrilla-tema'
export const PREFERENCIAS = ['auto', 'light', 'dark']
export const CONSULTA_OSCURO = '(prefers-color-scheme: dark)'

// Color de la barra del navegador móvil (`meta theme-color`): el fondo de cada tema (tokens.css).
export const COLOR_BARRA = { light: '#faf8f5', dark: '#1a1a2e' }

export function normalizarPreferencia(valor) {
  return PREFERENCIAS.includes(valor) ? valor : 'auto'
}

export function resolverTema(preferencia, sistemaOscuro) {
  const p = normalizarPreferencia(preferencia)
  if (p === 'auto') return sistemaOscuro ? 'dark' : 'light'
  return p
}

export function leerPreferencia() {
  try {
    return normalizarPreferencia(window.localStorage.getItem(CLAVE_TEMA))
  } catch {
    return 'auto'
  }
}

export function guardarPreferencia(preferencia) {
  try {
    window.localStorage.setItem(CLAVE_TEMA, normalizarPreferencia(preferencia))
  } catch {
    // Sin almacenamiento (modo privado estricto): el tema se aplica igual, solo no se recuerda.
  }
}

export function consultaSistema() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
  try {
    return window.matchMedia(CONSULTA_OSCURO)
  } catch {
    // Igual que el script en línea de index.html: si falla, se trata como sistema claro.
    return null
  }
}

export function aplicarTema(tema, doc = document) {
  doc.documentElement.dataset.theme = tema
  const meta = doc.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', COLOR_BARRA[tema])
}
