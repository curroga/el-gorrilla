// Simula window.matchMedia('(prefers-color-scheme: dark)') con un sistema que se puede cambiar en el test.
export function mockSistemaOscuro(inicial) {
  const oyentes = new Set()
  const mql = {
    matches: inicial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_tipo, fn) => oyentes.add(fn),
    removeEventListener: (_tipo, fn) => oyentes.delete(fn),
    addListener: (fn) => oyentes.add(fn),
    removeListener: (fn) => oyentes.delete(fn)
  }
  window.matchMedia = vi.fn(() => mql)
  return {
    cambiar(oscuro) {
      mql.matches = oscuro
      oyentes.forEach((fn) => fn({ matches: oscuro, media: mql.media }))
    },
    oyentes
  }
}
