// Компонент единого статус-бара: Сервер онлайн / ESP32 онлайн / время ESP32 + NTP
// Стиль — в манере существующего `.ws-status` (пилюля зелёная/красная).
// Время берём РОВНО из трансляции ESP32 (deviceTime) — без локального тикания.
function StatusBar({ serverOnline, deviceOnline, deviceTime, ntpSynced }) {
  const fmtTime = () => {
    if (!deviceTime) return '—';
    const d = new Date(Number(deviceTime) * 1000);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Yakutsk',
    });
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

