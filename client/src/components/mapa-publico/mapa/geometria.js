// Geometría pura del mapa pintado: puntos [x, y] en píxeles, sin Leaflet ni DOM.

const CERCA = 22

const distancia = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay)

// Longitud acumulada hasta cada vértice; la última es la de todo el trazo.
function acumulada(puntos) {
  const largos = [0]
  for (let i = 1; i < puntos.length; i++) largos.push(largos[i - 1] + distancia(puntos[i - 1], puntos[i]))
  return largos
}

// `distancia` se limita al trazo: al repartir muestras, total * n / n puede pasarse por redondeo.
function puntoA(puntos, largos, distancia) {
  const d = Math.min(distancia, largos.at(-1))
  const i = Math.max(1, largos.findIndex((largo) => largo >= d))
  const tramo = largos[i] - largos[i - 1]
  const t = tramo ? (d - largos[i - 1]) / tramo : 0
  const [[ax, ay], [bx, by]] = [puntos[i - 1], puntos[i]]
  return [ax + (bx - ax) * t, ay + (by - ay) * t]
}

// Punto medio por longitud de un trazado [lat, lng].
export function puntoMedio(trazado) {
  // Un grado de longitud mide menos que uno de latitud: sin esto el centro se desplaza en las esquinas.
  const k = Math.cos(trazado[0][0] * Math.PI / 180)
  const plano = trazado.map(([lat, lng]) => [lat, lng * k])
  const largos = acumulada(plano)
  if (!largos.at(-1)) return trazado[0]
  const [lat, x] = puntoA(plano, largos, largos.at(-1) / 2)
  return [lat, x / k]
}

// Quita `corte` píxeles en cada extremo, para que dos calles que se tocan no se fundan.
export function recortar(puntos, corte) {
  const largos = acumulada(puntos)
  const total = largos.at(-1)
  if (!total) return puntos
  const c = Math.min(corte, total * 0.2)
  return [
    puntoA(puntos, largos, c),
    ...puntos.filter((_, i) => largos[i] > c && largos[i] < total - c),
    puntoA(puntos, largos, total - c)
  ]
}

// Puntos a distancias iguales (como mucho `paso`), siempre en número impar para que uno sea el centro.
export function muestrear(puntos, paso) {
  const largos = acumulada(puntos)
  const total = largos.at(-1)
  if (!total) return [puntos[0]]
  const n = 2 * Math.ceil(total / paso / 2)
  return Array.from({ length: n + 1 }, (_, i) => puntoA(puntos, largos, total * i / n))
}

export function distanciaATramo([x, y], [ax, ay], [bx, by]) {
  const vx = bx - ax
  const vy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)))
  return Math.hypot(x - ax - vx * t, y - ay - vy * t)
}

// Id del trazo más cercano al dedo, o null si ninguno queda a mano.
export function calleCercana(punto, trazos, radio = CERCA) {
  let mejor = null
  let menor = radio
  for (const { id, puntos } of trazos) {
    for (let i = 1; i < puntos.length; i++) {
      const d = distanciaATramo(punto, puntos[i - 1], puntos[i])
      if (d < menor || (d === menor && mejor === null)) {
        menor = d
        mejor = id
      }
    }
  }
  return mejor
}

// Rectángulo del mapa que no tapan la hoja, el panel ni el buscador.
export function areaLibre({ x, y }, { top = 0, right = 0, bottom = 0, left = 0 }) {
  return { x: left, y: top, w: Math.max(0, x - left - right), h: Math.max(0, y - top - bottom) }
}
