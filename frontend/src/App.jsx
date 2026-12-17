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
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null); 
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Восстанавливаем сессию и ПРОВЕРЯЕМ токен
    const checkAuth = async () => {
      const savedToken = localStorage.getItem('token');
      const savedUser = localStorage.getItem('user');

      if (!savedToken || !savedUser) {
        setLoading(false);
        return;
      }

      try {
        // Проверяем токен на сервере
        const response = await auth.me();
        setUser(response.data);
        setToken(savedToken);
        localStorage.setItem('user', JSON.stringify(response.data));
      } catch (error) {
        // Если токен протух, сервер вернет 401. Мягко чистим сессию.
        console.log('Сессия истекла, требуется повторный вход');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  // Мягкий выход при 401 (истёк токен)
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setToken(null);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, []);

  const handleLogin = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('token', authToken); 
    localStorage.setItem('user', JSON.stringify(userData)); 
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

  if (loading) {
    return <div className="loading">Загрузка...</div>;
  }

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