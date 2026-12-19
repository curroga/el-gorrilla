import axios from 'axios';
import service from './config.service';

// La capa pública usa la misma API, sin el interceptor que añade la sesión.
const getCallesPublicasService = (signal) => {
  return axios.get("/calle/publico", { baseURL: service.defaults.baseURL, signal })
}

const getAllCallesService = () => {
  return service.get("/calle")
}

// funciones del CRUD

const createCallesService = (newCalle)=>{
  return service.post("/calle", newCalle)
}

const getCallesDetailsService = (calleId) => {
  return service.get(`/calle/${calleId}`)
}

const deleteCallesService = (calleId) => {
  return service.delete(`/calle/${calleId}`)
}
const updateCallesService = (calleId, callesUpdate) => {
  return service.patch(`/calle/${calleId}`, callesUpdate)
}

const updateCochesEnCallesService = (calleId, cocheId) => {
  return service.post(`/calle/${calleId}/coches/${cocheId}`)
}
const deleteCochesEnCallesService = (calleId, cocheId, { soloPropietario = false } = {}) => {
  const query = soloPropietario ? '?soloPropietario=1' : ''
  return service.delete(`/calle/${calleId}/coches/${cocheId}${query}`)
}

const registrarEventoVecinalService = (calleId, evento) => {
  return service.post(`/calle/${calleId}/eventos`, evento)
}

const getCallesFavoritas = () => {
  return service.get("/calle/favoritos")
}

// POST "/api/calle/favoritos/:calleId" en el servidor
const updateCallesFavoritasService = (calleId) => {
  return service.post(`/calle/favoritos/${calleId}`)
}

// DELETE "/api/calle/favoritos/:calleId" en el servidor
const deleteCallesFavoritasService = (calleId) => {
  return service.delete(`/calle/favoritos/${calleId}`)
}

export {
  getCallesPublicasService,
  getAllCallesService,
  createCallesService,
  getCallesDetailsService,
  deleteCallesService,
  updateCallesService,
  updateCochesEnCallesService,
  deleteCochesEnCallesService,
  registrarEventoVecinalService,
  getCallesFavoritas,
  updateCallesFavoritasService,
  deleteCallesFavoritasService
}