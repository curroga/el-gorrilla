import { useContext, useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginService, signupService } from "../services/auth.service";
import { AuthContext } from "../context/auth.context";
import { destinoTrasEntrar } from "../utils/volverA";
import { IconoAlerta } from "../components/iconos";

import "../styles/formulario.css";

// Crear cuenta (/signup). Crea la cuenta, entra con ella y vuelve a `location.state.volverA` (S2).
function Signup() {
  const { authenticaUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const id = useId();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [enviando, setEnviando] = useState(false);

  const handleSignup = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setEnviando(true);

    try {
      await signupService({ username, email, password });
    } catch (error) {
      setEnviando(false);
      if (error.response && (error.response.status === 400 || error.response.status === 409)) {
        setErrorMessage(error.response.data?.errorMessage || "No hemos podido crear la cuenta.");
      } else {
        navigate("/error");
      }
      return;
    }

    // La cuenta ya existe: entrar con ella para terminar lo que estaba haciendo.
    try {
      const response = await loginService({ username, password });
      localStorage.setItem("authToken", response.data.authToken);
      authenticaUser();
      const { to, state } = destinoTrasEntrar(location.state);
      navigate(to, { replace: true, state });
    } catch {
      navigate("/login", { replace: true, state: location.state });
    }
  };

  return (
    <div className="pagina-sesion">
      <form className="formulario" onSubmit={handleSignup}>
        <h1 className="formulario-titulo">Crear cuenta</h1>
        <p className="formulario-intro">Avisa a tus vecinos cuando aparques o dejes un hueco libre.</p>

        <div className="campo">
          <label className="campo-etiqueta" htmlFor={`${id}-usuario`}>Usuario</label>
          <input
            id={`${id}-usuario`}
            className="campo-entrada"
            type="text"
            name="username"
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div className="campo">
          <label className="campo-etiqueta" htmlFor={`${id}-email`}>Correo electrónico</label>
          <input
            id={`${id}-email`}
            className="campo-entrada"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="campo">
          <label className="campo-etiqueta" htmlFor={`${id}-contrasena`}>Contraseña</label>
          <input
            id={`${id}-contrasena`}
            className="campo-entrada"
            type="password"
            name="password"
            autoComplete="new-password"
            aria-describedby={`${id}-ayuda`}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id={`${id}-ayuda`} className="campo-ayuda">Mínimo 8 caracteres, con una mayúscula y un número.</p>
        </div>

        {errorMessage !== "" ? (
          <p className="formulario-error" role="alert">
            <IconoAlerta tamano={20} />
            <span>{errorMessage}</span>
          </p>
        ) : null}

        <button className="boton boton-primario boton-ancho" type="submit" disabled={enviando}>
          Crear cuenta
        </button>

        <p className="formulario-pie">
          ¿Ya tienes cuenta?{" "}
          <Link to="/login" state={location.state}>Entrar</Link>
        </p>
      </form>
    </div>
  );
}

export default Signup;
