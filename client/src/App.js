import { Route, Routes } from 'react-router-dom';
import './App.css';
import IsPrivate from './components/IsPrivate';
import AppShell from './components/shell/AppShell';
import PantallaAntigua from './components/PantallaAntigua';
import Login from './components/Login';
import Mapa from './pages/Mapa';
import Profile from './pages/Profile';
import Signup from './pages/Signup';
import Error from './pages/errores/Error';
import NotFound from './pages/errores/NotFound';
import CallesList from './pages/calles/CallesList';
import CallesDetails from './pages/calles/CallesDetails';
import CallesEdit from './pages/calles/CallesEdit';
import CarList from './components/cars/CarList';

// Página privada aún sin rediseñar: pide sesión y se queda en tema claro (transición, T8–T10).
const privadaAntigua = (pagina) => (
  <IsPrivate>
    <PantallaAntigua>{pagina}</PantallaAntigua>
  </IsPrivate>
);

function App() {
  return (
    <AppShell>
      <Routes>
        {/* públicas (S2): el mapa es la portada */}
        <Route path='/' element={ <Mapa /> } />
        <Route path='/login' element={ <Login /> } />
        <Route path='/signup' element={ <Signup /> } />

        {/* paginas privadas */}
        <Route path='/profile' element={ privadaAntigua(<Profile />) } />

        <Route path='/calles' element={ privadaAntigua(<CallesList />) } />
        <Route path='/calles/:calleId/details' element={ privadaAntigua(<CallesDetails />) } />
        <Route path='/calles/:calleId/edit' element={ privadaAntigua(<CallesEdit />) } />

        <Route path='/cars' element={ privadaAntigua(<CarList />) } />

        {/* potenciales errores */}
        <Route path='/error' element={ <PantallaAntigua><Error /></PantallaAntigua> } />
        <Route path='*' element={ <PantallaAntigua><NotFound /></PantallaAntigua> } />
      </Routes>
    </AppShell>
  );
}

export default App;
