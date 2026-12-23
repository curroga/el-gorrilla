import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ListaFavoritos from '../components/calles/ListaFavoritos'
import CarList from '../components/cars/CarList'
import { IconoApariencia, IconoCoche, IconoFavorito } from '../components/iconos'
import TuCuenta from '../components/profile/TuCuenta'
import { AuthContext } from '../context/auth.context'
import { getCallesFavoritas } from '../services/calles.service'
import { getAllCarsService } from '../services/cars.service'
import '../styles/profile.css'

function Profile() {
  const { user, isAdminIn } = useContext(AuthContext)
  const [stats, setStats] = useState({ favoritos: 0, coches: 0 })
  const [activeTab, setActiveTab] = useState('favoritos')

  useEffect(() => {
    Promise.all([getCallesFavoritas(), getAllCarsService()])
      .then(([favoritos, coches]) => setStats({
        favoritos: favoritos.data?.length || 0,
        coches: coches.data?.length || 0
      }))
      .catch(console.error)
  }, [])

  return (
    <div className="perfil-pagina">
      <header className="perfil-cuenta">
        <span className="perfil-avatar" aria-hidden="true">
          {user?.username?.charAt(0).toUpperCase()}
        </span>
        <div>
          <h1>Perfil</h1>
          <p>{user?.username} · {isAdminIn ? 'Administrador' : 'Usuario'}</p>
        </div>
      </header>

      <Link to="/profile/apariencia" className="perfil-apariencia-enlace">
        <IconoApariencia /> Apariencia
      </Link>

      <div className="perfil-secciones" role="group" aria-label="Contenido del perfil">
        <button type="button" className="boton boton-secundario" aria-pressed={activeTab === 'favoritos'}
          onClick={() => setActiveTab('favoritos')}>
          <IconoFavorito tamano={20} /> Calles favoritas ({stats.favoritos})
        </button>
        <button type="button" className="boton boton-secundario" aria-pressed={activeTab === 'vehiculos'}
          onClick={() => setActiveTab('vehiculos')}>
          <IconoCoche tamano={20} /> Mis Vehículos ({stats.coches})
        </button>
      </div>

      <section hidden={activeTab !== 'favoritos'}>
        <h2>Calles favoritas</h2>
        <p>Tus zonas de aparcamiento guardadas en Sevilla</p>
        <ListaFavoritos />
      </section>

      <div hidden={activeTab !== 'vehiculos'}>
        <CarList enPerfil />
      </div>

      <TuCuenta />
    </div>
  )
}

export default Profile
