import '@testing-library/jest-dom'

// Node 25+ expone un `localStorage` global vacío (sin --localstorage-file) que tapa el de jsdom.
// Si no hay uno usable, ponemos uno en memoria con la misma interfaz.
if (typeof globalThis.localStorage === 'undefined' || typeof globalThis.localStorage?.getItem !== 'function') {
  const datos = new Map()
  const almacen = {
    getItem: (clave) => (datos.has(String(clave)) ? datos.get(String(clave)) : null),
    setItem: (clave, valor) => { datos.set(String(clave), String(valor)) },
    removeItem: (clave) => { datos.delete(String(clave)) },
    clear: () => { datos.clear() },
    key: (i) => [...datos.keys()][i] ?? null,
    get length() { return datos.size }
  }
  Object.defineProperty(globalThis, 'localStorage', { value: almacen, configurable: true, writable: true })
}
