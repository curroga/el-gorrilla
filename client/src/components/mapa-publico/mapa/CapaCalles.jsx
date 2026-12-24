import { useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { DomUtil } from 'leaflet'
import { useMap } from 'react-leaflet'
import { SimboloEstado } from '../SimboloEstado'
import { colocar, OBJETIVO } from './colocar'
import { areaLibre, calleCercana, muestrear, recortar } from './geometria'

const CORTE = 7
const PASO = 10
const ZOOM_NOMBRES = 17
// En el escritorio las mejores ya caben a 17: al abrir solo lo llevan ellas, y las demás al acercar.
const ZOOM_NOMBRES_PANEL = 17.25
const NO_ES_MAPA = 'button, a, .leaflet-control, [data-obstaculo]'

// Mide el nombre con el mismo marcado y las mismas clases que el botón real.
function medir(capa, nombre) {
  const tamano = (lado) => {
    const caja = document.createElement('div')
    caja.className = `mapa-pin con-nombre lado-${lado}`
    caja.style.visibility = 'hidden'
    const simbolo = document.createElement('i')
    const texto = document.createElement('span')
    texto.textContent = nombre
    caja.append(simbolo, texto)
    capa.append(caja)
    const { offsetWidth: w, offsetHeight: h } = caja
    caja.remove()
    return { w: Math.max(OBJETIVO, w), h: Math.max(OBJETIVO, h) }
  }
  return { lado: tamano('r'), apilado: tamano('b') }
}

// Controles de Leaflet y cualquier elemento con `data-obstaculo` dentro del mapa o flotando sobre él.
function obstaculos(contenedor) {
  const base = contenedor.getBoundingClientRect()
  return [...(contenedor.closest('.portada-mapa') ?? contenedor).querySelectorAll('.leaflet-control, [data-obstaculo]')]
    .map((elemento) => elemento.getBoundingClientRect())
    .filter(({ width, height }) => width && height)
    .map(({ left, top, width: w, height: h }) => ({ x: left - base.left, y: top - base.top, w, h }))
}

const camino = (puntos) => `M${puntos.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`

export default function CapaCalles({ calles, elegida, nombradas, nombrarElegida, margen, panel, ubicacion, alElegir }) {
  const mapa = useMap()
  const [vista, actualizar] = useReducer((n) => n + 1, 0)
  const [colocadas, setColocadas] = useState([])
  const raiz = useRef(null)
  const grupo = useRef(null)
  const yo = useRef(null)
  const botones = useRef(new Map())
  const medidas = useRef(new Map())
  // Desde dónde se pintó, para escalar lo pintado mientras dura un zoom.
  const pintado = useRef(null)

  // Leaflet mueve la capa al arrastrar; los píxeles solo cambian al terminar un movimiento.
  const { trazos, posiciones } = useMemo(() => {
    const origen = mapa.getPixelOrigin()
    const enCapa = (punto) => {
      const { x, y } = mapa.project(punto).subtract(origen)
      return [x, y]
    }
    return {
      trazos: calles.flatMap(({ id, trazado, senal }) => trazado
        ? [{ id, estado: senal.estado, puntos: recortar(trazado.map(enCapa), CORTE) }] : []),
      posiciones: new Map(calles.flatMap(({ id, posicion }) => posicion ? [[id, enCapa(posicion)]] : []))
    }
  // `vista` avisa de que ha cambiado la proyección, que vive fuera de React.
  }, [calles, mapa, vista])

  useLayoutEffect(() => {
    pintado.current = { origen: mapa.unproject(mapa.getPixelOrigin()), zoom: mapa.getZoom() }
    grupo.current.style.transform = ''
  }, [mapa, trazos])

  const situarYo = (enCapa) => {
    if (ubicacion) DomUtil.setPosition(yo.current, enCapa(ubicacion).round())
  }
  // Antes del reparto, que lo mide como un obstáculo más.
  useLayoutEffect(() => situarYo((punto) => mapa.latLngToLayerPoint(punto)), [mapa, ubicacion, vista])

  // `aviso` no recorta el área: solo dice que hay que volver a medir los obstáculos.
  const { top, right, bottom, left, aviso } = margen
  const claveNombradas = nombradas.join()
  useLayoutEffect(() => {
    const tamano = mapa.getSize()
    const { x: ox, y: oy } = mapa.layerPointToContainerPoint([0, 0])
    const enMapa = ([x, y]) => [x + ox, y + oy]
    const porId = new Map(trazos.map((trazo) => [trazo.id, trazo]))
    const conSitio = calles.filter(({ id }) => posiciones.has(id))
    let puestas
    if (tamano.x && tamano.y) {
      const acercado = mapa.getZoom() >= (panel ? ZOOM_NOMBRES_PANEL : ZOOM_NOMBRES)
      puestas = colocar({
        calles: conSitio.map(({ id, nombre, senal }) => {
          if ((acercado || id === elegida || nombradas.includes(id)) && !medidas.current.has(nombre)) {
            medidas.current.set(nombre, medir(raiz.current, nombre))
          }
          const trazo = porId.get(id)
          return {
            id,
            estado: senal.estado,
            puntos: trazo ? muestrear(trazo.puntos.map(enMapa), PASO) : [enMapa(posiciones.get(id))],
            medidas: medidas.current.get(nombre)
          }
        }),
        area: areaLibre(tamano, { top, right, bottom, left }),
        ocupado: obstaculos(mapa.getContainer()),
        elegida,
        nombradas,
        nombrarElegida,
        acercado
      })
    } else {
      // Sin tamaño (mapa aún oculto) no hay sitio que repartir: no se descarta ninguna calle.
      puestas = new Map(conSitio.map(({ id }) => {
        const [x, y] = enMapa(posiciones.get(id))
        return [id, { lado: null, ancla: [x, y], caja: { x: x - OBJETIVO / 2, y: y - OBJETIVO / 2 } }]
      }))
    }
    setColocadas([...puestas].map(([id, { lado, punto, ancla: [x, y], caja }]) => ({
      id, lado, punto, ancla: mapa.containerPointToLatLng([x, y]), desvio: [caja.x - x, caja.y - y]
    })))
  // `nombradas` llega como lista nueva en cada render: cuenta su contenido.
  }, [mapa, calles, trazos, posiciones, elegida, claveNombradas, nombrarElegida, ubicacion, top, right, bottom, left, aviso, panel])

  const situar = (enCapa) => {
    situarYo(enCapa)
    for (const { id, ancla, desvio } of colocadas) {
      const boton = botones.current.get(id)
      if (boton) DomUtil.setPosition(boton, enCapa(ancla).add(desvio).round())
    }
  }
  const escalar = (enCapa, zoom) => {
    const { x, y } = enCapa(pintado.current.origen)
    grupo.current.style.transform = `translate(${x}px, ${y}px) scale(${mapa.getZoomScale(zoom, pintado.current.zoom)})`
    situar(enCapa)
  }

  // Sin dependencias de `situar`: solo hay que recolocar cuando cambia el reparto.
  useLayoutEffect(() => situar((punto) => mapa.latLngToLayerPoint(punto)), [mapa, colocadas])

  // El recorrido del evento y no `closest`: React atiende antes el clic y al repintar puede soltar lo que se tocó.
  const calleEn = ({ layerPoint: { x, y }, originalEvent }) =>
    originalEvent.composedPath().some((nodo) => nodo.matches?.(NO_ES_MAPA)) ? null : calleCercana([x, y], trazos)

  const oyentes = useRef(null)
  useLayoutEffect(() => {
    oyentes.current = {
      moveend: actualizar,
      resize: actualizar,
      // Animación de zoom de Leaflet: el mismo cálculo que usan sus propios marcadores.
      zoomanim: ({ center, zoom }) => escalar((punto) => mapa._latLngToNewLayerPoint(punto, zoom, center), zoom),
      zoom: () => escalar((punto) => mapa.latLngToLayerPoint(punto), mapa.getZoom()),
      // Leaflet no emite `click` al terminar un arrastre.
      click: (e) => {
        const id = calleEn(e)
        if (id !== null) alElegir(id)
      },
      mousemove: (e) => mapa.getContainer().classList
        .toggle('mapa-sobre-calle', !e.originalEvent.buttons && calleEn(e) !== null)
    }
  })
  // Se escucha una sola vez: `useMapEvents` se da de baja en cada render y perdería el
  // `moveend` que provoca la cámara en ese mismo render. Y en un efecto de disposición, que
  // corre antes que el de la cámara aunque las calles lleguen a la vez que esta capa.
  useLayoutEffect(() => {
    const oir = (e) => oyentes.current[e.type](e)
    const tipos = Object.keys(oyentes.current).join(' ')
    mapa.on(tipos, oir)
    return () => mapa.off(tipos, oir)
  }, [mapa])

  const porId = new Map(calles.map((calle) => [calle.id, calle]))
  const sitios = new Map(colocadas.map((sitio) => [sitio.id, sitio]))
  // Las mejores se pintan encima y la elegida la última.
  const pintadas = [...trazos].reverse().sort((a, b) => (a.id === elegida) - (b.id === elegida))
  const hayElegida = porId.has(elegida)

  return (
    <div ref={raiz}>
      <svg className="mapa-trazos" width="1" height="1" aria-hidden="true" focusable="false">
        <g ref={grupo} className="leaflet-zoom-animated">
          {pintadas.map(({ id, estado, puntos }) => {
            const d = camino(puntos)
            const esElegida = id === elegida
            return (
              <g key={id} className={`mapa-estado-${estado}${hayElegida && !esElegida ? ' mapa-trazo-atenuado' : ''}`}>
                {esElegida && <path className="mapa-trazo-halo" d={d} />}
                <path className={esElegida ? 'mapa-trazo-halo-dentro' : 'mapa-trazo-corte'} d={d} />
                <path className={`mapa-trazo-${estado}`} d={d} />
                {estado === 'dificil' && <path className="mapa-trazo-hueco" d={d} />}
              </g>
            )
          })}
        </g>
      </svg>
      {calles.map(({ id, nombre, senal: { frase, estado } }) => {
        const sitio = sitios.get(id)
        if (!sitio) return null
        const clases = ['mapa-pin', 'leaflet-zoom-animated']
        if (sitio.lado) clases.push('con-nombre', `lado-${sitio.lado}`)
        if (sitio.punto) clases.push('mapa-pin-punto')
        if (id === elegida) clases.push('mapa-pin-elegido')
        return (
          <button key={id} type="button" className={clases.join(' ')} data-calle={id}
            ref={(nodo) => { if (nodo) botones.current.set(id, nodo); else botones.current.delete(id) }}
            aria-label={`${nombre}: ${frase}`} aria-pressed={id === elegida}
            onClick={(e) => {
              // Arrastrar el mapa desde un símbolo no elige; con el teclado `detail` es 0.
              if (!e.detail || !mapa.dragging?.moved()) alElegir(id)
            }}>
            <i className={`mapa-estado-${estado}`}><SimboloEstado estado={estado} /></i>
            {sitio.lado && <span>{nombre}</span>}
          </button>
        )
      })}
      {ubicacion && <span ref={yo} className="mapa-yo leaflet-zoom-animated" role="img" aria-label="Tu ubicación"
        data-obstaculo="" />}
    </div>
  )
}
