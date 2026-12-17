import React from 'react';
import './HeatingScheme.css';

function HeatingScheme({ deviceStatus }) {
  const isBoilerOn = deviceStatus?.boiler === 'on'; 
  const isFloorPumpOn = deviceStatus?.floor_pump === 'on'; 
  const isRadPumpOn = deviceStatus?.radiator_pump === 'on'; 
  const isElecBoilerOn = deviceStatus?.elec_boiler === 'on'; 

  // Активные контуры
  const activeTP = isFloorPumpOn;
  const activeRad = isRadPumpOn;
  const activeTT = isBoilerOn; 

  return (
    <div className="scheme-container">
      <svg viewBox="-247.6822 -313.59 703.0052 615.93" className="heating-svg" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* ================= 1. ТРУБЫ И ЛИНИИ ================= */}
        {/* Верхняя синяя труба (ТП) - используем active-blue-reverse для правильного направления */}
        <path d="M 216.5 -253.047 L 216.97 -232.655 L -79.029 -231.245 L -78.615 -199.284" className={`pipe ${activeTP ? 'active-blue-reverse' : 'inactive'}`} />
        <path d="M -193.71 -130.98 L -193.71 -281.82 L -38.105 -282.108" className={`pipe ${activeTP ? 'active-red' : 'inactive'}`} />
        
        {/* Радиаторы */}
        <path d="M 65.606 -112.467 L 67.445 -49.319 L 173.359 -50.292" className={`pipe ${activeRad ? 'active-red' : 'inactive'}`} />
        <path d="M 63.932 265.226 L 65.994 4.261 L 378.602 4.613 L 380.395 -51.336 L 351.891 -51.401" className={`pipe ${activeRad ? 'active-blue' : 'inactive'}`} />
        
        {/* ТТ */}
        <path d="M 435.744 209.123 L 436.654 -117.587 L -28.142 -111.12" className={`pipe ${activeTT ? 'active-red' : 'inactive'}`} />
        <path d="M 205.208 266.099 L -26.844 266.515" className={`pipe ${activeTT ? 'active-blue' : 'inactive'}`} />

        {/* Декоративная труба */}
        <path d="M 68.318 -44.918 L 67.676 -1.002" fill="none" strokeLinejoin="round" style={{ stroke: "rgb(59, 244, 246)", fillOpacity: 0.31, fillRule: "nonzero", strokeWidth: "9px" }} />

        {/* ================= 2. ЭЛЕМЕНТЫ СХЕМЫ ================= */}
        <rect x="-227.85" y="-200.98" width="200" height="500" rx="20" className="tank" />
        <text x="-127.85" y="49.021" textAnchor="middle" className="label-text">ТА</text>
        
        <rect x="-36.167" y="-313.59" width="268.377" height="60" rx="10" className="consumer" />
        <text x="75.813" y="-277.36" textAnchor="middle" className="label-text">ТР (Тёплый пол)</text>

        <rect x="173.149" y="-73.979" width="176.83" height="47.087" rx="10" className="consumer" />
        <text x="256.754" y="-43.03" textAnchor="middle" className="label-text">Радиаторы</text>

        <rect x="205.323" y="208.938" width="250" height="93.402" rx="10" className="boiler" />
        <text x="242.149" y="245.959" textAnchor="middle" className="label-text">ТТ</text>

        {/* Змеевики */}
        <g transform="matrix(1, 0, 0, 1, 0, 2.842170943040401e-14)">
          <g transform="matrix(1, 0, 0, 1.009717, 367.297801, -94.245303)">
            <path className="coil" d="M -431.474 -18.504 C -430.772 -17.256 -466.183 0.136 -430.657 19.936"/>
            <path className="coil" d="M -431.22 18.399 C -430.51 19.647 -465.92 37.039 -430.4 56.839"/>
            <path className="coil" d="M -430.37 57.461 C -429.65 58.709 -465.07 76.101 -429.55 95.901"/>
            <path className="coil" d="M -430.11 94.364 C -429.39 95.612 -464.81 113.004 -429.29 132.804"/>
            <path className="coil" d="M -428.18 131.841 C -427.48 133.089 -462.89 150.481 -427.36 170.281"/>
            <path className="coil" d="M -427.93 168.744 C -427.22 169.992 -462.63 187.384 -427.11 207.184"/>
            <path className="coil" d="M -427.08 207.806 C -426.36 209.054 -461.78 226.446 -426.26 246.246"/>
            <path className="coil" d="M -426.82 244.709 C -426.1 245.957 -461.52 263.349 -426 283.149"/>
            <path className="coil" d="M -426.81 282.392 C -426.08 283.64 -461.5 301.032 -425.99 320.832"/>
            <path className="coil" d="M -426.55 319.295 C -425.82 320.543 -461.25 337.935 -425.73 357.735"/>
          </g>
          <path className="coil" d="M -64.01 -112.095 C -51.375 -112.095 -40.196 -111.515 -28.226 -111.515"/>
          <path className="coil" d="M -55.486 266.229 C -42.851 266.229 -42.233 266.809 -30.263 266.809"/>
        </g>
        
        <g transform="matrix(1, 0, 0, 1, 49.32205468427378, -249.77837561303696)">
          <path className="coil" style={{ strokeLinecap: "round" }} d="M -242.11 75.056 C -240.86 74.323 -222.93 109.557 -203.31 73.83"/>
          <path className="coil" d="M -204.06 74.646 C -202.81 73.904 -184.88 109.138 -165.26 73.421"/>
          <path className="coil" style={{ strokeLinecap: "round" }} d="M -166.81 73.997 C -165.55 73.254 -147.62 108.499 -128 72.77"/>
          <path className="coil" d="M -127.391 52.445 C -127.073 59.799 -127.365 63.86 -127.459 72.608"/>
          <path className="coil" d="M -242.906 51.174 C -242.586 58.528 -242.3 66.333 -242.4 75.081"/>
        </g>

        {/* ================= 3. ТЭН (Нагревательный элемент) ================= */}
        <g 
          className={`heater-element ${isElecBoilerOn ? 'active' : ''}`}
          style={{ transformOrigin: "-335.785px 35.0132px" }} 
          transform="matrix(-0.002746, -0.99999392, 0.99999893, -0.002746, 136.30436537, 206.92372608)"
        >
            <text x="-267.11" y="248.716" textAnchor="middle" fontSize="24" fontWeight="bold" className="heater-text" style={{ whiteSpace: 'pre', transform: "matrix(-0.002746, 0.999993, -0.999998, -0.002746, -94.473097, 263.156732)" }}>~</text>
            <path className="heater-path" style={{ strokeLinecap: "round", transformBox: "fill-box", transformOrigin: "50% 50%" }} d="M -355.47 67.19 C -354.21 66.447 -336.28 101.692 -316.66 65.963"/>
            <path className="heater-path" style={{ strokeLinecap: "round", strokeLinejoin: "round" }} d="M -354.93 67.817 L -354.61 -10.685"/>
            <path className="heater-path" style={{ strokeLinecap: "round", strokeLinejoin: "round" }} d="M -316.42 66.531 L -316.36 51.812 L -316.1 -11.971"/>
        </g>

        {/* ================= 4. НАСОСЫ ================= */}
        <g className={`pump-group ${isFloorPumpOn ? 'on' : 'off'}`} transform="matrix(1, 0, 0, 1, -193.85058148691724, -250.97915073195293)">
          <circle cx="0" cy="0" r="20" className="pump-circle" />
          <path className="pump-blades" d="M -10 -10 L 10 10 M -10 10 L 10 -10" />
        </g>
        
        <g className={`pump-group ${isRadPumpOn ? 'on' : 'off'}`} transform="matrix(1, 0, 0, 1, 123.14944175271103, -50.97915150902165)">
          <circle cx="0" cy="0" r="20" className="pump-circle" />
          <path className="pump-blades" d="M -10 -10 L 10 10 M -10 10 L 10 -10" />
        </g>

        <g className={`pump-group ${isBoilerOn ? 'on' : 'off'}`} transform="matrix(1, 0, 0, 1, 138.39605395149488, 261.5883423829096)">
          <g transform="matrix(1, 0, 0, 1, -11.410824, 5.020761)">
            <circle cx="0" cy="0" r="20" className="pump-circle" />
            <path className="pump-blades" d="M -10 -10 L 10 10 M -10 10 L 10 -10" />
          </g>
        </g>

        {/* Иконка огня для ТТ */}
        {isBoilerOn && (
          <text x="430" y="235" textAnchor="middle" className="fire-icon" filter="url(#glow)">🔥</text>
        )}

      </svg>
    </div>
  );
}

export default HeatingScheme;