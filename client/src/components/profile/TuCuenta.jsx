import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthContext, cerrarSesion } from '../../context/auth.context'
import { borrarCuentaService, cambiarContrasenaService } from '../../services/auth.service'
import { olvidarPreguntaHuecos } from '../../utils/avisosMapa'
import { IconoAlerta } from '../iconos'
import '../../styles/formulario.css'

const ESTADOS_CON_MENSAJE = [400, 403, 409, 429]

const tokenVigente = () => localStorage.getItem('authToken')

function mensajeDelServidor(error, porDefecto) {
  const { status, data } = error.response ?? {}
  return (ESTADOS_CON_MENSAJE.includes(status) && data?.errorMessage) || porDefecto
}

// Envío común de los dos formularios. `enviar` recibe el token con el que sale la petición:
// si al llegar la respuesta la sesión ya es otra, no hay que tocarla.
// Los errores no se escriben en la consola porque llevan dentro las contraseñas.
function useEnvio(formRef) {
  const { authenticaUser } = useContext(AuthContext)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)

  // El botón pulsado se desactiva al enviar y pierde el foco: llevarlo al campo que hay que revisar.
  useEffect(() => {
    if (error) formRef.current?.elements[error.campo]?.focus()
  }, [error, formRef])

  const ejecutar = async (enviar, alFallar) => {
    const token = tokenVigente()
    setError(null)
    setEnviando(true)
    try {
      await enviar(token)
    } catch (fallo) {
      if (fallo.response?.status === 401 && token === tokenVigente()) {
        // IsPrivate lleva a Entrar conservando la ruta.
        cerrarSesion(authenticaUser)
        return
      }
      setEnviando(false)
      setError(alFallar(fallo))
    }
  }

  return { enviando, error, setError, ejecutar }
}

// Oculto: dice al gestor de contraseñas de qué cuenta se trata.
function UsuarioParaGestor({ user }) {
  return <input type="text" name="username" autoComplete="username" value={user?.username ?? ''} readOnly hidden />
}

function CampoContrasena({ etiqueta, ayuda, name, error, idError, ...props }) {
  const id = useId()
  const conError = error?.campo === name
  const descripcion = [ayuda && `${id}-ayuda`, conError && idError].filter(Boolean).join(' ')
  return (
    <div className="campo">
      <label className="campo-etiqueta" htmlFor={id}>{etiqueta}</label>
      <input id={id} className="campo-entrada" type="password" name={name} required
        aria-invalid={conError || undefined} aria-describedby={descripcion || undefined} {...props} />
      {ayuda && <p id={`${id}-ayuda`} className="campo-ayuda">{ayuda}</p>}
    </div>
  )
}

function MensajeError({ id, error }) {
  return error && (
    <p id={id} className="formulario-error" role="alert">
      <IconoAlerta tamano={20} />
      <span>{error.mensaje}</span>
    </p>
  )
}

function CambiarContrasena({ onClose, alCambiar }) {
  const { user } = useContext(AuthContext)
  const formRef = useRef(null)
  const id = useId()
  const [passwordActual, setPasswordActual] = useState('')
  const [passwordNueva, setPasswordNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const { enviando, error, setError, ejecutar } = useEnvio(formRef)

  useEffect(() => {
    formRef.current.elements.passwordActual.focus()
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (passwordNueva !== repetida) {
      setError({ mensaje: 'Las contraseñas nuevas no coinciden.', campo: 'passwordRepetida' })
      return
    }
    ejecutar(async (token) => {
      const { data } = await cambiarContrasenaService({ passwordActual, passwordNueva })
      // El token anterior ya no vale. No se vuelve a validar la sesión: es la misma cuenta.
      if (token === tokenVigente()) localStorage.setItem('authToken', data.authToken)
      alCambiar()
    }, (fallo) => ({
      mensaje: mensajeDelServidor(fallo, 'No hemos podido confirmar el cambio. Inténtalo de nuevo.'),
      campo: fallo.response?.status === 400 ? 'passwordNueva' : 'passwordActual'
    }))
  }

  const comun = { error, idError: `${id}-error` }
  return (
    <form ref={formRef} className="formulario" aria-labelledby={`${id}-titulo`} onSubmit={handleSubmit}
      onKeyDown={(e) => { if (e.key === 'Escape' && !enviando) onClose() }}>
      <h3 id={`${id}-titulo`} className="formulario-titulo">Cambiar contraseña</h3>
      <p>Al cambiarla se cerrará tu sesión en los demás dispositivos.</p>
      <UsuarioParaGestor user={user} />
      <CampoContrasena etiqueta="Contraseña actual" name="passwordActual" autoComplete="current-password"
        value={passwordActual} onChange={(e) => setPasswordActual(e.target.value)} {...comun} />
      <CampoContrasena etiqueta="Contraseña nueva" name="passwordNueva" autoComplete="new-password"
        ayuda="Mínimo 8 caracteres, con una mayúscula, una minúscula y un número."
        value={passwordNueva} onChange={(e) => setPasswordNueva(e.target.value)} {...comun} />
      <CampoContrasena etiqueta="Repite la contraseña nueva" name="passwordRepetida" autoComplete="new-password"
        value={repetida} onChange={(e) => setRepetida(e.target.value)} {...comun} />
      <MensajeError id={`${id}-error`} error={error} />
      <button className="boton boton-primario boton-ancho" type="submit" disabled={enviando}>Guardar contraseña</button>
      <button className="boton boton-secundario boton-ancho" type="button" onClick={onClose} disabled={enviando}>Cancelar</button>
    </form>
  )
}

function BorrarCuenta({ onClose }) {
  const { user, authenticaUser } = useContext(AuthContext)
  const navigate = useNavigate()
  const formRef = useRef(null)
  const tituloRef = useRef(null)
  const id = useId()
  const [password, setPassword] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const { enviando, error, ejecutar } = useEnvio(formRef)

  // Al título, no al campo: primero hay que leer qué se borra.
  useEffect(() => {
    tituloRef.current.focus()
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    ejecutar(async (token) => {
      await borrarCuentaService(password)
      olvidarPreguntaHuecos(user?._id)
      if (token !== tokenVigente()) {
        // Otra pestaña ya cambió la sesión: mostrar la que haya ahora, sin cerrarla.
        authenticaUser()
        return
      }
      cerrarSesion(authenticaUser)
      navigate('/', { replace: true })
    }, (fallo) => ({
      mensaje: mensajeDelServidor(fallo, 'No hemos podido confirmar el borrado. Inténtalo de nuevo.'),
      campo: 'password'
    }))
  }

  return (
    <form ref={formRef} className="formulario perfil-borrado" aria-labelledby={`${id}-titulo`} onSubmit={handleSubmit}
      onKeyDown={(e) => { if (e.key === 'Escape' && !enviando) onClose() }}>
      <h3 id={`${id}-titulo`} ref={tituloRef} tabIndex={-1} className="formulario-titulo">Borrar cuenta</h3>
      <p>Se borrarán tu usuario, tu correo, tus calles favoritas, tus coches y todos tus avisos. Si tienes
        algún coche aparcado, su plaza quedará libre.</p>
      <p><strong>No se puede deshacer.</strong></p>
      <UsuarioParaGestor user={user} />
      <CampoContrasena etiqueta="Contraseña" name="password" autoComplete="current-password"
        value={password} onChange={(e) => setPassword(e.target.value)} error={error} idError={`${id}-error`} />
      <label className="perfil-confirmacion">
        <input type="checkbox" name="confirmado" required checked={confirmado}
          onChange={(e) => setConfirmado(e.target.checked)} />
        <span>Entiendo que mi cuenta se borrará para siempre</span>
      </label>
      <MensajeError id={`${id}-error`} error={error} />
      <button className="boton boton-peligro boton-ancho" type="submit" disabled={enviando}>Borrar mi cuenta para siempre</button>
      <button className="boton boton-secundario boton-ancho" type="button" onClick={onClose} disabled={enviando}>Cancelar</button>
    </form>
  )
}

// «Tu cuenta» del perfil. Cada formulario se desmonta al cerrarse, así que no conserva contraseñas.
export default function TuCuenta() {
  const [abierto, setAbierto] = useState(null)
  const [aviso, setAviso] = useState('')
  const botones = useRef({})
  const devolverFoco = useRef(null)

  useEffect(() => {
    if (abierto || !devolverFoco.current) return
    botones.current[devolverFoco.current]?.focus()
    devolverFoco.current = null
  }, [abierto])

  const abrir = (cual) => {
    setAviso('')
    devolverFoco.current = cual
    setAbierto(cual)
  }
  const cerrar = () => setAbierto(null)

  return (
    <section className="perfil-tu-cuenta" aria-labelledby="perfil-tu-cuenta">
      <h2 id="perfil-tu-cuenta">Tu cuenta</h2>
      <p className="perfil-aviso" role="status">{aviso}</p>
      {abierto === 'contrasena' && <CambiarContrasena onClose={cerrar} alCambiar={() => {
        setAviso('Contraseña cambiada. Hemos cerrado tus demás sesiones.')
        cerrar()
      }} />}
      {abierto === 'borrado' && <BorrarCuenta onClose={cerrar} />}
      {!abierto && (
        <div className="perfil-secciones">
          <button type="button" className="boton boton-secundario" ref={(el) => { botones.current.contrasena = el }}
            onClick={() => abrir('contrasena')}>Cambiar contraseña</button>
          <button type="button" className="boton boton-secundario perfil-borrar" ref={(el) => { botones.current.borrado = el }}
            onClick={() => abrir('borrado')}>Borrar cuenta</button>
        </div>
      )}
    </section>
  )
}
