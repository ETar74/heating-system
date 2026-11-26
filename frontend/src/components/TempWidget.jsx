import { useState, useEffect } from 'react';
import api from '../api';
import './TempWidget.css';

function TempWidget({ paramKey, title, subtitle, icon, unit = '°C', min = 15, max = 30, accentColor = '#3498db', online = true }) {  // FIX-2026-12-06: online-status
  const [currentValue, setCurrentValue] = useState(null);
  const [targetValue, setTargetValue] = useState(null);
  const [thresholdOn, setThresholdOn] = useState(null);
  const [thresholdOff, setThresholdOff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadSettings();
    loadCurrentValue();
    
    const interval = setInterval(loadCurrentValue, 30000); // каждые 30 секунд
    return () => clearInterval(interval);
  }, [paramKey]);

  const loadSettings = async () => {
    try {
      const response = await api.get('/settings');
      const params = response.data;

      if (!Array.isArray(params)) {
        setError('Неверный формат настроек');
        return;
      }

      const target = params.find(p => p.key === `${paramKey}_target`);
      const on = params.find(p => p.key === `${paramKey}_threshold_on`);
      const off = params.find(p => p.key === `${paramKey}_threshold_off`);

      if (target) setTargetValue(parseFloat(target.value));
      if (on) setThresholdOn(parseFloat(on.value));
      if (off) setThresholdOff(parseFloat(off.value));
    } catch (error) {
      setError(`Ошибка: ${error.response?.status || error.message}`);
    }
  };

  const loadCurrentValue = async () => {
    try {
      const response = await api.get('/telemetry/latest');
      const data = response.data;

      if (!data || typeof data !== 'object') {
        return;
      }

      if (data[paramKey]) {
        const value = parseFloat(data[paramKey].value);
        setCurrentValue(value);
        setError(null);
      }
    } catch (error) {
      setError(`Ошибка: ${error.response?.status || error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // ===== ДИНАМИЧЕСКИЙ РАСЧЁТ ШКАЛЫ =====
  
  // Собрать все доступные значения
  const availableValues = [
    currentValue,
    targetValue,
    thresholdOn,
    thresholdOff
  ].filter(v => v !== null && v !== undefined && !isNaN(v) && v > -127); // Игнорируем -127 при построении шкалы

  // Вычислить динамическую шкалу
  let scaleMin, scaleMax;

  if (availableValues.length > 0) {
    const minVal = Math.min(...availableValues);
    const maxVal = Math.max(...availableValues);
    const range = maxVal - minVal;
    
    // Дельта = 20% от диапазона
    let delta = range * 0.2;
    
    // Если дельта слишком маленькая (< 1), установить минимум 1
    if (delta < 1) {
      delta = 1.5;
    }
    
    scaleMin = minVal - delta;
    scaleMax = maxVal + delta;
  } else {
    // Дефолтный диапазон если нет данных
    scaleMin = min;
    scaleMax = max;
  }

  // Вычисляем позиции в процентах
  const range = scaleMax - scaleMin;
  const currentPos = (currentValue !== null && currentValue > -127) 
    ? Math.max(0, Math.min(100, ((currentValue - scaleMin) / range) * 100)) 
    : null;
  const targetPos = targetValue !== null 
    ? Math.max(0, Math.min(100, ((targetValue - scaleMin) / range) * 100)) 
    : null;
  const thresholdOnPos = thresholdOn !== null 
    ? Math.max(0, Math.min(100, ((thresholdOn - scaleMin) / range) * 100)) 
    : null;
  const thresholdOffPos = thresholdOff !== null 
    ? Math.max(0, Math.min(100, ((thresholdOff - scaleMin) / range) * 100)) 
    : null;

  // Флаги неисправности
  const isSensorFaulty = currentValue !== null && currentValue <= -127;
  const offline = online === false; // FIX-2026-12-06: ESP32 выключен/офлайн
  const hasNoData = offline || currentValue === null || isSensorFaulty; // Считаем ошибкой и полное отсутствие данных

  const getValueColor = () => {
    if (hasNoData) return '#e74c3c'; // Красный для ошибки
    if (thresholdOn !== null && currentValue < thresholdOn) return '#3498db';
    if (thresholdOff !== null && currentValue > thresholdOff) return '#e74c3c';
    return '#27ae60';
  };

  const hasThresholds = thresholdOn !== null && thresholdOff !== null;

  if (loading) {
    return (
      <div className="temp-widget">
        <div className="widget-loading">Загрузка...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="temp-widget">
        <div className="widget-header">
          <div className="widget-title">
            <span className="widget-icon">{icon}</span>
            <div className="widget-title-text">
              <span>{title}</span>
              {subtitle && <span className="widget-subtitle">{subtitle}</span>}
            </div>
          </div>
        </div>
        <div className="widget-error" style={{ color: '#e74c3c', padding: '1rem', textAlign: 'center' }}>
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="temp-widget" style={{ borderLeftColor: hasNoData ? '#e74c3c' : accentColor }}>
      {/* Заголовок */}
      <div className="widget-header">
        <div className="widget-title">
          <span className="widget-icon">{icon}</span>
          <span>{title}</span>
        </div>
        
        {/* Вывод значения */}
        <div className="widget-value" style={{ color: getValueColor() }}>
          {hasNoData ? (
             <span className="widget-error-text" style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>
               {offline ? '⚠️ нет данных' : '⚠️ Датчик не подключен'}
             </span>
          ) : (
            `${currentValue.toFixed(1)}${unit}`
          )}
        </div>
      </div>

      {/* Если датчик не работает, шкалу и пороги не показываем */}
      {hasNoData ? (
        <div className="widget-error-state" style={{ padding: '10px 0', textAlign: 'center', color: '#e74c3c', fontSize: '0.85rem' }}>
          {offline ? 'Нет данных: устройство ESP32 выключено или отсутствует связь.' : 'Нет данных с устройства. Проверьте проводку.'}
        </div>
      ) : (
        <>
          {/* Слайдер-трек */}
          <div className="widget-track-wrapper">
            <div className="widget-track">
              {/* Зона гистерезиса */}
              {hasThresholds && (
                <div 
                  className="widget-hysteresis-zone"
                  style={{
                    left: `${thresholdOnPos}%`,
                    width: `${thresholdOffPos - thresholdOnPos}%`
                  }}
                />
              )}

              {/* Порог включения */}
              {thresholdOnPos !== null && (
                <div 
                  className="widget-threshold widget-threshold-on"
                  style={{ left: `${thresholdOnPos}%` }}
                  title={`Вкл: ${thresholdOn}${unit}`}
                >
                  <div className="widget-threshold-line" />
                  <div className="widget-threshold-label">{thresholdOn.toFixed(1)}</div>
                </div>
              )}

              {/* Порог выключения */}
              {thresholdOffPos !== null && (
                <div 
                  className="widget-threshold widget-threshold-off"
                  style={{ left: `${thresholdOffPos}%` }}
                  title={`Выкл: ${thresholdOff}${unit}`}
                >
                  <div className="widget-threshold-line" />
                  <div className="widget-threshold-label">{thresholdOff.toFixed(1)}</div>
                </div>
              )}

              {/* Цель */}
              {targetPos !== null && (
                <div 
                  className="widget-target"
                  style={{ left: `${targetPos}%` }}
                  title={`Цель: ${targetValue}${unit}`}
                >
                  <div className="widget-target-line" />
                </div>
              )}

              {/* Текущее значение */}
              {currentPos !== null && (
                <div 
                  className="widget-current"
                  style={{ 
                    left: `${currentPos}%`,
                    backgroundColor: getValueColor()
                  }}
                >
                  <div className="widget-current-dot" />
                </div>
              )}
            </div>

            {/* Мини-шкала */}
            <div className="widget-scale">
              <span>{Math.round(scaleMin)}</span>
              <span>{Math.round((scaleMin + scaleMax) / 2)}</span>
              <span>{Math.round(scaleMax)}</span>
            </div>
          </div>

          {/* Информация о порогах */}
          {hasThresholds && (
            <div className="widget-info">
              <div className="widget-info-item">
                <span className="widget-info-label">Вкл:</span>
                <span className="widget-info-value" style={{ color: '#3498db' }}>{thresholdOn.toFixed(1)}{unit}</span>
              </div>
              <div className="widget-info-item">
                <span className="widget-info-label">Цель:</span>
                <span className="widget-info-value" style={{ color: '#9b59b6' }}>{targetValue.toFixed(1)}{unit}</span>
              </div>
              <div className="widget-info-item">
                <span className="widget-info-label">Выкл:</span>
                <span className="widget-info-value" style={{ color: '#e74c3c' }}>{thresholdOff.toFixed(1)}{unit}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default TempWidget;