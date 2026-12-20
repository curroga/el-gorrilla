import React, { useEffect, useState, useContext } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import {
  getCallesDetailsService,
  deleteCallesService,
  deleteCochesEnCallesService,
  getCallesFavoritas,
  updateCallesFavoritasService,
  deleteCallesFavoritasService,
} from "../../services/calles.service";

import { IconoAlerta, IconoCalles } from "../../components/iconos";
import DialogoCalle from "../../components/calles/DialogoCalle";

import { AuthContext } from "../../context/auth.context";

import MapViewDetails from "../../components/maps/MapViewDetails";
import CarListNombre from "../../components/cars/CarListNombre";

import "../../styles/calles.css";

function CallesDetails() {
  const { isAdminIn, isLoggedIn, user } = useContext(AuthContext);

  const { calleId } = useParams();
  const navigate = useNavigate();

  const [details, setDetails] = useState(null);
  const [isFetching, setIsFetching] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [cocheParaRetirar, setCocheParaRetirar] = useState(null);
  const [retirandoCoche, setRetirandoCoche] = useState(false);
  const [actualizacionRetirada, setActualizacionRetirada] = useState(null);
  const [errorAdmin, setErrorAdmin] = useState("");
  const [isFavorite, setIsFavorite] = useState(null);
  const [isFavoriteUpdating, setIsFavoriteUpdating] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");

  useEffect(() => {
    getData();
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      getFavoriteState();
    }
  }, [isLoggedIn]);

  const getFavoriteState = async () => {
    try {
      const response = await getCallesFavoritas();
      const favoritas = Array.isArray(response.data) ? response.data : [];
      setIsFavorite(favoritas.some((calle) => calle?._id === calleId));
    } catch (error) {
      setFavoriteError(
        error.response?.data?.errorMessage ||
          "No se pudo comprobar si la calle está en favoritos."
      );
    }
  };

  const handleToggleFavorite = async () => {
    setIsFavoriteUpdating(true);
    setFavoriteError("");
    try {
      if (isFavorite) {
        await deleteCallesFavoritasService(calleId);
        setIsFavorite(false);
      } else {
        await updateCallesFavoritasService(calleId);
        setIsFavorite(true);
      }
    } catch (error) {
      // un 404 (la calle ya no existe) mantiene el aviso genérico de siempre
      const { status, data } = error.response ?? {};
      setFavoriteError(
        (status !== 404 && data?.errorMessage) ||
          "No se pudo actualizar favoritos. Inténtalo de nuevo."
      );
    } finally {
      setIsFavoriteUpdating(false);
    }
  };

  const cargarDetalles = async () => {
    const response = await getCallesDetailsService(calleId);
    setDetails(response.data);
  };

  const getData = async () => {
    try {
      await cargarDetalles();
      setIsFetching(false);
    } catch (error) {
      console.log(error);
      navigate("/error");
    }
  };

  const actualizarTrasRetirada = async () => {
    setActualizacionRetirada("cargando");
    try {
      await cargarDetalles();
      setActualizacionRetirada(null);
    } catch {
      setActualizacionRetirada("error");
    }
  };

  if (isFetching) {
    return <div className="calles-pagina"><p role="status">Cargando calle…</p></div>;
  }

  const cerrarBorrado = () => setShowDeleteConfirm(false);

  const handleDelete = async () => {
    setErrorAdmin("");
    try {
      await deleteCallesService(calleId);
      navigate("/calles");
    } catch (error) {
      if (error.response?.status === 409) {
        cerrarBorrado();
        setErrorAdmin(
          error.response.data?.errorMessage || "Retira los coches aparcados antes de borrar la calle."
        );
        return;
      }
      console.log(error);
      navigate("/error");
    }
  };

  const cerrarRetirada = () => {
    if (!retirandoCoche) setCocheParaRetirar(null);
  };

  const retirarCoche = async () => {
    setRetirandoCoche(true);
    setErrorAdmin("");
    try {
      await deleteCochesEnCallesService(calleId, cocheParaRetirar.id);
    } catch {
      setErrorAdmin("No se pudo retirar el coche. Inténtalo de nuevo.");
      return;
    } finally {
      setRetirandoCoche(false);
      setCocheParaRetirar(null);
    }
    await actualizarTrasRetirada();
  };

  const esPropio = (car) => Boolean(user?._id && car.owner === user._id);
  const coches = details.coches ?? [];
  const cochesPropios = coches.filter(esPropio);
  const cochesVisibles = isAdminIn
    ? coches.filter((car) => esPropio(car) || typeof car.matriculaParcial === "string")
    : cochesPropios;

  return (
    <div className="calles-pagina">
      <header className="calles-cabecera">
        <h1><IconoCalles tamano={24} /> {details.name}</h1>
        <p>Detalles y gestión de aparcamiento</p>
        <div className="calles-acciones">
          <Link to="/calles" className="calles-boton">Volver a Calles</Link>
          {!actualizacionRetirada && isLoggedIn && isFavorite !== null && (
            <button
              type="button"
              className="calles-boton"
              onClick={handleToggleFavorite}
              disabled={isFavoriteUpdating}
              aria-pressed={isFavorite}
            >
              {isFavorite ? "Quitar de favoritos" : "Añadir a favoritos"}
            </button>
          )}
          {!actualizacionRetirada && isAdminIn && (
            <>
              <Link to={`/calles/${details._id}/edit`} className="calles-boton principal">Editar</Link>
              <button type="button" className="calles-boton peligro" onClick={() => setShowDeleteConfirm(true)}>
                Eliminar
              </button>
            </>
          )}
        </div>
      </header>

      {actualizacionRetirada ? (
        <section className="calles-tarjeta">
          <p role="status">
            Coche retirado correctamente.
            {actualizacionRetirada === "cargando" && " Actualizando la calle…"}
          </p>
          {actualizacionRetirada === "error" && (
            <>
              <p className="calles-aviso" role="alert">No se pudo actualizar la calle.</p>
              <div className="calles-acciones">
                <button type="button" className="calles-boton" onClick={actualizarTrasRetirada}>
                  Reintentar actualización
                </button>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          {favoriteError && <p className="calles-aviso" role="alert">{favoriteError}</p>}
          {isAdminIn && errorAdmin && <p className="calles-aviso" role="alert">{errorAdmin}</p>}
        </>
      )}

      {isAdminIn && showDeleteConfirm && (
        <DialogoCalle tituloId="calles-titulo-borrado" onClose={cerrarBorrado}>
          <div className="calles-formulario">
            <h2 id="calles-titulo-borrado"><IconoAlerta tamano={22} /> ¿Eliminar esta calle?</h2>
            <p>Esta acción no se puede deshacer. Se eliminará "{details.name}" permanentemente.</p>
            <div className="calles-acciones">
              <button type="button" className="calles-boton" onClick={cerrarBorrado}>Cancelar</button>
              <button type="button" className="calles-boton peligro" onClick={handleDelete}>Sí, eliminar</button>
            </div>
          </div>
        </DialogoCalle>
      )}

      {isAdminIn && cocheParaRetirar && (
        <DialogoCalle tituloId="calles-titulo-retirada" onClose={cerrarRetirada}>
          <div className="calles-formulario">
            <h2 id="calles-titulo-retirada"><IconoAlerta tamano={22} /> ¿Retirar este coche?</h2>
            <p>Se retirará de la calle: {cocheParaRetirar.etiqueta}.</p>
            <div className="calles-acciones">
              <button type="button" className="calles-boton" onClick={cerrarRetirada} disabled={retirandoCoche}>Cancelar</button>
              <button type="button" className="calles-boton peligro" onClick={retirarCoche} disabled={retirandoCoche}>Sí, retirar</button>
            </div>
          </div>
        </DialogoCalle>
      )}

      <div className={actualizacionRetirada ? undefined : "calles-columnas"} hidden={Boolean(actualizacionRetirada)}>
        <div className="calles-detalle">
          <section className="calles-tarjeta">
            <h2>Datos de la calle</h2>
            <dl className="calles-datos">
              <div>
                <dt>Capacidad de la calle</dt>
                <dd>{details.numAparcamientos ?? 0} plazas</dd>
              </div>
              {isAdminIn && (
                <div>
                  <dt>Ajuste admin: coches fuera de la app</dt>
                  <dd>{details.ocupadosExternos ?? 0}</dd>
                </div>
              )}
            </dl>
            {cochesVisibles.length > 0 && (
              <>
                <h3>Coches aparcados</h3>
                <ul className="calles-lista">
                  {cochesVisibles.map((car) => {
                    const etiqueta = [car.modelo, car.color, car.matriculaParcial].filter(Boolean).join(" · ");
                    return (
                      <li key={car._id} className="calles-coche">
                        {esPropio(car) ? (
                          <>{car.modelo}<span className="count-badge">Tu coche</span></>
                        ) : (
                          <>
                            <span>{etiqueta}</span>
                            <button
                              type="button"
                              className="calles-boton peligro"
                              aria-label={`Retirar coche: ${etiqueta}`}
                              onClick={() => setCocheParaRetirar({ id: car._id, etiqueta })}
                            >
                              Retirar coche
                            </button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <CarListNombre
            calleId={calleId}
            actualizar={getData}
            actualizarTrasRetirada={actualizarTrasRetirada}
            cochesAparcados={cochesPropios}
          />
        </div>

        <section className="calles-tarjeta">
          <h2>Ubicación</h2>
          <MapViewDetails detalles={details} cochesPropios={cochesPropios} />
        </section>
      </div>
    </div>
  );
}

export default CallesDetails;
