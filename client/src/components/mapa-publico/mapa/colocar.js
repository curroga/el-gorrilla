// Reparto de símbolos y nombres sobre el mapa. Puro: entran calles en píxeles y rectángulos
// ocupados, sale dónde va cada botón. Así se prueba sin navegador.

// Lado de lo que se toca sobre el mapa. Es el mismo `--objetivo-minimo` con el que
// styles/mapa-publico.css dibuja `.mapa-pin`: si cambia uno, cambia el otro.
export const OBJETIVO = 44
const MEDIO = OBJETIVO / 2
// La calle sin trazado que no cabe queda en un punto pequeño (`.mapa-pin-punto`, 24 px).
const PUNTO = 24
// Hasta dónde se aparta ese punto, en píxeles, para no quedar debajo de otro botón.
const DESVIOS = [0, 12, 24, 36, 48]
const DIRECCIONES = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, -1], [-1, 1]]
const SIMBOLO = { w: OBJETIVO, h: OBJETIVO }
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
  if (!lado) return { ...SIMBOLO, x: x - MEDIO, y: y - MEDIO }
  const { w, h } = lado === 'b' || lado === 't' ? medidas.apilado : medidas.lado
  if (lado === 'r') return { w, h, x: x - MEDIO, y: y - h / 2 }
  if (lado === 'l') return { w, h, x: x + MEDIO - w, y: y - h / 2 }
  if (lado === 'b') return { w, h, x: x - w / 2, y: y - MEDIO }
  if (lado === 't') return { w, h, x: x - w / 2, y: y + MEDIO - h }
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
 * Devuelve Map id → { lado (null = solo símbolo), punto (símbolo encogido), ancla: [x, y], caja: { x, y, w, h } }.
 * La calle pintada que no cabe no lleva símbolo; la que no tiene trazado, al menos un punto.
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

  // Sin trazo pintado, quedarse sin símbolo sería desaparecer del mapa.
  const punto = ({ id, puntos: [ancla, ...mas] }) => {
    if (mas.length || !dentro({ x: ancla[0], y: ancla[1], w: 0, h: 0 }, area)) return null
    const en = (dx, dy) => {
      const caja = { w: PUNTO, h: PUNTO, x: ancla[0] + dx - PUNTO / 2, y: ancla[1] + dy - PUNTO / 2 }
      return { lado: null, punto: true, ancla, caja, rect: caja }
    }
    const huecos = DESVIOS.flatMap((d) => DIRECCIONES.map(([dx, dy]) => en(dx * d, dy * d)))
    return huecos.find(({ rect }) => cabe(rect, id)) ?? en(0, 0)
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
    const sitio = (callada ? null : conNombre(calle, ladosDe(calle.puntos))) ?? simbolo(calle) ?? punto(calle)
    if (sitio) puestas.set(calle.id, sitio)
  }
  for (const calle of resto) {
    const sitio = simbolo(calle) ?? punto(calle)
    if (sitio) puestas.set(calle.id, sitio)
  }
  // Al acercar hay sitio: más calles ganan su nombre, siempre que no tape a ninguna otra.
  if (acercado) {
    for (const calle of resto) {
      const sitio = puestas.has(calle.id) ? conNombre(calle, ['r', 'l', 'p']) : null
      if (sitio && !sitio.ajenas) puestas.set(calle.id, sitio)
    }
  }
  return new Map([...puestas].map(([id, { lado, punto, ancla, caja }]) => [id, { lado, punto, ancla, caja }]))
}
