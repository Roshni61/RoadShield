import React, { useEffect, useState } from 'react';

export default function App() {
  const [state, setState] = useState(null);
  const [events, setEvents] = useState({ recent: [], daily: [] });
  const [connected, setConnected] = useState(true);
  const [frameTick, setFrameTick] = useState(0);

  useEffect(() => {
    let active = true;
    let timer = null;

    async function tick() {
      try {
        const [sRes, eRes] = await Promise.all([
          fetch('/api/state'),
          fetch('/api/events'),
        ]);
        if (!sRes.ok || !eRes.ok) throw new Error('HTTP error');
        const [s, e] = await Promise.all([sRes.json(), eRes.json()]);
        if (!active) return;
        setState(s);
        setEvents(e);
        setConnected(true);
        if (s.mode?.startsWith('video')) setFrameTick(Date.now());
      } catch {
        if (active) setConnected(false);
      } finally {
        if (active) timer = setTimeout(tick, 500);
      }
    }

    tick();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const sign = !connected ? 'NO CONNECTION' : (state?.sign || 'connecting');
  const signClass = !connected ? 'FAULT' : (state?.sign || '');
  const health = state?.health || {};
  const healthText = Object.entries(health)
    .map(([k, v]) => `${k}: ${v ? 'OK' : 'FAULT'}`)
    .join(', ');
  const ledText = !connected ? 'SYSTEM FAULT - SLOW DOWN' : (state?.led_text ?? '');
  const objects = state?.objects || [];
  const showCam = Boolean(connected && state?.mode?.startsWith('video'));

  return (
    <main className="container">
      <h2>RoadShield monitor</h2>

      <div id="sign" className={`sign ${signClass}`}>
        {sign}
      </div>

      <div className="led-box" aria-label="LED message preview">
        <span className="led-label">
          LED message preview (software only &mdash; no physical display configured)
        </span>
        <div className={`led-text ${signClass}`}>
          {ledText || '(OFF)'}
        </div>
      </div>

      <p id="info" className="info">
        {connected && state ? (
          <>
            Risk {state.risk} | TTC {state.ttc ?? '-'} s | Pedestrians{' '}
            {state.pedestrians ?? '-'} | Vehicles {state.vehicles ?? '-'}
            {healthText ? ` | ${healthText}` : ''} | {state.mode}
            {state.radar_source ? ` | Radar: ${state.radar_source}` : ''}
          </>
        ) : (
          'Waiting for server...'
        )}
      </p>

      {showCam && (
        <img
          id="cam"
          className="cam"
          src={`/api/frame?${frameTick}`}
          alt="RoadShield camera feed"
        />
      )}

      <h3>Tracked road users</h3>
      <table id="obj">
        <thead>
          <tr>
            <th>ID</th>
            <th>Type</th>
            <th>Distance (m)</th>
            <th>Speed (km/h)</th>
          </tr>
        </thead>
        <tbody>
          {objects.map((o) => (
            <tr key={o.id}>
              <td>{o.id}</td>
              <td>{o.kind}</td>
              <td>{o.y.toFixed(1)}</td>
              <td>{(Math.hypot(o.vx, o.vy) * 3.6).toFixed(0)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Recent sign changes</h3>
      <table id="ev">
        <thead>
          <tr>
            <th>Time</th>
            <th>Sign</th>
            <th>Risk</th>
            <th>TTC (s)</th>
          </tr>
        </thead>
        <tbody>
          {(events.recent || []).map((r, idx) => (
            <tr key={`${r[0]}-${idx}`}>
              <td>{new Date(r[0] * 1000).toLocaleTimeString()}</td>
              <td>{r[1]}</td>
              <td>{r[2]}</td>
              <td>{r[3] ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p id="daily">
        Warnings per day:{' '}
        {(events.daily || []).map((d) => d.join(': ')).join(', ') || 'none'}
      </p>
    </main>
  );
}
