import { useId } from 'react'
import { useTheme } from '../../context/theme.context'
import { IconoCheck } from '../iconos'

const OPCIONES = [
  { valor: 'auto', texto: 'Auto' },
  { valor: 'light', texto: 'Claro' },
  { valor: 'dark', texto: 'Oscuro' }
]

// Control segmentado Auto · Claro · Oscuro (S10, design/movil-primero/03-apariencia.html, marco 3).
// La opción elegida se distingue también por el check, el borde y el peso del texto, no solo por color.
function ControlTema() {
  const { preferencia, setPreferencia } = useTheme()
  const nombre = useId()

  return (
    <fieldset className="tema-grupo">
      <legend className="tema-leyenda">Tema</legend>
      <div className="segmentado">
        {OPCIONES.map(({ valor, texto }) => {
          const elegido = preferencia === valor
          return (
            <label key={valor} className={elegido ? 'segmento segmento-elegido' : 'segmento'}>
              <input
                className="solo-lector"
                type="radio"
                name={nombre}
                value={valor}
                checked={elegido}
                onChange={() => setPreferencia(valor)}
              />
              {elegido ? <IconoCheck tamano={14} className="segmento-check" /> : null}
              {texto}
            </label>
          )
        })}
      </div>
      <p className="tema-nota">Se guarda en este dispositivo.</p>
    </fieldset>
  )
}

export default ControlTema
