import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, ResponsiveContainer, ReferenceLine, Brush 
} from 'recharts';
import CustomTooltip from '../components/CustomTooltip';
import { telemetry, settings } from '../api';
import './CompareParameters.css';

function CompareParameters() {
  const navigate = useNavigate();
  const [allData, setAllData] = useState([]); 
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(24); // часы
  const [fromDate, setFromDate] = useState(''); // YYYY-MM-DD
  const [toDate, setToDate] = useState('');     // YYYY-MM-DD
  
  const [brushIndices, setBrushIndices] = useState({ startIndex: 0, endIndex: 0 });
  
  const [selectedParams, setSelectedParams] = useState(['room_temp', 'outdoor_temp']);
  const [thresholdOffParams, setThresholdOffParams] = useState({});

  const paramInfo = {
    'room_temp': { name: 'Помещение', color: '#e74c3c', unit: '°C', settingKey: 'room_temp_threshold_off' },
    'outdoor_temp': { name: 'Улица', color: '#3498db', unit: '°C', settingKey: null },
    'boiler_temp': { name: 'Котёл', color: '#e67e22', unit: '°C', settingKey: 'boiler_temp_threshold_off' },
    'floor_temp': { name: 'Тёплый пол', color: '#9b59b6', unit: '°C', settingKey: 'floor_temp_threshold_off' },
    'accumulator_temp': { name: 'Теплоаккумулятор', color: '#27ae60', unit: '°C', settingKey: 'accumulator_temp_threshold_off' }
  };

  // Автоматический выбор groupBy в зависимости от периода
  const getGroupBy = (p) => {
    if (p <= 1) return null;      // 1 час → сырые
    if (p <= 6) return null;      // 6 часов → сырые
    if (p <= 24) return '5m';     // 24 часа → 5 минут
    if (p <= 168) return '15m';   // 7 дней → 15 минут
    if (p <= 720) return '1h';    // 30 дней → 1 час
    return '1d';                  // >30 дней → 1 день
  };

  useEffect(() => {
    loadHistory();
  }, [selectedParams, period, fromDate, toDate]);

  useEffect(() => {
    loadThresholdSettings();
  }, [selectedParams]);

  const loadThresholdSettings = async () => {
    try {
      const response = await settings.getAll();
      const thresholds = {};
      Object.entries(paramInfo).forEach(([paramName, info]) => {
        if (!info.settingKey) return;
        const found = response.data.find(s => s.key === info.settingKey);
        if (found) thresholds[paramName] = parseFloat(found.value);
      });
      setThresholdOffParams(thresholds);
    } catch (error) {
      console.error('Error loading thresholds:', error);
    }
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const groupBy = getGroupBy(period);
      const params = {};

      // 🛑 Если задан хотя бы один из from/to — используем диапазон
      if (fromDate || toDate) {
        if (fromDate) params.from = new Date(fromDate + 'T00:00:00').toISOString();
        if (toDate) params.to = new Date(toDate + 'T23:59:59').toISOString();
      } else {
        // 🛑 Для 1ч/6ч/24ч/7д — 720 часов (30 дней, чтобы Brush скроллил)
        // Для 30д/1г — period (чтобы данные были за весь период)
        params.hours = period <= 168 ? 720 : period;
      }
      if (groupBy) params.groupBy = groupBy;

      // 🛑 Лог для проверки
      console.log('🛑 loadHistory params:', {
        fromDate, toDate,
        from: params.from, to: params.to,
        hours: params.hours, groupBy
      });

      const promises = selectedParams.map(async (param) => {
        const response = await telemetry.getHistory({ ...params, parameter: param });
        return { param, data: response.data };
      });

      const results = await Promise.all(promises);
      const merged = {};

      results.forEach(({ param, data }) => {
        data.forEach(item => {
          const ts = new Date(item.timestamp).getTime();
          if (!merged[ts]) merged[ts] = { timestamp: ts };
          merged[ts][param] = parseFloat(item.value);
        });
      });

      const sorted = Object.values(merged).sort((a, b) => a.timestamp - b.timestamp);
      console.log('📊 allData length:', sorted.length, 'groupBy:', groupBy, 'period:', period);
      setAllData(sorted);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  // 🛑 Пересчёт brushIndices при смене period или allData
  useEffect(() => {
    if (allData.length === 0) return;

    if (fromDate || toDate) {
      setBrushIndices({ startIndex: 0, endIndex: allData.length - 1 });
      return;
    }

    const periodMs = period * 60 * 60 * 1000;
    const lastTimestamp = allData[allData.length - 1].timestamp;
    const startTimestamp = lastTimestamp - periodMs;

    let startIndex = allData.findIndex(p => p.timestamp >= startTimestamp);
    if (startIndex === -1) startIndex = 0;

    // Окно = от startIndex до конца (последние period часов)
    // Но endIndex = allData.length - 1 — тогда Brush прижат к правому краю.
    // Чтобы Brush можно было двигать влево, endIndex не должен быть жёстко последним.
    // Решение: endIndex = allData.length - 1 (показываем «сейчас»), а двигать можно,
    // уменьшая endIndex (влево) — handleBrushChange это позволяет.
    const endIndex = allData.length - 1;
    setBrushIndices({ startIndex, endIndex });
    console.log('📊 period:', period, 'brushIndices:', { startIndex, endIndex });
  }, [period, allData, fromDate, toDate]);

  const handleBrushChange = (newBrush) => {
    if (!newBrush) return;
    console.log('🖱️ Brush change:', newBrush);

    const currentWidth = brushIndices.endIndex - brushIndices.startIndex;
    let newStart = newBrush.startIndex;
    let newEnd = newStart + currentWidth;

    if (newEnd >= allData.length) {
      newEnd = allData.length - 1;
      newStart = newEnd - currentWidth;
    }
    if (newStart < 0) {
      newStart = 0;
      newEnd = currentWidth;
    }

    setBrushIndices({ startIndex: newStart, endIndex: newEnd });
  };

  const toggleParam = (param) => {
    setSelectedParams(prev => {
      if (prev.includes(param)) {
        if (prev.length > 1) return prev.filter(p => p !== param);
        return prev;
      } else {
        return [...prev, param];
      }
    });
  };

const visibleData = useMemo(() => {
  if (allData.length === 0) return [];
  const sliced = allData.slice(brushIndices.startIndex, brushIndices.endIndex + 1);
  console.log('📊 visibleData length:', sliced.length, 'first:', sliced[0]?.timestamp, 'last:', sliced[sliced.length-1]?.timestamp);
  return sliced;
}, [allData, brushIndices]);

  const yDomain = useMemo(() => {
    let allValues = [];
    visibleData.forEach(point => {
      selectedParams.forEach(param => {
        if (point[param] !== undefined && point[param] !== null) allValues.push(point[param]);
      });
    });
    if (allValues.length === 0) return [0, 100];
    selectedParams.forEach(param => {
      const thresholdValue = thresholdOffParams[param];
      if (thresholdValue !== undefined) allValues.push(thresholdValue);
    });
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const range = maxVal - minVal;
    const padding = range * 0.05 > 1 ? range * 0.05 : 1.0;
    return [
      Math.floor((minVal - padding) * 10) / 10,
      Math.ceil((maxVal + padding) * 10) / 10
    ];
  }, [visibleData, selectedParams, thresholdOffParams]);

  const getDayBoundaries = () => {
    if (visibleData.length === 0) return [];
    const firstTimestamp = visibleData[0].timestamp;
    const lastTimestamp = visibleData[visibleData.length - 1].timestamp;
    const firstDate = new Date(firstTimestamp);
    const firstDayStart = new Date(firstDate);
    firstDayStart.setHours(0, 0, 0, 0);
    const startTimestamp = firstTimestamp > firstDayStart.getTime()
      ? firstDayStart.getTime() + 24 * 60 * 60 * 1000
      : firstDayStart.getTime();
    const boundaries = [];
    let current = startTimestamp;
    while (current <= lastTimestamp) {
      boundaries.push(current);
      current += 24 * 60 * 60 * 1000;
    }
    return boundaries;
  };

  const dayBoundaries = getDayBoundaries();

  const getVisiblePeriodText = () => {
    if (visibleData.length === 0) return '';
    const start = new Date(visibleData[0].timestamp);
    const end = new Date(visibleData[visibleData.length - 1].timestamp);
    const dateOpts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    const timeOpts = { hour: '2-digit', minute: '2-digit' };
    return `Показан период: ${start.toLocaleDateString('ru-RU', dateOpts)} ${start.toLocaleTimeString('ru-RU', timeOpts)} — ${end.toLocaleDateString('ru-RU', dateOpts)} ${end.toLocaleTimeString('ru-RU', timeOpts)}`;
  };

  const resetRange = () => {
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="compare-parameters">
      <div className="detail-header">
        <button className="back-btn" onClick={() => navigate('/')}>← Назад</button>
        <h1>Сравнение параметров</h1>
      </div>

      <div className="param-selector">
        <h3>Выберите параметры для сравнения:</h3>
        <div className="checkbox-group">
          {Object.entries(paramInfo).map(([key, info]) => (
            <label key={key} className="checkbox-label">
              <input
                type="checkbox"
                checked={selectedParams.includes(key)}
                onChange={() => toggleParam(key)}
              />
              <span className="color-dot" style={{ backgroundColor: info.color }}></span>
              {info.name}
            </label>
          ))}
        </div>
      </div>

      <div className="period-selector">
        <button className={period === 1 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(1); }}>1 час</button>
        <button className={period === 6 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(6); }}>6 часов</button>
        <button className={period === 24 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(24); }}>24 часа</button>
        <button className={period === 168 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(168); }}>7 дней</button>
        <button className={period === 720 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(720); }}>30 дней</button>
        <button className={period === 8760 && !fromDate ? 'active' : ''} onClick={() => { resetRange(); setPeriod(8760); }}>1 год</button>
      </div>

      <div className="date-range-picker" style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '10px 0', flexWrap: 'wrap' }}>
        <label>
          С: <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label>
          По: <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>
        {(fromDate || toDate) && (
          <button onClick={resetRange} className="back-btn">Сбросить</button>
        )}
      </div>

      <div className="chart-container">
        {loading ? (
          <div className="loading">Загрузка...</div>
        ) : visibleData.length === 0 ? (
          <div className="no-data">Нет данных за выбранный период</div>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: '15px', fontSize: '16px', fontWeight: 'bold', color: '#2c3e50' }}>
              {getVisiblePeriodText()}
            </div>

            <ResponsiveContainer width="100%" height={500}>
              <LineChart data={visibleData} key={`${brushIndices.startIndex}-${brushIndices.endIndex}`}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ecf0f1" />
                
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  stroke="#7f8c8d"
                  style={{ fontSize: '12px' }}
                  tickFormatter={(timestamp) => {
                    const d = new Date(timestamp);
                    if (period >= 720 || fromDate) {
                      return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
                    }
                    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
                  }}
                  tickCount={8}
                  tick={{ fontSize: 11 }}
                />
                
                <YAxis
                  stroke="#7f8c8d"
                  style={{ fontSize: '12px' }}
                  unit="°C"
                  domain={yDomain}
                  allowDataOverflow={true}
                />
                
                {dayBoundaries.map((timestamp, index) => {
                  const date = new Date(timestamp);
                  const dateLabel = date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
                  return (
                    <ReferenceLine
                      key={`day-${index}`}
                      x={timestamp}
                      stroke="#bdc3c7"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                      label={{ value: dateLabel, position: 'insideTopLeft', fill: '#95a5a6', fontSize: 11, fontWeight: 500 }}
                    />
                  );
                })}
                
                {selectedParams.map(param => {
                  const thresholdValue = thresholdOffParams[param];
                  if (!thresholdValue) return null;
                  return (
                    <ReferenceLine
                      key={`${param}_threshold_off`}
                      y={thresholdValue}
                      stroke={paramInfo[param].color}
                      strokeDasharray="5 5"
                      strokeWidth={1.5}
                      label={{ value: `Выкл (${paramInfo[param].name}): ${thresholdValue}°C`, position: 'right', fill: paramInfo[param].color, fontSize: 11, fontWeight: 500 }}
                    />
                  );
                })}

                <Tooltip content={<CustomTooltip thresholdParams={thresholdOffParams} paramInfo={paramInfo} />} />
                <Legend />
                
                {selectedParams.map(param => (
                  <Line
                    key={param}
                    type="monotone"
                    dataKey={param}
                    name={paramInfo[param].name}
                    stroke={paramInfo[param].color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                    connectNulls={true}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </>
        )}
      </div>

      {!loading && allData.length > 0 && (
        <div style={{ marginTop: '20px', padding: '0 20px' }}>
           <ResponsiveContainer width="100%" height={80}>
            <LineChart data={allData}>
              <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin', 'dataMax']} hide />
              <YAxis hide />
              <Brush 
                dataKey="timestamp" height={40} stroke="#8884d8"
                startIndex={brushIndices.startIndex}
                endIndex={brushIndices.endIndex}
                onChange={handleBrushChange}
                travellerWidth={10} 
                tickFormatter={(timestamp) => {
                  return new Date(timestamp).toLocaleString('ru-RU', {
                    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                  });
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default CompareParameters;