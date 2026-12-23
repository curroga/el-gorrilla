// Reparto de símbolos y nombres sobre el mapa. Puro: entran calles en píxeles y rectángulos
// ocupados, sale dónde va cada botón. Así se prueba sin navegador.

const SIMBOLO = { w: 44, h: 44 }
const COLA = 10
const AIRE = 3
// Fracciones del trazo donde puede ir el símbolo: primero el centro y luego hacia los extremos.
const SITIOS = [0.5, 0.34, 0.66, 0.2, 0.8, 0.08, 0.92]
// Tapar una calle con sitio sale más caro que tapar una sin datos.
const PESO = { libre: 3, pocas: 2 }

const chocan = (a, b) => a.x < b.x + b.w + AIRE && b.x < a.x + a.w + AIRE
  && a.y < b.y + b.h + AIRE && b.y < a.y + a.h + AIRE
const dentro = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h
const bajo = (r, puntos, holgura) => puntos.filter(([x, y]) => x > r.x - holgura && x < r.x + r.w + holgura
  && y > r.y - holgura && y < r.y + r.h + holgura).length

// Lados del nombre respecto al símbolo: 'r' y 'l' al lado, 'b' y 't' debajo y encima,
// 'p' flotando encima con una punta que señala la calle.
function rectangulo(lado, [x, y], medidas) {
  if (!lado) return { ...SIMBOLO, x: x - 22, y: y - 22 }
  const { w, h } = lado === 'b' || lado === 't' ? medidas.apilado : medidas.lado
  if (lado === 'r') return { w, h, x: x - 22, y: y - h / 2 }
  if (lado === 'l') return { w, h, x: x + 22 - w, y: y - h / 2 }
  if (lado === 'b') return { w, h, x: x - w / 2, y: y - 22 }
  if (lado === 't') return { w, h, x: x - w / 2, y: y + 22 - h }
  return { w, h, x: x - w / 2, y: y - h - COLA }
}

function anclas(puntos, area) {
  const enSitios = (lista) => SITIOS.map((t) => lista[Math.round(t * (lista.length - 1))])
  if (puntos.length === 1) return puntos
  const visibles = puntos.filter(([x, y]) => dentro({ x, y, w: 0, h: 0 }, area))
  // De una calle que se sale de la pantalla también valen los sitios de su parte visible.
  return visibles.length && visibles.length < puntos.length
    ? [...enSitios(puntos), ...enSitios(visibles)] : enSitios(puntos)
}

const ladosDe = (puntos) => {
  const [[ax, ay], [bx, by]] = [puntos[0], puntos.at(-1)]
  return Math.abs(bx - ax) >= Math.abs(by - ay) ? ['p', 'r', 'l', 'b', 't'] : ['r', 'l', 'p', 'b', 't']
}

/**
 * calles: [{ id, estado, puntos: muestras uniformes del trazo (o un solo punto), medidas: { lado, apilado } }]
 *   de mejor a peor; `ocupado` son los controles y todo lo que ya está sobre el mapa.
 * Devuelve Map id → { lado (null = solo símbolo), ancla: [x, y], caja: { x, y, w, h } }.
 * La calle que no cabe no aparece.
 */
export function colocar({
  calles, area, ocupado = [], elegida = null, nombradas = [], nombrarElegida = true, acercado = false
}) {
  const puestas = new Map()
  const porId = new Map(calles.map((calle) => [calle.id, calle]))
  // Una calle sin trazado no está pintada: no hay nada que tapar.
  const pintadas = calles.filter(({ puntos }) => puntos.length > 1).map(({ id, estado, puntos }) => ({
    id, peso: PESO[estado] ?? 1, puntos: puntos.filter(([x, y]) => dentro({ x, y, w: 0, h: 0 }, area))
  }))

  const cabe = (caja, id) => dentro(caja, area) && !ocupado.some((otro) => chocan(caja, otro))
    && ![...puestas].some(([otra, { rect }]) => otra !== id && chocan(caja, rect))

  const simbolo = ({ id, puntos }) => {
    for (const ancla of anclas(puntos, area)) {
      const caja = rectangulo(null, ancla)
      if (cabe(caja, id)) return { lado: null, ancla, caja, rect: caja }
    }
    return null
  }

  const conNombre = ({ id, puntos, medidas }, lados) => {
    const propia = pintadas.find((calle) => calle.id === id)?.puntos ?? []
    let mejor = null
    lados.forEach((lado, i) => anclas(puntos, area).forEach((ancla, j) => {
      const caja = rectangulo(lado, ancla, medidas)
      // La punta también ocupa sitio, aunque no forme parte del botón.
      const rect = lado === 'p' ? { ...caja, h: caja.h + COLA } : caja
      if (!cabe(rect, id)) return
      if (bajo(caja, propia, AIRE) > propia.length * 0.6) return
      const ajenas = pintadas.reduce((n, calle) => calle.id === id ? n : n + calle.peso * bajo(caja, calle.puntos, AIRE), 0)
      const coste = ajenas + 1.5 * bajo(caja, propia, AIRE) + i * 0.5 + j * 0.3
      if (!mejor || coste < mejor.coste) mejor = { lado, ancla, caja, rect, ajenas, coste }
    }))
    return mejor
  }

  const primeras = [...new Set([elegida, ...nombradas])].flatMap((id) => porId.get(id) ?? [])
  const resto = calles.filter((calle) => !primeras.includes(calle))
  for (const calle of primeras) {
    const callada = calle.id === elegida && !nombrarElegida
    const sitio = (callada ? null : conNombre(calle, ladosDe(calle.puntos))) ?? simbolo(calle)
    if (sitio) puestas.set(calle.id, sitio)
  }
  for (const calle of resto) {
    const sitio = simbolo(calle)
    if (sitio) puestas.set(calle.id, sitio)
  }
  // Al acercar hay sitio: más calles ganan su nombre, siempre que no tape a ninguna otra.
  if (acercado) {
    for (const calle of resto) {
      const sitio = puestas.has(calle.id) ? conNombre(calle, ['r', 'l', 'p']) : null
      if (sitio && !sitio.ajenas) puestas.set(calle.id, sitio)
    }
  }
  return new Map([...puestas].map(([id, { lado, ancla, caja }]) => [id, { lado, ancla, caja }]))
}
