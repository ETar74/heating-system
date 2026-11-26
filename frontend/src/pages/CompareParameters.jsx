// import { useState, useEffect } from 'react';
// import { useNavigate } from 'react-router-dom';
// import { 
//   LineChart, Line, XAxis, YAxis, CartesianGrid, 
//   Tooltip, Legend, ResponsiveContainer, ReferenceLine 
// } from 'recharts';
// import CustomTooltip from '../components/CustomTooltip';
// import { telemetry, settings } from '../api';
// import './CompareParameters.css';

// function CompareParameters() {
//   const navigate = useNavigate();
//   const [data, setData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [period, setPeriod] = useState(24);
  
//   const [selectedParams, setSelectedParams] = useState([
//     'room_temp',
//     'outdoor_temp'
//   ]);

//   const [targetParams, setTargetParams] = useState({});  // ← Для target

// const paramInfo = {
//   'room_temp': { name: 'Помещение', color: '#e74c3c', unit: '°C' },
//   'outdoor_temp': { name: 'Улица', color: '#3498db', unit: '°C' },
//   'boiler_temp': { name: 'Котёл', color: '#e67e22', unit: '°C' },
//   'floor_temp': { name: 'Тёплый пол', color: '#9b59b6', unit: '°C' },
//   'accumulator_temp': { name: 'Теплоаккумулятор', color: '#27ae60', unit: '°C' }
// };

//   useEffect(() => {
//     loadHistory();
//     loadTargetSettings();  // ← Загрузить target
//   }, [selectedParams, period]);

//   const loadTargetSettings = async () => {
//     try {
//       const response = await settings.getAll();
//       const targets = {};
      
//       response.data.forEach(param => {
//         if (param.key.includes('_target')) {
//           const paramName = param.key.replace('_target', '');
//           targets[paramName] = parseFloat(param.value);
//         }
//       });
      
//       console.log('🎯 Target settings:', targets);
//       setTargetParams(targets);
//     } catch (error) {
//       console.error('Error loading targets:', error);
//     }
//   };

//   const loadHistory = async () => {
//     setLoading(true);
//     try {
//       const promises = selectedParams.map(async (param) => {
//         const response = await telemetry.getHistory({
//           parameter: param,
//           hours: period
//         });
//         return { param, data: response.data };
//       });

//       const results = await Promise.all(promises);

//       // Группируем по 5-секундным интервалам (частота опроса ESP32)
//       const merged = {};
      
//       results.forEach(({ param, data }) => {
//         data.forEach(item => {
//           const date = new Date(item.timestamp);
//           // Округляем до 5 секунд
//           const timeKey = Math.floor(date.getTime() / 5000) * 5000;
          
//           if (!merged[timeKey]) {
//             merged[timeKey] = { timestamp: timeKey };
//           }
          
//           merged[timeKey][param] = parseFloat(item.value);
//         });
//       });

//       // Сортируем по времени
//       const sorted = Object.values(merged).sort((a, b) => a.timestamp - b.timestamp);
      
//       console.log('📊 Data points:', sorted.length);
//       console.log('📊 Time range:', 
//         new Date(sorted[0]?.timestamp).toLocaleString(), 
//         '→', 
//         new Date(sorted[sorted.length - 1]?.timestamp).toLocaleString()
//       );
      
//       setData(sorted);
//     } catch (error) {
//       console.error('Error loading history:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const toggleParam = (param) => {
//     setSelectedParams(prev => {
//       if (prev.includes(param)) {
//         if (prev.length > 1) {
//           return prev.filter(p => p !== param);
//         }
//         return prev;
//       } else {
//         return [...prev, param];
//       }
//     });
//   };

//   // Функция для расчёта границ суток в диапазоне данных
//   const getDayBoundaries = () => {
//     if (data.length === 0) return [];
    
//     const firstTimestamp = data[0].timestamp;
//     const lastTimestamp = data[data.length - 1].timestamp;
    
//     // Находим начало первых суток (00:00:00)
//     const firstDate = new Date(firstTimestamp);
//     const firstDayStart = new Date(firstDate);
//     firstDayStart.setHours(0, 0, 0, 0);
    
//     // Если первая точка уже после полуночи — начинаем со следующих суток
//     const startTimestamp = firstTimestamp > firstDayStart.getTime()
//       ? firstDayStart.getTime() + 24 * 60 * 60 * 1000
//       : firstDayStart.getTime();
    
//     const boundaries = [];
//     let current = startTimestamp;
    
//     // Собираем все полуночи в диапазоне
//     while (current <= lastTimestamp) {
//       boundaries.push(current);
//       current += 24 * 60 * 60 * 1000; // +1 сутки
//     }
    
//     return boundaries;
//   };

//   const dayBoundaries = getDayBoundaries();

//   return (
//     <div className="compare-parameters">
//       <div className="detail-header">
//         <button className="back-btn" onClick={() => navigate('/')}>
//           ← Назад
//         </button>
//         <h1>Сравнение параметров</h1>
//       </div>

//       <div className="param-selector">
//         <h3>Выберите параметры для сравнения:</h3>
//         <div className="checkbox-group">
//           {Object.entries(paramInfo).map(([key, info]) => (
//             <label key={key} className="checkbox-label">
//               <input
//                 type="checkbox"
//                 checked={selectedParams.includes(key)}
//                 onChange={() => toggleParam(key)}
//               />
//               <span className="color-dot" style={{ backgroundColor: info.color }}></span>
//               {info.name}
//             </label>
//           ))}
//         </div>
//       </div>

//       <div className="period-selector">
//         <button
//           className={period === 1 ? 'active' : ''}
//           onClick={() => setPeriod(1)}
//         >
//           1 час
//         </button>
//         <button
//           className={period === 6 ? 'active' : ''}
//           onClick={() => setPeriod(6)}
//         >
//           6 часов
//         </button>
//         <button
//           className={period === 24 ? 'active' : ''}
//           onClick={() => setPeriod(24)}
//         >
//           24 часа
//         </button>
//         <button
//           className={period === 168 ? 'active' : ''}
//           onClick={() => setPeriod(168)}
//         >
//           7 дней
//         </button>
//       </div>

//       <div className="chart-container">
//         {loading ? (
//           <div className="loading">Загрузка...</div>
//         ) : data.length === 0 ? (
//           <div className="no-data">
//             Нет данных за выбранный период
//           </div>
//         ) : (
//           <ResponsiveContainer width="100%" height={500}>
//             <LineChart data={data}>
//               <CartesianGrid strokeDasharray="3 3" stroke="#ecf0f1" />
              
//               {/* Ось X — только время */}
//               <XAxis
//                 dataKey="timestamp"
//                 type="number"
//                 scale="time"
//                 domain={['dataMin', 'dataMax']}
//                 stroke="#7f8c8d"
//                 style={{ fontSize: '12px' }}
//                 tickFormatter={(timestamp) => {
//                   return new Date(timestamp).toLocaleTimeString('ru-RU', {
//                     hour: '2-digit',
//                     minute: '2-digit'
//                   });
//                 }}
//                 tickCount={8}
//                 tick={{ fontSize: 11 }}
//               />
              
//               <YAxis
//                 stroke="#7f8c8d"
//                 style={{ fontSize: '12px' }}
//                 unit="°C"
//               />
              
//                 {/* Вертикальные линии границ суток */}
//                 {dayBoundaries.map((timestamp, index) => {
//                   const date = new Date(timestamp);
//                   const dateLabel = date.toLocaleDateString('ru-RU', {
//                     day: '2-digit',
//                     month: '2-digit'
//                   });
                  
//                   return (
//                     <ReferenceLine
//                       key={`day-${index}`}
//                       x={timestamp}
//                       stroke="#bdc3c7"
//                       strokeDasharray="3 3"
//                       strokeWidth={1}
//                       label={{
//                         value: dateLabel,
//                         position: 'insideTopLeft',  // ← изменили позицию
//                         fill: '#95a5a6',
//                         fontSize: 11,
//                         fontWeight: 500
//                       }}
//                     />
//                   );
//                 })}
              
//                 {/* Горизонтальные пунктирные линии target */}
//                 {selectedParams.map(param => {
//                   const targetValue = targetParams[param];
//                   if (!targetValue) return null;
                  
//                   return (
//                     <ReferenceLine
//                       key={`${param}_target`}
//                       y={targetValue}
//                       stroke={paramInfo[param].color}
//                       strokeDasharray="5 5"
//                       strokeWidth={1.5}
//                       label={{
//                         value: `${paramInfo[param].name}: ${targetValue}°C`,
//                         position: 'right',
//                         fill: paramInfo[param].color,
//                         fontSize: 11,
//                         fontWeight: 500
//                       }}
//                     />
//                   );
//                 })}

//               <Tooltip 
//                 content={
//                   <CustomTooltip 
//                     targetParams={targetParams}
//                     paramInfo={paramInfo}
//                   />
//                 }
//               />
//               <Legend />
              
//               {/* Линии параметров */}
//               {selectedParams.map(param => (
//                 <Line
//                   key={param}
//                   type="monotone"
//                   dataKey={param}
//                   name={paramInfo[param].name}
//                   stroke={paramInfo[param].color}
//                   strokeWidth={2}
//                   dot={false}
//                   activeDot={{ r: 5 }}
//                   connectNulls={true}
//                 />
//               ))}
//             </LineChart>
//           </ResponsiveContainer>
//         )}
//       </div>
//     </div>
//   );
// }

// export default CompareParameters;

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
  const [period, setPeriod] = useState(24); 
  
  const [brushIndices, setBrushIndices] = useState({ startIndex: 0, endIndex: 0 });
  
  const [selectedParams, setSelectedParams] = useState(['room_temp', 'outdoor_temp']);
  const [targetParams, setTargetParams] = useState({});

  const paramInfo = {
    'room_temp': { name: 'Помещение', color: '#e74c3c', unit: '°C' },
    'outdoor_temp': { name: 'Улица', color: '#3498db', unit: '°C' },
    'boiler_temp': { name: 'Котёл', color: '#e67e22', unit: '°C' },
    'floor_temp': { name: 'Тёплый пол', color: '#9b59b6', unit: '°C' },
    'accumulator_temp': { name: 'Теплоаккумулятор', color: '#27ae60', unit: '°C' }
  };

  useEffect(() => {
    loadHistory();
    loadTargetSettings();
  }, [selectedParams]); 

  const loadTargetSettings = async () => {
    try {
      const response = await settings.getAll();
      const targets = {};
      response.data.forEach(param => {
        if (param.key.includes('_target')) {
          const paramName = param.key.replace('_target', '');
          targets[paramName] = parseFloat(param.value);
        }
      });
      setTargetParams(targets);
    } catch (error) {
      console.error('Error loading targets:', error);
    }
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const MAX_HOURS = 720; 
      const promises = selectedParams.map(async (param) => {
        const response = await telemetry.getHistory({ parameter: param, hours: MAX_HOURS });
        return { param, data: response.data };
      });

      const results = await Promise.all(promises);
      const merged = {};
      
      results.forEach(({ param, data }) => {
        data.forEach(item => {
          const date = new Date(item.timestamp);
          const timeKey = Math.floor(date.getTime() / 5000) * 5000;
          if (!merged[timeKey]) merged[timeKey] = { timestamp: timeKey };
          merged[timeKey][param] = parseFloat(item.value);
        });
      });

      const sorted = Object.values(merged).sort((a, b) => a.timestamp - b.timestamp);
      setAllData(sorted);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (allData.length === 0) return;
    const periodMs = period * 60 * 60 * 1000;
    const lastTimestamp = allData[allData.length - 1].timestamp;
    const startTimestamp = lastTimestamp - periodMs;

    let startIndex = allData.findIndex(p => p.timestamp >= startTimestamp);
    if (startIndex === -1) startIndex = 0; 
    
    let endIndex = allData.length - 1;
    setBrushIndices({ startIndex, endIndex });
  }, [period, allData]);

  const handleBrushChange = (newBrush) => {
    if (!newBrush) return;
    const currentWidth = brushIndices.endIndex - brushIndices.startIndex;
    let newStart = newBrush.startIndex;
    let newEnd = newStart + currentWidth;

    if (newEnd >= allData.length) {
      newEnd = allData.length - 1;
      newStart = newEnd - currentWidth;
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
    return allData.slice(brushIndices.startIndex, brushIndices.endIndex + 1);
  }, [allData, brushIndices]);

  const yDomain = useMemo(() => {
    let allValues = [];
    visibleData.forEach(point => {
      selectedParams.forEach(param => {
        if (point[param] !== undefined && point[param] !== null) allValues.push(point[param]);
      });
    });

    const visibleMin = allValues.length > 0 ? Math.min(...allValues) : 0;
    const visibleMax = allValues.length > 0 ? Math.max(...allValues) : 100;

    selectedParams.forEach(param => {
      const targetValue = targetParams[param];
      if (targetValue !== undefined) {
        if (allValues.length === 0 || (targetValue >= visibleMin - 10 && targetValue <= visibleMax + 10)) {
          allValues.push(targetValue);
        }
      }
    });

    if (allValues.length === 0) return [0, 100];
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const range = maxVal - minVal;
    const padding = range * 0.05; 
    const finalPadding = padding > 0.1 ? padding : 1.0;

    return [
      Math.floor((minVal - finalPadding) * 10) / 10,
      Math.ceil((maxVal + finalPadding) * 10) / 10
    ];
  }, [visibleData, selectedParams, targetParams]);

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

  // Форматирование даты для заголовка над графиком
  const getVisiblePeriodText = () => {
    if (visibleData.length === 0) return '';
    const start = new Date(visibleData[0].timestamp);
    const end = new Date(visibleData[visibleData.length - 1].timestamp);
    
    const dateOpts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    const timeOpts = { hour: '2-digit', minute: '2-digit' };

    return `Показан период: ${start.toLocaleDateString('ru-RU', dateOpts)} ${start.toLocaleTimeString('ru-RU', timeOpts)} — ${end.toLocaleDateString('ru-RU', dateOpts)} ${end.toLocaleTimeString('ru-RU', timeOpts)}`;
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
        <button className={period === 1 ? 'active' : ''} onClick={() => setPeriod(1)}>1 час</button>
        <button className={period === 6 ? 'active' : ''} onClick={() => setPeriod(6)}>6 часов</button>
        <button className={period === 24 ? 'active' : ''} onClick={() => setPeriod(24)}>24 часа</button>
        <button className={period === 168 ? 'active' : ''} onClick={() => setPeriod(168)}>7 дней</button>
      </div>

      <div className="chart-container">
        {loading ? (
          <div className="loading">Загрузка...</div>
        ) : visibleData.length === 0 ? (
          <div className="no-data">Нет данных за выбранный период</div>
        ) : (
          <>
            {/* Заголовок с текущей датой и временем видимого окна */}
            <div style={{ textAlign: 'center', marginBottom: '15px', fontSize: '16px', fontWeight: 'bold', color: '#2c3e50' }}>
              {getVisiblePeriodText()}
            </div>

            <ResponsiveContainer width="100%" height={500}>
              <LineChart data={visibleData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ecf0f1" />
                
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  stroke="#7f8c8d"
                  style={{ fontSize: '12px' }}
                  tickFormatter={(timestamp) => new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                  tickCount={8}
                  tick={{ fontSize: 11 }}
                />
                
                <YAxis
                  stroke="#7f8c8d"
                  style={{ fontSize: '12px' }}
                  unit="°C"
                  domain={yDomain}
                  allowDataOverflow={false}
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
                  const targetValue = targetParams[param];
                  if (!targetValue) return null;
                  if (targetValue < yDomain[0] || targetValue > yDomain[1]) return null;

                  return (
                    <ReferenceLine
                      key={`${param}_target`}
                      y={targetValue}
                      stroke={paramInfo[param].color}
                      strokeDasharray="5 5"
                      strokeWidth={1.5}
                      label={{ value: `${paramInfo[param].name}: ${targetValue}°C`, position: 'right', fill: paramInfo[param].color, fontSize: 11, fontWeight: 500 }}
                    />
                  );
                })}

                <Tooltip content={<CustomTooltip targetParams={targetParams} paramInfo={paramInfo} />} />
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
              <XAxis 
                dataKey="timestamp" 
                type="number" 
                scale="time" 
                domain={['dataMin', 'dataMax']} 
                hide 
              />
              <YAxis hide /> {/* Убираем цифры оси Y у нижнего графика, чтобы не мешали */}
              <Brush 
                dataKey="timestamp" 
                height={40} 
                stroke="#8884d8"
                startIndex={brushIndices.startIndex}
                endIndex={brushIndices.endIndex}
                onChange={handleBrushChange}
                travellerWidth={10} 
                // Форматируем цифры в ползунке в дату/время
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