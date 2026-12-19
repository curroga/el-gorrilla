import { Route, Routes } from 'react-router-dom';
import './App.css';
import IsPrivate from './components/IsPrivate';
import AppShell from './components/shell/AppShell';
import Login from './components/Login';
import Mapa from './pages/Mapa';
import Profile from './pages/Profile';
import ProfileApariencia from './pages/ProfileApariencia';
import Signup from './pages/Signup';
import Error from './pages/errores/Error';
import NotFound from './pages/errores/NotFound';
import CallesList from './pages/calles/CallesList';
import CallesDetails from './pages/calles/CallesDetails';
import CallesEdit from './pages/calles/CallesEdit';
import CarList from './components/cars/CarList';

function App() {
  return (
    <AppShell>
      <Routes>
        {/* públicas (S2): el mapa es la portada */}
        <Route path='/' element={ <Mapa /> } />
        <Route path='/login' element={ <Login /> } />
        <Route path='/signup' element={ <Signup /> } />

        {/* paginas privadas */}
        <Route path='/profile' element={<IsPrivate><Profile /></IsPrivate>} />
        <Route path='/profile/apariencia' element={<IsPrivate><ProfileApariencia /></IsPrivate>} />

        <Route path='/calles' element={<IsPrivate><CallesList /></IsPrivate>} />
        <Route path='/calles/:calleId/details' element={<IsPrivate><CallesDetails /></IsPrivate>} />
        <Route path='/calles/:calleId/edit' element={<IsPrivate><CallesEdit /></IsPrivate>} />

        <Route path='/cars' element={<IsPrivate><CarList /></IsPrivate>} />

        {/* potenciales errores */}
        <Route path='/error' element={<Error />} />
        <Route path='*' element={<NotFound />} />
      </Routes>
    </AppShell>
  );
}

export default App;
