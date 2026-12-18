import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { getCallesDetailsService, updateCallesService } from '../../services/calles.service'
import MapWithDrag from '../../components/maps/MapWithDrag'


import { ClimbingBoxLoader } from "react-spinners"

import '../../styles/formulario.css'


function CallesEdit() {
 

  const { calleId } = useParams()
  const navigate = useNavigate()

  const [ nameInput, setNameInput] = useState("")
  const [ numAparcamientosInput, setNumAparcamientosInput] = useState(0)
  const [ ocupadosExternosInput, setOcupadosExternosInput] = useState(0)
  const [isFetching, setIsFetching] = useState(true) 
  const [ coordinates, setCoordinates ] = useState([0, 0])

  console.log(coordinates)
  
  //const [ positionMarkerInput, setPositionMarkerInput] = useState(0) //! Preguntar

  useEffect(() => {
    getData()     
  }, [])

  const getData = async () => {
    try {
      const response = await getCallesDetailsService(calleId)
      console.log(response.data)
      setNameInput(response.data.name)
      setNumAparcamientosInput(response.data.numAparcamientos)
      setOcupadosExternosInput(response.data.ocupadosExternos ?? 0)
      setCoordinates(response.data.positionMarker)
      setIsFetching(false)

    } catch (error) {
      console.log(error) 
      navigate("/error")
    }
  }

  const nameChange = (e) => setNameInput(e.target.value)
  const numAparcamientosChange = (e) => setNumAparcamientosInput(e.target.value)
  const ocupadosExternosChange = (e) => setOcupadosExternosInput(e.target.value)
  

  const handleUpdate = async (event)=>{
    event.preventDefault()
    try {
      const updateCalle = {
        name: nameInput,
        numAparcamientos: numAparcamientosInput,
        // ocupados y libres los calcula el servidor; solo se envía el ajuste
        ocupadosExternos: ocupadosExternosInput,
        positionMarker: coordinates
      }

      await updateCallesService(calleId, updateCalle)
      navigate(`/calles/${calleId}/details`)
      
    } catch (error) {
      navigate("/error")
    }

  }

  if (isFetching === true){ 
    return(
       <div className="App">  
        <div className="spinner">
          <ClimbingBoxLoader size={25} color={"#36d7b7"} />
        </div>
      </div>
    )
  }


  return (
    <div className='calles-container-body'>

      <form className="formulario">
        <h3 className="formulario-titulo">Edita la calle</h3>
        <div className="campo">
          <label className="campo-etiqueta" htmlFor="calle-nombre">Nombre:</label>
          <input id="calle-nombre" className="campo-entrada" value={nameInput} type="text" name='name' onChange={nameChange} />
        </div>

        <div className="campo">
          <label className="campo-etiqueta" htmlFor="calle-num-aparcamientos">Nº Aparcamientos:</label>
          <input id="calle-num-aparcamientos" className="campo-entrada" value={numAparcamientosInput} type="number" name='numAparcamientos' onChange={numAparcamientosChange} />
        </div>

        <div className="campo">
          <label className="campo-etiqueta" htmlFor="calle-ocupados-externos">Ocupados por coches fuera de la app:</label>
          <input id="calle-ocupados-externos" className="campo-entrada" value={ocupadosExternosInput} type="number" min="0" step="1" name='ocupadosExternos' onChange={ocupadosExternosChange} />
        </div>

        <button type="button" className="boton boton-primario" onClick={handleUpdate}>Editar Calle</button>

      </form>
      <div>        
        <MapWithDrag coordinates={coordinates} setCoordinates={setCoordinates} />  
      </div>
    </div>
  )
}

export default CallesEdit