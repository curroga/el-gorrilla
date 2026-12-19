import React, { useEffect, useState, useContext } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import {
  getCallesDetailsService,
  deleteCallesService,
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
      setFavoriteError(
        error.response?.data?.errorMessage ||
          "No se pudo actualizar favoritos. Inténtalo de nuevo."
      );
    } finally {
      setIsFavoriteUpdating(false);
    }
  };

  const getData = async () => {
    try {
      const response = await getCallesDetailsService(calleId);
      setDetails(response.data);
      setIsFetching(false);
    } catch (error) {
      console.log(error);
      navigate("/error");
    }
  };

  if (isFetching) {
    return <div className="calles-pagina"><p role="status">Cargando calle…</p></div>;
  }

  const handleDelete = async () => {
    try {
      await deleteCallesService(calleId);
      navigate("/calles");
    } catch (error) {
      console.log(error);
      navigate("/error");
    }
  };

  const cerrarBorrado = () => setShowDeleteConfirm(false);

  return (
    <div className="calles-pagina">
      <header className="calles-cabecera">
        <h1><IconoCalles tamano={24} /> {details.name}</h1>
        <p>Detalles y gestión de aparcamiento</p>
        <div className="calles-acciones">
          <Link to="/calles" className="calles-boton">Volver a Calles</Link>
          {isLoggedIn && isFavorite !== null && (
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
          {isAdminIn && (
            <>
              <Link to={`/calles/${details._id}/edit`} className="calles-boton principal">Editar</Link>
              <button type="button" className="calles-boton peligro" onClick={() => setShowDeleteConfirm(true)}>
                Eliminar
              </button>
            </>
          )}
        </div>
      </header>

      {favoriteError && <p className="calles-aviso" role="alert">{favoriteError}</p>}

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

      <div className="calles-columnas">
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
            {details.coches?.length > 0 && (
              <>
                <h3>Coches aparcados</h3>
                <ul className="calles-lista">
                  {details.coches.map((car) => (
                    <li key={car._id} className="calles-coche">
                      {car.modelo}
                      {car.owner === user?._id && <span className="count-badge">Tu coche</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <CarListNombre calleId={calleId} actualizar={getData} cochesAparcados={details.coches} />
        </div>

        <section className="calles-tarjeta">
          <h2>Ubicación</h2>
          <MapViewDetails detalles={details} />
        </section>
      </div>
    </div>
  );
}

export default CallesDetails;
