import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  Car,
  Info,
  LayoutDashboard,
  ListChecks,
  Monitor,
  Radio,
  Settings,
  Shield,
  ShieldAlert,
  Users,
  Wifi,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import SimulatedRoadCanvas from './components/SimulatedRoadCanvas.jsx';
import RiskGauge from './components/RiskGauge.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'events', label: 'Event Logs', icon: ListChecks },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About', icon: Info },
];

function badgeTone(status) {
  const s = (status || '').toLowerCase();
  if (s === 'connected' || s === 'healthy' || s === 'ok') {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (s === 'simulated') {
    return 'bg-violet-500/15 text-violet-200 border-violet-500/35';
  }
  if (s.includes('broker connected') || s === 'degraded' || s === 'caution') {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  }
  if (s === 'warn' || s === 'active') {
    return 'bg-red-500/20 text-red-300 border-red-500/40';
  }
  return 'bg-purple-500/20 text-purple-200 border-purple-400/40';
}

function signTone(sign) {
  if (sign === 'WARN') return 'text-red-300';
  if (sign === 'CAUTION') return 'text-amber-300';
  if (sign === 'FAULT') return 'text-purple-300';
  return 'text-emerald-300';
}

function riskTone(risk) {
  if (risk === 'CRITICAL') return 'text-red-300';
  if (risk === 'HIGH') return 'text-orange-300';
  if (risk === 'MEDIUM') return 'text-yellow-300';
  if (risk === 'LOW') return 'text-emerald-300';
  return 'text-purple-300';
}

function formatClock(d) {
  return d.toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatTime(unixSec) {
  return new Date(unixSec * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [state, setState] = useState(null);
  const [events, setEvents] = useState({ recent: [], daily: [] });
  const [analytics, setAnalytics] = useState({
    window_s: 3600,
    points: [],
    warnings_last_hour: 0,
    cautions_last_hour: 0,
    faults_last_hour: 0,
  });
  const [connected, setConnected] = useState(false);
  const [hasPolled, setHasPolled] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [frameTick, setFrameTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    let timer = null;

    async function tick() {
      try {
        const [sRes, eRes, aRes] = await Promise.all([
          fetch('/api/state'),
          fetch('/api/events'),
          fetch('/api/analytics'),
        ]);
        if (!sRes.ok || !eRes.ok || !aRes.ok) throw new Error('HTTP error');
        const [s, e, a] = await Promise.all([sRes.json(), eRes.json(), aRes.json()]);
        if (!active) return;
        setState(s);
        setEvents(e);
        setAnalytics(a);
        setConnected(true);
        setHasPolled(true);
        if (s.mode?.startsWith('video')) setFrameTick(Date.now());
      } catch {
        if (!active) return;
        setConnected(false);
        setHasPolled(true);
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

  const isFault = !connected || state?.sign === 'FAULT';
  const sign = !connected ? 'FAULT' : state?.sign || 'FAULT';
  const risk = !connected ? 'UNKNOWN' : state?.risk || 'UNKNOWN';
  const isVideo = Boolean(connected && state?.mode?.startsWith('video'));
  const systemStatus = !connected
    ? 'FAULT'
    : state?.system_status || (sign === 'FAULT' ? 'FAULT' : sign === 'CAUTION' ? 'DEGRADED' : sign === 'WARN' ? 'WARN' : 'Healthy');
  const warningLabel = sign === 'WARN' ? 'ACTIVE' : sign === 'CAUTION' ? 'CAUTION' : sign === 'FAULT' ? 'FAULT' : 'STANDBY';
  const objects = connected && Array.isArray(state?.objects) ? state.objects : [];
  const health = connected ? state?.health || {} : {};
  const healthySensorsCount = Object.values(health).filter(Boolean).length;
  const totalSensorsCount = Object.keys(health).length;
  const sensorHealthText = !connected
    ? 'FAULT'
    : totalSensorsCount > 0
    ? `${healthySensorsCount}/${totalSensorsCount} OK`
    : 'FAULT';

  const components = !connected
    ? {
        camera: 'Fault',
        radar: 'Not connected',
        led_display: 'Simulated',
        mqtt: 'Not connected',
      }
    : state?.components || {
        camera: health.camera ? (isVideo ? 'Connected' : 'Simulated') : 'Fault',
        radar: state?.radar_is_mock ? (health.radar ? 'Simulated' : 'Fault') : 'Not connected',
        led_display: 'Simulated',
        mqtt: 'Not connected',
      };

  const chartData = useMemo(
    () =>
      (analytics.points || []).map((p) => ({
        time: formatTime(p.at),
        pedestrians: p.pedestrians,
        vehicles: p.vehicles,
      })),
    [analytics.points]
  );

  const approachingVehId = Array.isArray(state?.pair) && state.pair.length >= 2 ? state.pair[1] : null;

  return (
    <div className="flex min-h-screen text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-violet-500/20 bg-[#080b1c]/95 md:flex">
        <div className="flex items-center gap-3 border-b border-violet-500/20 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-900/40">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">RoadShield</div>
            <div className="text-[11px] uppercase tracking-wider text-violet-300/80">Collision Warning</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600/35 to-indigo-600/20 text-white border border-violet-400/35'
                    : 'text-slate-400 hover:bg-violet-500/10 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-violet-300' : 'text-slate-400'}`} />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-violet-500/20 p-4 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>Mode</span>
            <span className="font-mono text-violet-200">
              {!connected ? 'OFFLINE' : isVideo ? 'VIDEO' : 'SIMULATION'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Poll Rate</span>
            <span className="font-mono text-slate-300">500 ms</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-500/20 bg-[#0b0f26]/85 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <span className="flex h-3 w-3 relative">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connected ? 'animate-ping bg-emerald-400' : 'bg-purple-400'
                }`}
              />
              <span
                className={`relative inline-flex h-3 w-3 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-purple-400'
                }`}
              />
            </span>
            <span className="text-sm font-semibold text-white">
              {connected ? 'LIVE' : hasPolled ? 'BACKEND OFFLINE' : 'CONNECTING'}
            </span>
            {!isVideo && connected && (
              <span className="rounded-md border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-violet-200">
                SIMULATION
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="font-mono text-xs text-slate-300">{formatClock(clock)}</div>
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${badgeTone(
                systemStatus
              )}`}
            >
              <Activity className="h-3.5 w-3.5" />
              {systemStatus === 'Healthy' ? 'Healthy' : systemStatus}
            </div>
          </div>
        </header>

        {/* Mobile nav */}
        <div className="flex gap-2 overflow-x-auto border-b border-violet-500/20 bg-[#0a0e22] px-4 py-2 md:hidden">
          {NAV_ITEMS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                page === id ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-5 p-6">
          {/* Warning banner — shown ONLY while sign is WARN */}
          {connected && sign === 'WARN' && (
            <div className="rs-card-active-warn flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-7 w-7 shrink-0 text-red-100" />
                <div>
                  <div className="text-sm font-bold uppercase tracking-wider text-red-100">
                    Warning Active &mdash; {risk}
                  </div>
                  <div className="text-xl font-extrabold tracking-wide">
                    {state?.led_text || 'PEDESTRIAN CROSSING'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 font-mono text-sm">
                <span>
                  TTC: <strong>{state?.ttc !== null && state?.ttc !== undefined ? `${state.ttc} s` : '—'}</strong>
                </span>
                <span>
                  Vehicle: <strong>{approachingVehId !== null ? `V-${approachingVehId}` : '—'}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Backend / Pipeline fault notice (never show Healthy) */}
          {isFault && (
            <div className="flex items-center gap-3 rounded-2xl border border-purple-400/50 bg-purple-950/70 px-5 py-3.5 text-purple-100">
              <AlertTriangle className="h-5 w-5 shrink-0 text-purple-300" />
              <div className="text-sm">
                <strong className="uppercase tracking-wide">FAULT:</strong>{' '}
                {!connected
                  ? 'Backend is not responding. System status cannot be reported as Healthy.'
                  : state?.mode === 'pipeline stalled'
                  ? 'Sensor pipeline stalled (>2 s since last frame). Fail-safe FAULT active.'
                  : 'Both camera and radar are unavailable. Fail-safe FAULT active.'}
              </div>
            </div>
          )}

          {page === 'dashboard' && (
            <>
              {/* 5 Summary Cards */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rs-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
                    <span>Pedestrians</span>
                    <Users className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-white">
                    {connected && state?.pedestrians !== undefined ? state.pedestrians : '—'}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
                    <span>Vehicles</span>
                    <Car className="h-4 w-4 text-violet-400" />
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-white">
                    {connected && state?.vehicles !== undefined ? state.vehicles : '—'}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
                    <span>Current Risk</span>
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className={`mt-2 text-2xl font-extrabold tracking-wide ${riskTone(risk)}`}>
                    {risk}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
                    <span>Warning Status</span>
                    <ShieldAlert className="h-4 w-4 text-red-400" />
                  </div>
                  <div className={`mt-2 text-2xl font-extrabold tracking-wide ${signTone(sign)}`}>
                    {warningLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-400">sign: {sign}</div>
                </div>

                <div className="rs-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
                    <span>Sensor Health</span>
                    <Activity className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className={`mt-2 font-mono text-2xl font-bold ${isFault ? 'text-purple-300' : 'text-white'}`}>
                    {sensorHealthText}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {connected ? state?.mode || '—' : 'Disconnected'}
                  </div>
                </div>
              </section>

              {/* Camera Feed + Risk Gauge */}
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="rs-card rounded-2xl p-5 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-violet-300" />
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                        Live Camera Feed
                      </h2>
                      <span className="rounded border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                        {isVideo ? 'VIDEO' : 'SIMULATION'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-slate-300">
                      <span>
                        People: <strong className="text-sky-300">{connected && state?.pedestrians !== undefined ? state.pedestrians : '—'}</strong>
                      </span>
                      <span>
                        Vehicles: <strong className="text-violet-300">{connected && state?.vehicles !== undefined ? state.vehicles : '—'}</strong>
                      </span>
                    </div>
                  </div>

                  {isVideo ? (
                    <img
                      src={`/api/frame?${frameTick}`}
                      alt="RoadShield live camera feed"
                      className="max-h-[340px] w-full rounded-xl border border-violet-500/25 object-contain bg-[#090d20]"
                    />
                  ) : (
                    <SimulatedRoadCanvas
                      objects={objects}
                      pair={connected ? state?.pair : null}
                      sign={sign}
                      cameraFault={!connected || health.camera === false}
                    />
                  )}

                  {/* LED software preview strip */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/20 bg-[#080b1c] px-4 py-2.5">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400">
                      LED Display (Simulated)
                    </span>
                    <span className={`font-mono text-sm font-bold tracking-widest ${signTone(sign)}`}>
                      {connected ? state?.led_text || '(OFF)' : 'SYSTEM FAULT - SLOW DOWN'}
                    </span>
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
                    Risk Assessment
                  </h2>
                  <RiskGauge risk={risk} ttc={connected ? state?.ttc ?? null : null} pair={connected ? state?.pair ?? null : null} />
                </div>
              </section>

              {/* Traffic Analytics + Recent Events + System Status */}
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="rs-card rounded-2xl p-5 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                      Traffic Analytics (Last Hour)
                    </h2>
                    <div className="flex gap-3 font-mono text-xs text-slate-400">
                      <span>Warnings: <strong className="text-red-300">{analytics.warnings_last_hour}</strong></span>
                      <span>Cautions: <strong className="text-amber-300">{analytics.cautions_last_hour}</strong></span>
                      <span>Faults: <strong className="text-purple-300">{analytics.faults_last_hour}</strong></span>
                    </div>
                  </div>
                  <div className="h-60 w-full">
                    {chartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                          <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} minTickGap={24} />
                          <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0f132a',
                              borderColor: 'rgba(139,92,246,0.4)',
                              borderRadius: '10px',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Line type="monotone" dataKey="pedestrians" stroke="#38bdf8" strokeWidth={2} dot={false} name="Pedestrians" />
                          <Line type="monotone" dataKey="vehicles" stroke="#a78bfa" strokeWidth={2} dot={false} name="Vehicles" />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-violet-500/25 text-sm text-slate-400">
                        Waiting for SQLite analytics samples...
                      </div>
                    )}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
                    System Status
                  </h2>
                  <div className="space-y-3">
                    {[
                      { label: 'Camera', value: components.camera, icon: Camera },
                      { label: 'Radar', value: components.radar, icon: Radio },
                      { label: 'LED Display', value: components.led_display, icon: Monitor },
                      { label: 'MQTT', value: components.mqtt, icon: Wifi },
                    ].map(({ label, value, icon: Icon }) => (
                      <div
                        key={label}
                        className="flex items-center justify-between rounded-xl border border-violet-500/15 bg-slate-950/45 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 text-sm text-slate-200">
                          <Icon className="h-4 w-4 text-violet-300" />
                          <span>{label}</span>
                        </div>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone(value)}`}>
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Recent Events */}
              <section className="rs-card rounded-2xl p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                    Recent Events
                  </h2>
                  <span className="font-mono text-xs text-slate-400">
                    Warnings per day:{' '}
                    {(events.daily || []).map((d) => d.join(': ')).join(', ') || 'none'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-violet-500/20 text-xs uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-2 pr-4">Time</th>
                        <th className="py-2 pr-4">Sign</th>
                        <th className="py-2 pr-4">Risk</th>
                        <th className="py-2 pr-4">TTC (s)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-violet-500/10 font-mono text-xs">
                      {(events.recent || []).slice(0, 10).map((r, idx) => (
                        <tr key={`${r[0]}-${idx}`}>
                          <td className="py-2 pr-4 text-slate-300">{formatTime(r[0])}</td>
                          <td className={`py-2 pr-4 font-bold ${signTone(r[1])}`}>{r[1]}</td>
                          <td className={`py-2 pr-4 ${riskTone(r[2])}`}>{r[2]}</td>
                          <td className="py-2 pr-4 text-slate-300">{r[3] ?? '—'}</td>
                        </tr>
                      ))}
                      {(events.recent || []).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400">
                            No sign change events recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {page === 'analytics' && (
            <section className="rs-card rounded-2xl p-6">
              <h2 className="mb-1 text-lg font-bold text-white">Traffic Analytics (Last Hour)</h2>
              <p className="mb-5 text-xs text-slate-400">
                Real counts sampled from the running pipeline and persisted in SQLite (`events.db`).
              </p>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-red-500/25 bg-red-500/10 p-4">
                  <div className="text-xs uppercase text-red-200">Warnings (1 h)</div>
                  <div className="mt-1 font-mono text-3xl font-bold text-red-300">{analytics.warnings_last_hour}</div>
                </div>
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
                  <div className="text-xs uppercase text-amber-200">Cautions (1 h)</div>
                  <div className="mt-1 font-mono text-3xl font-bold text-amber-300">{analytics.cautions_last_hour}</div>
                </div>
                <div className="rounded-xl border border-purple-500/25 bg-purple-500/10 p-4">
                  <div className="text-xs uppercase text-purple-200">Faults (1 h)</div>
                  <div className="mt-1 font-mono text-3xl font-bold text-purple-300">{analytics.faults_last_hour}</div>
                </div>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} minTickGap={24} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f132a',
                        borderColor: 'rgba(139,92,246,0.4)',
                        borderRadius: '10px',
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="pedestrians" stroke="#38bdf8" strokeWidth={2} dot={false} name="Pedestrians" />
                    <Line type="monotone" dataKey="vehicles" stroke="#a78bfa" strokeWidth={2} dot={false} name="Vehicles" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {page === 'events' && (
            <section className="rs-card rounded-2xl p-6">
              <h2 className="mb-1 text-lg font-bold text-white">Event Logs</h2>
              <p className="mb-4 text-xs text-slate-400">
                Most recent 50 sign transitions from SQLite (`events.db`).
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-violet-500/20 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Date &amp; Time</th>
                      <th className="py-2 pr-4">Sign</th>
                      <th className="py-2 pr-4">Risk</th>
                      <th className="py-2 pr-4">TTC (s)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-500/10 font-mono text-xs">
                    {(events.recent || []).map((r, idx) => (
                      <tr key={`${r[0]}-${idx}`}>
                        <td className="py-2 pr-4 text-slate-300">{new Date(r[0] * 1000).toLocaleString()}</td>
                        <td className={`py-2 pr-4 font-bold ${signTone(r[1])}`}>{r[1]}</td>
                        <td className={`py-2 pr-4 ${riskTone(r[2])}`}>{r[2]}</td>
                        <td className="py-2 pr-4 text-slate-300">{r[3] ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {page === 'settings' && (
            <section className="rs-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">Runtime Configuration</h2>
              <p className="text-xs text-slate-400">
                Read-only view of the live backend environment. Safety rules cannot be disabled from the UI.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Pipeline Mode</div>
                  <div className="mt-1 font-mono text-white">{connected ? state?.mode : 'Disconnected'}</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Radar Source</div>
                  <div className="mt-1 font-mono text-violet-200">{connected ? state?.radar_source || '—' : 'Not connected'}</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">MQTT Status</div>
                  <div className="mt-1 font-mono text-white">{components.mqtt}</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">LED Display</div>
                  <div className="mt-1 font-mono text-white">{components.led_display}</div>
                </div>
              </div>
              <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-xs text-slate-300 space-y-1">
                <div>&bull; Warnings are automatic with no manual approval.</div>
                <div>&bull; Minimum warning hold: 3.0 seconds.</div>
                <div>&bull; Both sensors down or stale backend (&gt;2 s) always shows FAULT, never Healthy or OFF.</div>
              </div>
            </section>
          )}

          {page === 'about' && (
            <section className="rs-card rounded-2xl p-6 space-y-3 text-sm text-slate-300">
              <h2 className="text-lg font-bold text-white">About RoadShield</h2>
              <p>
                RoadShield is an AI pedestrian-vehicle collision warning prototype built with FastAPI,
                SQLite, MQTT, YOLOv8 + ByteTrack (for video mode), and a React + Vite + Tailwind CSS dashboard.
              </p>
              <p className="text-slate-400">
                All metrics displayed in this dashboard come directly from backend endpoints
                (<code className="text-violet-200">/api/state</code>,{' '}
                <code className="text-violet-200">/api/events</code>,{' '}
                <code className="text-violet-200">/api/analytics</code>,{' '}
                <code className="text-violet-200">/api/frame</code>).
                Radar and LED display are shown honestly as <strong>Simulated</strong> or{' '}
                <strong>Not connected</strong> unless real hardware is connected.
              </p>
              <p className="text-xs text-slate-400">
                Team: Roshni, Easwari Engineering College, Chennai.
              </p>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
