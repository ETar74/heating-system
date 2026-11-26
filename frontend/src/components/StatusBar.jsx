// Компонент единого статус-бара: Сервер онлайн / ESP32 онлайн / время ESP32 + NTP
// Стиль — в манере существующего `.ws-status` (пилюля зелёная/красная).
// Время берём РОВНО из трансляции ESP32 (deviceTime) — без локального тикания.
function StatusBar({ serverOnline, deviceOnline, deviceTime, ntpSynced }) {
  const fmtTime = () => {
    if (!deviceTime) return '—';
    const d = new Date(Number(deviceTime) * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    // FIX-2026-12-06: показываем РОВНО то значение, что транслирует ESP32
    // (getUTC* — без сдвига на часовой пояс браузера)
    return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  };

  const timeCls = deviceTime ? (ntpSynced ? 'connected' : 'disconnected') : 'disconnected';

  return (
    <div className="status-bar">
      <div className={`ws-status ${serverOnline ? 'connected' : 'disconnected'}`}>
        {serverOnline ? '🟢 Сервер: онлайн' : '🔴 Сервер: офлайн'}
      </div>
      <div className={`ws-status ${deviceOnline ? 'connected' : 'disconnected'}`}>
        {deviceOnline ? '🟢 ESP32: онлайн' : '🔴 ESP32: офлайн'}
      </div>
      <div className={`ws-status ${timeCls}`}>
        🕒 {fmtTime()}
      </div>
    </div>
  );
}

export default StatusBar;

