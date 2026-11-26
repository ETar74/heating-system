import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import Events from './pages/Events';
import Users from './pages/Users';
import Layout from './components/Layout';
import { auth } from './api';
import ParameterDetail from './pages/ParameterDetail';
import CompareParameters from './pages/CompareParameters';
import { initWebSocket, disconnectWebSocket } from './websocket';

function App() {
  // Токен и пользователь хранятся только в памяти. При закрытии вкладки — сбрасываются.
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null); 
  const [loading, setLoading] = useState(false); // Загрузка больше не нужна при старте, так как мы не проверяем токен

  // Мягкий выход при 401 (истёк токен): без перезагрузки страницы
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setToken(null);
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, []);

  const handleLogin = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    
    // ВАЖНО: Если ваш api.js (интерцептор) берет токен из localStorage, 
    // нам придется его туда положить, иначе запросы не будут авторизованы.
    // Если вы можете переписать api.js, чтобы он брал токен из переменной, 
    // то эту строку можно удалить.
    localStorage.setItem('token', authToken); 
  };

  const handleLogout = async () => {
    try {
      await auth.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      setToken(null);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  };

  // Если хотите, чтобы при обновлении страницы (F5) вас выкидывало на логин — 
  // оставьте loading = false. 
  // Если хотите сохранять сессию при F5, нужно вернуть проверку токена из localStorage.

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={
          user ? <Navigate to="/" /> : <Login onLogin={handleLogin} />
        } />
        <Route path="/" element={
          user ? <Layout user={user} onLogout={handleLogout} /> : <Navigate to="/login" />
        }>
          <Route index element={<Dashboard />} />
          <Route path="settings" element={<Settings />} />
          <Route path="events" element={<Events />} />
          <Route path="parameter/:paramKey" element={<ParameterDetail />} />
          <Route path="compare" element={<CompareParameters />} />
          <Route path="users" element={
            user?.role === 'ADMIN' ? <Users /> : <Navigate to="/" />
          } />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;