import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { IconoCheck, IconoDispositivo, IconoVolver } from '../components/iconos'
import VistaTema from '../components/profile/VistaTema'
import { useTheme } from '../context/theme.context'
import '../styles/profile.css'

const OPCIONES = [
  ['auto', 'Automático', 'Sigue el modo de tu móvil: claro de día, oscuro de noche si lo tienes así configurado.'],
  ['light', 'Claro', 'Tonos cálidos. Se lee mejor a pleno sol.'],
  ['dark', 'Oscuro', 'Cansa menos la vista de noche.']
]

function ProfileApariencia() {
  const { preferencia, setPreferencia } = useTheme()
  const grupo = useId()
  const titulo = useRef(null)

  useEffect(() => {
    titulo.current.focus()
  }, [])

  return (
    <div className="apariencia-pagina">
      <header className="apariencia-cabecera">
        <Link to="/profile" className="apariencia-volver"><IconoVolver /> Perfil</Link>
        <h1 ref={titulo} tabIndex={-1}>Apariencia</h1>
      </header>

      <div className="apariencia-contenido">
        <fieldset className="apariencia-tema">
          <legend>Tema</legend>
          <div className="apariencia-opciones">
            {OPCIONES.map(([valor, nombre, descripcion]) => {
              const id = `${grupo}-${valor}`
              return (
                <label key={valor} className="apariencia-opcion">
                  <input type="radio" name={grupo} value={valor}
                    aria-labelledby={id} aria-describedby={`${id}-descripcion`}
                    checked={preferencia === valor} onChange={() => setPreferencia(valor)} />
                  <span className="apariencia-texto">
                    <span className="apariencia-nombre">
                      <span id={id}>{nombre}</span>
                      {preferencia === valor && (
                        <span className="apariencia-check" aria-hidden="true"><IconoCheck tamano={14} /></span>
                      )}
                    </span>
                    <span className="apariencia-descripcion" id={`${id}-descripcion`}>{descripcion}</span>
                  </span>
                  <VistaTema valor={valor} />
                </label>
              )
            })}
          </div>
        </fieldset>
        <p className="apariencia-nota"><IconoDispositivo tamano={18} /> Se guarda en este dispositivo.</p>
      </div>
    </div>
  )
}

export default ProfileApariencia
