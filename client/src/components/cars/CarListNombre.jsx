import React, { useEffect, useState } from 'react'

import { getAllCarsService } from '../../services/cars.service'

import { IconoCoche, IconoSalir } from '../iconos'
import { updateCochesEnCallesService, deleteCochesEnCallesService } from '../../services/calles.service'

import { useNavigate } from 'react-router-dom'

import '../../styles/calles.css'
import '../../styles/cars.css'

function CarListNombre({ calleId, actualizar, actualizarTrasRetirada = actualizar, cochesAparcados = [] }) {

  const navigate = useNavigate()

  const [list, setList] = useState([])
  const [isFetching, setIsFetching] = useState(true)
  const [loadingCarId, setLoadingCarId] = useState(null)
  const [limite, setLimite] = useState('')

  useEffect(() => {
    getData()
  }, [])

  const getData = async () => {
    try {
      const response = await getAllCarsService()
      setList(response.data)
      setIsFetching(false)
    } catch (error) {
      console.log(error)
      navigate("/error")
    }
  }

  // Check if a car is parked in this street
  const isCarParked = (carId) => {
    return cochesAparcados.some(coche => coche._id === carId)
  }

  // demasiados movimientos seguidos: se explica aquí; cualquier otro error lleva a /error
  const mostrarError = (error) => {
    if (error.response?.status === 429 && error.response.data?.errorMessage) {
      setLimite(error.response.data.errorMessage)
      return
    }
    console.log(error)
    navigate("/error")
  }

  const handleAparcar = async (cocheId) => {
    setLoadingCarId(cocheId)
    setLimite('')
    try {
      await updateCochesEnCallesService(calleId, cocheId)
      actualizar()
    } catch (error) {
      mostrarError(error)
    } finally {
      setLoadingCarId(null)
    }
  }

  const handleQuitar = async (cocheId) => {
    setLoadingCarId(cocheId)
    setLimite('')
    try {
      await deleteCochesEnCallesService(calleId, cocheId)
      actualizarTrasRetirada()
    } catch (error) {
      mostrarError(error)
    } finally {
      setLoadingCarId(null)
    }
  }

  if (isFetching === true) {
    return (
      <div className="details-card">
        <div className="details-card-header">
          <h3 className="coches-con-icono"><IconoCoche tamano={20} /> Mis coches</h3>
        </div>
        <div className="loading-container">
          <p role="status">Cargando tus coches…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="details-card my-cars-card">
      <div className="details-card-header">
        <h3 className="coches-con-icono"><IconoCoche tamano={20} /> Mis coches</h3>
        <span className="count-badge">{list.length}</span>
      </div>

      {limite && <p className="calles-aviso" role="alert">{limite}</p>}

      {list.length === 0 ? (
        <div className="empty-cars-message">
          <p>No tienes coches registrados</p>
        </div>
      ) : (
        <div className="my-cars-list">
          {list.map((eachCar) => {
            const parked = isCarParked(eachCar._id)
            const isLoading = loadingCarId === eachCar._id

            return (
              <div key={eachCar._id} className={`my-car-card ${parked ? 'parked' : ''}`}>
                <div className="my-car-info">
                  <IconoCoche />
                  <div className="my-car-details">
                    <span className="my-car-name">{eachCar.modelo}</span>
                    <span className="my-car-plate">{eachCar.matricula}</span>
                  </div>
                  {parked && <span className="parked-here-badge">Aquí</span>}
                </div>

                <div className="my-car-actions">
                  {parked ? (
                    <button
                      className="action-btn leave-btn"
                      onClick={() => handleQuitar(eachCar._id)}
                      disabled={isLoading}
                    >
                      {isLoading ? '...' : <><IconoSalir tamano={20} /> Retirar</>}
                    </button>
                  ) : (
                    <button
                      className="action-btn park-btn"
                      onClick={() => handleAparcar(eachCar._id)}
                      disabled={isLoading}
                    >
                      {isLoading ? '...' : <><IconoCoche tamano={20} /> Aparcar</>}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default CarListNombre