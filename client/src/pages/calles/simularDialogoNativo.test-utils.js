import { afterAll, beforeAll } from 'vitest'

// jsdom no implementa la capa modal; el navegador gestiona foco, fondo inerte y Escape.
export function simularDialogoNativo() {
  const prototype = HTMLDialogElement.prototype
  if (typeof prototype.showModal === 'function') return

  beforeAll(() => {
    Object.defineProperties(prototype, {
      showModal: { configurable: true, value() { this.open = true } },
      close: { configurable: true, value() { this.open = false } }
    })
  })
  afterAll(() => {
    delete prototype.showModal
    delete prototype.close
  })
}
