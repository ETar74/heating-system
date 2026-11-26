import { useState, useEffect } from 'react';
import { auth } from '../api';
import './Login.css';

function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Принудительно очищаем поля при монтировании компонента
  useEffect(() => {
    setUsername('');
    setPassword('');
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    console.log('Логин отправляется:', { username, password });

    try {
      console.log('Начинаем вызов auth.login...');
      const response = await auth.login(username, password);
      console.log('auth.login выполнен успешно:', response);
      onLogin(response.data.user, response.data.token);
    } catch (error) {
      console.error('Ошибка авторизации:', error);
      setError(error.response?.data?.error || 'Ошибка входа');
      // При ошибке очищаем пароль для безопасности
      setPassword('');
    } finally {
      console.log('Окончание обработки авторизации');
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h1>Система управления отоплением</h1>
        {/* autoComplete="off" для формы отключает автозаполнение браузера */}
        <form onSubmit={handleSubmit} autoComplete="off">
          <div className="form-group">
            <label>Логин</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              disabled={loading}
              autoComplete="username"
            />
          </div>
          <div className="form-group">
            <label>Пароль</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              /* new-password запрещает браузеру подставлять сохраненный старый пароль */
              autoComplete="new-password" 
            />
          </div>
          {error && <div className="error">{error}</div>}
          <button type="submit" disabled={loading}>
            {loading ? 'Вход...' : 'Войти'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default Login;