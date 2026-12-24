import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import { IconoVolver } from '../iconos'
import { alSoltar, contigua, paradasDeFicha, paradasDeLista } from './paradas'

const NOMBRES = { recogida: 'recogida', minima: 'pequeña', media: 'mediana', total: 'completa' }
// Menos que esto es una pulsación con el dedo inquieto.
const INICIO = 6
const ALTO_MINIMO = 60
// La lista no se cierra: por debajo de su parada más baja solo cede, con resistencia, el aire que
// hay bajo el texto.
const CEDE = 12
// Solo cuenta la velocidad del final del gesto: quien frena y suelta no está lanzando.
const RECIENTE = 100

/**
 * Hoja inferior del móvil: sirve de marco a la lista y a la ficha, que no saben dónde están.
 * franja: lo que se lee con la lista recogida; sin ella no se puede recoger.
 * parada: la elegida ('recogida', 'minima', 'media' o 'total'); puede no existir si el contenido es corto.
 * alMedir(px): cuánto mapa tapa. alLlenar(bool): si ha quedado completa.
 * `data-resumen` marca lo que debe verse con la hoja pequeña y, en la ficha, al abrirla.
 */
export default function HojaCalles({ ficha, parada, alCambiar, alCerrar, arrastrando, alArrastrar, alMedir, alLlenar, asaRef, franja, children }) {
  const id = useId()
  const hoja = useRef(null)
  const contenido = useRef(null)
  const gesto = useRef(null)
  const movido = useRef(false)
  const [altura, setAltura] = useState(null)
  const [medidas, setMedidas] = useState({ alto: window.innerHeight, resumen: 0, todo: 0, ficha: 0, acciones: 0 })
  const medida = useRef(medidas)

  const medir = useCallback(() => {
    const cabeza = hoja.current.firstElementChild.offsetHeight
    const caja = contenido.current
    const resumen = [...caja.querySelectorAll('[data-resumen]')].at(-1)
    const antes = medida.current
    const ahora = { ...antes, alto: hoja.current.parentElement.clientHeight || window.innerHeight }
    const todo = caja.offsetHeight && caja.offsetHeight + cabeza
    const visible = resumen ? resumen.getBoundingClientRect().bottom - caja.getBoundingClientRect().top : 0
    const hastaResumen = visible && Math.ceil(visible + parseFloat(getComputedStyle(caja).paddingBottom)) + cabeza
    if (ficha) {
      ahora.ficha = todo
      ahora.acciones = hastaResumen
    // Con la hoja completa el contenido es otro: valen las medidas de la lista corta.
    } else if (parada !== 'total') {
      ahora.resumen = hastaResumen
      ahora.todo = resumen ? todo : 0
    }
    // Se compara aquí: pedir un estado igual tras cada pintado acaba en un bucle de React.
    if (Object.keys(ahora).every((clave) => ahora[clave] === antes[clave])) return
    medida.current = ahora
    setMedidas(ahora)
  }, [ficha, parada])

  useLayoutEffect(medir, [medir, children])
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const observador = new ResizeObserver(medir)
    observador.observe(contenido.current)
    observador.observe(hoja.current.parentElement)
    return () => observador.disconnect()
  }, [medir])

  const paradas = ficha ? paradasDeFicha({ alto: medidas.alto, todo: medidas.ficha, resumen: medidas.acciones })
    : paradasDeLista({ ...medidas, recogible: Boolean(franja) })
  const nombres = Object.keys(paradas)
  const base = ficha ? nombres[0] : 'minima'
  const actual = nombres.includes(parada) ? parada : base
  const unica = nombres.length === 1

  // Completa, el mapa queda inerte detrás: no hace falta recolocar nada para lo que no se ve.
  const tapado = actual === 'total' ? paradas[base] : paradas[actual]
  useLayoutEffect(() => alMedir(tapado), [alMedir, tapado])
  useLayoutEffect(() => alLlenar(actual === 'total'), [alLlenar, actual])
  // El crédito del mapa va pegado a la hoja también a mitad de un arrastre, sin repintar el mapa.
  const alto = altura ?? paradas[actual]
  useLayoutEffect(() => {
    const marco = hoja.current.parentElement
    marco.style.setProperty('--hoja-alto', `${alto}px`)
    return () => marco.style.removeProperty('--hoja-alto')
  }, [alto])
  // También a mitad de un arrastre: la lista se cambia por la franja antes de que se corte el título.
  const recogida = Boolean(paradas.recogida) && alto < (paradas.recogida + paradas.minima) / 2
  useLayoutEffect(() => { contenido.current.parentElement.scrollTop = 0 }, [ficha, actual])

  const alTocar = (e) => {
    if (e.button) return
    movido.current = false
    gesto.current = { y: e.clientY, altura: hoja.current.offsetHeight || paradas[actual], muestras: [] }
    // Sin captura, un dedo que sale del asa dejaría la hoja a medias.
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const alMover = (e) => {
    const inicio = gesto.current
    if (!inicio) return
    const subido = inicio.y - e.clientY
    if (!movido.current) {
      if (Math.abs(subido) < INICIO) return
      movido.current = true
      alArrastrar(true)
    }
    const pedida = inicio.altura + subido
    const suelo = paradas[nombres[0]]
    const minimo = ficha ? ALTO_MINIMO : suelo - Math.min(CEDE, Math.max(0, suelo - pedida) / 6)
    inicio.actual = Math.max(minimo, Math.min(medidas.alto, pedida))
    inicio.muestras.push([performance.now(), e.clientY])
    setAltura(inicio.actual)
  }
  const terminar = (cancelado) => {
    const inicio = gesto.current
    gesto.current = null
    if (!inicio || !movido.current) return
    setAltura(null)
    alArrastrar(false)
    const ahora = performance.now()
    const [primera, ...resto] = inicio.muestras.filter(([momento]) => ahora - momento <= RECIENTE)
    const ultima = resto.at(-1)
    const velocidad = cancelado || !ultima ? 0 : (primera[1] - ultima[1]) / Math.max(1, ultima[0] - primera[0])
    const siguiente = alSoltar({ paradas, altura: inicio.actual, velocidad, cerrable: ficha })
    if (siguiente) alCambiar(siguiente)
    else alCerrar()
  }
  const alPulsar = (e) => {
    // El clic que llega tras un arrastre no cuenta; con el teclado `detail` es 0.
    if (movido.current && e.detail) return
    if (unica && ficha) alCerrar()
    // Recogerla es algo que se busca bajándola: al recorrer tamaños se vuelve a la pequeña.
    else alCambiar(nombres[nombres.indexOf(actual) + 1] ?? base)
  }
  const alTeclear = (e) => {
    const paso = { ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (!paso) return
    e.preventDefault()
    if (ficha && paso < 0 && actual === nombres[0]) alCerrar()
    else alCambiar(contigua(paradas, actual, paso))
  }

  const clases = ['hoja-mapa']
  if (arrastrando) clases.push('hoja-mapa-arrastrando')
  if (actual === 'total') clases.push('hoja-mapa-total')
  // Pequeña no se desplaza (debajo solo hay filas escondidas), salvo que ni las tres quepan.
  const fija = recogida || actual === 'minima' && !arrastrando && medidas.resumen <= paradas.minima
  return (
    <div ref={hoja} className={clases.join(' ')} style={{ height: `${alto}px` }}>
      <div className="hoja-mapa-cabeza">
        {ficha && <button type="button" className="boton boton-texto mapa-volver" aria-label="Volver a la lista de calles"
          onClick={alCerrar}><IconoVolver tamano={20} />Calles</button>}
        <button ref={asaRef} type="button" className="hoja-mapa-asa" aria-controls={id}
          aria-expanded={ficha && unica ? undefined : actual !== base && actual !== 'recogida'}
          aria-label={ficha && unica ? 'Cerrar la ficha'
            : `Cambiar tamaño de la ${ficha ? 'ficha' : 'lista'} (ahora ${NOMBRES[actual]})`}
          onPointerDown={alTocar} onPointerMove={alMover} onPointerUp={() => terminar(false)}
          onPointerCancel={() => terminar(true)} onClick={alPulsar} onKeyDown={alTeclear}>
          <span aria-hidden="true" />
        </button>
        {recogida && <button type="button" className="hoja-mapa-franja" onClick={() => {
          alCambiar('minima')
          // Esta franja desaparece: el foco pasa al asa, que se queda.
          asaRef.current.focus({ preventScroll: true })
        }}>{franja}</button>}
      </div>
      <div id={id} className={fija ? 'hoja-mapa-cuerpo hoja-mapa-fija' : 'hoja-mapa-cuerpo'}>
        {/* Oculto y no quitado: se sigue midiendo para saber cuánto ocupa la hoja al subirla. */}
        <div ref={contenido} className="hoja-mapa-contenido" style={recogida ? { visibility: 'hidden' } : undefined}>{children}</div>
      </div>
    </div>
  )
}
