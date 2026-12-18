import React, { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../../context/auth.context'
import { getCallesFavoritas } from '../../services/calles.service'

import { ClimbingBoxLoader } from "react-spinners"
import { Link } from 'react-router-dom'

import '../../styles/favoritos.css'

function ListaFavoritos() {

  const { user } = useContext(AuthContext)
  const [listaFavorita, setListaFavorita] = useState([])
  const [isFetching, setIsFetching] = useState(true)

  useEffect(() => {
    getData()
  }, [])

  const getData = async () => {

    try {
      const response = await getCallesFavoritas()
      console.log(response.data)
      setListaFavorita(response.data)
      setIsFetching(false)
      
    } catch (error) {
      console.log(error)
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
    <section className="favoritos" aria-labelledby="favoritos-titulo">
      <h3 id="favoritos-titulo" className="favoritos-titulo">Lista de Calles favoritas</h3>
      <ul className="favoritos-lista">
      {listaFavorita.map((eachCalle) => {
        return (
          <li key={eachCalle._id} className="favoritos-item">
          <Link className="favoritos-enlace" to={`/calles/${eachCalle._id}/details`} >
            {eachCalle.name}
          </Link>
          </li>
        )
      })}
      </ul>
    </section>
  )
}

export default ListaFavoritos