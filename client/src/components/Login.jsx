import { useContext, useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginService } from "../services/auth.service";
import { AuthContext } from "../context/auth.context";
import { destinoTrasEntrar } from "../utils/volverA";
import { IconoAlerta } from "./iconos";

import "../styles/formulario.css";

// Entrar (/login). Tras entrar vuelve a `location.state.volverA` (S2), o al mapa.
function Login() {
  const { authenticaUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const id = useId();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [enviando, setEnviando] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setEnviando(true);

    try {
      const response = await loginService({ username, password });
      localStorage.setItem("authToken", response.data.authToken);
      authenticaUser(); // valida el token y actualiza el contexto

      const { to, state } = destinoTrasEntrar(location.state);
      navigate(to, { replace: true, state });
    } catch (error) {
      setEnviando(false);
      if (error.response && (error.response.status === 400 || error.response.status === 401)) {
        setErrorMessage(error.response.data?.errorMessage || "No hemos podido entrar. Revisa el usuario y la contraseña.");
      } else {
        navigate("/error");
      }
    }
  };

  return (
    <div className="pagina-sesion">
      <form className="formulario" onSubmit={handleLogin}>
        <h1 className="formulario-titulo">Entrar</h1>
        <p className="formulario-intro">Con tu cuenta puedes avisar de que aparcas y guardar tus coches.</p>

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
          <label className="campo-etiqueta" htmlFor={`${id}-contrasena`}>Contraseña</label>
          <input
            id={`${id}-contrasena`}
            className="campo-entrada"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {errorMessage !== "" ? (
          <p className="formulario-error" role="alert">
            <IconoAlerta tamano={20} />
            <span>{errorMessage}</span>
          </p>
        ) : null}

        <button className="boton boton-primario boton-ancho" type="submit" disabled={enviando}>
          Entrar
        </button>

        <p className="formulario-pie">
          ¿No tienes cuenta?{" "}
          <Link to="/signup" state={location.state}>Crear cuenta</Link>
        </p>
      </form>
    </div>
  );
}

export default Login;
