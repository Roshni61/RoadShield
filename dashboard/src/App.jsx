import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  Car,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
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
import RoadMapPanel from './components/RoadMapPanel.jsx';
import RobotGraphic from './components/RobotGraphic.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analytics', label: 'Live Analytics', icon: BarChart3 },
  { id: 'events', label: 'Event Logs', icon: ListChecks },
  { id: 'health', label: 'System Health', icon: HeartPulse },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function badgeTone(status) {
  const s = (status || '').toLowerCase();
  if (s === 'all systems operational' || s === 'connected' || s === 'ok') {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (s === 'simulated' || s === 'simulation / partial') {
    return 'bg-violet-500/15 text-violet-200 border-violet-500/35';
  }
  if (s.includes('broker connected') || s === 'degraded' || s === 'caution') {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  }
  if (s === 'warn' || s === 'active') {
    return 'bg-red-500/20 text-red-300 border-red-500/45';
  }
  return 'bg-purple-500/20 text-purple-200 border-purple-400/45';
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
    window_s: 1800,
    window_minutes: 30,
    points: [],
    warnings_last_30m: 0,
    cautions_last_30m: 0,
    faults_last_30m: 0,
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
  const objects = connected && Array.isArray(state?.objects) ? state.objects : [];
  const health = connected ? state?.health || {} : {};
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

  // Never display "All Systems Operational" when anything is faulty, simulated, or not connected
  const allRealConnected =
    connected &&
    !isFault &&
    sign !== 'CAUTION' &&
    Object.values(components).every((v) => v === 'Connected');
  const systemStatus = !connected
    ? 'FAULT'
    : sign === 'FAULT'
    ? 'FAULT'
    : sign === 'WARN'
    ? 'WARN'
    : sign === 'CAUTION'
    ? 'DEGRADED'
    : allRealConnected
    ? 'All Systems Operational'
    : 'Simulation / Partial';

  const warningLabel =
    sign === 'WARN'
      ? 'ACTIVE'
      : sign === 'CAUTION'
      ? 'CAUTION'
      : sign === 'FAULT'
      ? 'FAULT'
      : 'STANDBY';

  const crossingPedestrians = !connected
    ? null
    : typeof state?.crossing_pedestrians === 'number'
    ? state.crossing_pedestrians
    : objects.filter((o) => o.kind === 'person' && Math.abs(o.y) <= 2 && o.x >= 0 && o.x <= 7).length;

  const approachingVehId = Array.isArray(state?.pair) && state.pair.length >= 2 ? state.pair[1] : null;

  const chartData = useMemo(
    () =>
      (analytics.points || []).map((p) => ({
        time: formatTime(p.at),
        pedestrians: p.pedestrians,
        vehicles: p.vehicles,
      })),
    [analytics.points]
  );

  const componentRows = [
    { label: 'Camera', value: components.camera, icon: Camera, detail: isVideo ? 'Live video source' : 'Simulated generator' },
    { label: 'Radar', value: components.radar, icon: Radio, detail: connected ? state?.radar_source || 'No real radar' : 'Backend offline' },
    { label: 'LED Display', value: components.led_display, icon: Monitor, detail: 'Software text mapping (no display hardware selected)' },
    { label: 'MQTT', value: components.mqtt, icon: Wifi, detail: 'Mosquitto broker / ESP32 heartbeat link' },
  ];

  return (
    <div className="flex min-h-screen text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-violet-500/25 bg-[#070a1b]/95 p-4 md:flex">
        <div className="flex items-center gap-3 px-2 pb-5 pt-1 border-b border-violet-500/20">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700 shadow-[0_0_22px_rgba(139,92,246,0.45)]">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-white">RoadShield</div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-violet-300/80">
              AI Collision Guard
            </div>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'border border-violet-400/45 bg-gradient-to-r from-violet-600/35 to-indigo-600/20 text-white shadow-[0_0_16px_rgba(139,92,246,0.2)]'
                    : 'border border-transparent text-slate-400 hover:bg-violet-500/10 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-violet-300' : 'text-slate-400'}`} />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="mt-4">
          <RobotGraphic />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-500/20 bg-[#0b0f26]/85 px-6 py-3.5 backdrop-blur">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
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
              <span className="rounded-md border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-violet-200">
                SIMULATION
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="font-mono text-xs text-slate-300">{formatClock(clock)}</div>
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${badgeTone(
                systemStatus
              )}`}
            >
              <Activity className="h-3.5 w-3.5" />
              {systemStatus}
            </div>
          </div>
        </header>

        {/* Mobile navigation */}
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

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-6">
          {/* "Slow Down!" banner — shown ONLY while sign is WARN */}
          {connected && sign === 'WARN' && (
            <div className="rs-card-active-warn flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-4 text-white">
              <div className="flex items-center gap-3.5">
                <ShieldAlert className="h-8 w-8 shrink-0 text-red-100" />
                <div>
                  <div className="text-xl font-black tracking-wide">Slow Down!</div>
                  <div className="text-xs font-bold uppercase tracking-widest text-red-100/90">
                    Warning Active &middot; {risk} &middot; {state?.led_text || 'PEDESTRIAN CROSSING'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono text-sm">
                <span>
                  TTC: <strong>{state?.ttc !== null && state?.ttc !== undefined ? `${state.ttc} s` : '—'}</strong>
                </span>
                <span>
                  Vehicle: <strong>{approachingVehId !== null ? `V#${approachingVehId}` : '—'}</strong>
                </span>
                <span>
                  Crossing Peds: <strong>{crossingPedestrians ?? '—'}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Fail-safe FAULT banner */}
          {isFault && (
            <div className="flex items-center gap-3 rounded-2xl border border-purple-400/50 bg-purple-950/75 px-5 py-3.5 text-purple-100 shadow-[0_0_24px_rgba(168,85,247,0.22)]">
              <AlertTriangle className="h-5 w-5 shrink-0 text-purple-300" />
              <div className="text-sm">
                <strong className="uppercase tracking-wider">FAULT:</strong>{' '}
                {!connected
                  ? 'Backend is not responding. Never showing All Systems Operational.'
                  : state?.mode === 'pipeline stalled'
                  ? 'Sensor pipeline stalled (>2 s since last frame). Fail-safe FAULT active.'
                  : 'Both camera and radar are down. Fail-safe FAULT active.'}
              </div>
            </div>
          )}

          {page === 'dashboard' && (
            <>
              {/* 4 Required KPI Cards */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rs-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <span>Pedestrians</span>
                    <Users className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 font-mono text-3xl font-extrabold text-white">
                    {connected && state?.pedestrians !== undefined ? state.pedestrians : '—'}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Crossing zone: {crossingPedestrians ?? '—'}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <span>Vehicles</span>
                    <Car className="h-4 w-4 text-violet-400" />
                  </div>
                  <div className="mt-2 font-mono text-3xl font-extrabold text-white">
                    {connected && state?.vehicles !== undefined ? state.vehicles : '—'}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Approaching: {approachingVehId !== null ? `V#${approachingVehId}` : '—'}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <span>Current Risk</span>
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className={`mt-2 text-2xl font-black tracking-widest ${riskTone(risk)}`}>
                    {risk}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    TTC: {connected && state?.ttc !== null && state?.ttc !== undefined ? `${state.ttc} s` : '—'}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <span>Warning Status</span>
                    <ShieldAlert className="h-4 w-4 text-red-400" />
                  </div>
                  <div className={`mt-2 text-2xl font-black tracking-widest ${signTone(sign)}`}>
                    {warningLabel}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    sign: {sign}
                  </div>
                </div>
              </section>

              {/* Live View + Risk Assessment */}
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="rs-card rounded-2xl p-5 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-violet-300" />
                      <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                        Live View
                      </h2>
                      <span className="rounded border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-violet-200">
                        {isVideo ? 'VIDEO' : 'SIMULATION'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-slate-300">
                      <span>Peds: <strong className="text-sky-300">{connected && state?.pedestrians !== undefined ? state.pedestrians : '—'}</strong></span>
                      <span>Vehs: <strong className="text-violet-300">{connected && state?.vehicles !== undefined ? state.vehicles : '—'}</strong></span>
                    </div>
                  </div>

                  {isVideo ? (
                    <img
                      src={`/api/frame?${frameTick}`}
                      alt="RoadShield Live View"
                      className="max-h-[330px] w-full rounded-xl border border-violet-500/25 bg-[#090d20] object-contain"
                    />
                  ) : (
                    <SimulatedRoadCanvas
                      objects={objects}
                      pair={connected ? state?.pair : null}
                      sign={sign}
                      cameraFault={!connected || health.camera === false}
                    />
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/20 bg-[#080b1c] px-4 py-2.5">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400">
                      LED Sign (Simulated)
                    </span>
                    <span className={`font-mono text-sm font-bold tracking-widest ${signTone(sign)}`}>
                      {connected ? state?.led_text || '(OFF)' : 'SYSTEM FAULT - SLOW DOWN'}
                    </span>
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-200">
                    Risk Assessment
                  </h2>
                  <RiskGauge
                    risk={risk}
                    ttc={connected ? state?.ttc ?? null : null}
                    pair={connected ? state?.pair ?? null : null}
                    crossingPedestrians={crossingPedestrians}
                  />
                </div>
              </section>

              {/* Traffic Trends (30m) + Road Map */}
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="rs-card rounded-2xl p-5 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                      Traffic Trends (Last 30 Minutes)
                    </h2>
                    <div className="flex gap-3 font-mono text-xs text-slate-400">
                      <span>Warn: <strong className="text-red-300">{analytics.warnings_last_30m}</strong></span>
                      <span>Caution: <strong className="text-amber-300">{analytics.cautions_last_30m}</strong></span>
                      <span>Fault: <strong className="text-purple-300">{analytics.faults_last_30m}</strong></span>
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
                          <Line type="monotone" dataKey="pedestrians" stroke="#38bdf8" strokeWidth={2.2} dot={false} name="Pedestrians" />
                          <Line type="monotone" dataKey="vehicles" stroke="#a78bfa" strokeWidth={2.2} dot={false} name="Vehicles" />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-violet-500/25 text-sm text-slate-400">
                        Waiting for SQLite traffic samples...
                      </div>
                    )}
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <MapIcon className="h-4 w-4 text-violet-300" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                      Road Map
                    </h2>
                  </div>
                  <RoadMapPanel
                    objects={objects}
                    pair={connected ? state?.pair : null}
                    sign={sign}
                    connected={connected}
                  />
                </div>
              </section>

              {/* Recent Events */}
              <section className="rs-card rounded-2xl p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                    Recent Events
                  </h2>
                  <span className="font-mono text-xs text-slate-400">
                    Daily warnings: {(events.daily || []).map((d) => d.join(': ')).join(', ') || 'none'}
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
                      {(events.recent || []).slice(0, 8).map((r, idx) => (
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
                            No events recorded yet.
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
            <section className="space-y-5">
              <div className="rs-card rounded-2xl p-6">
                <h2 className="text-lg font-bold text-white">Live Analytics (Last 30 Minutes)</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Real SQLite-backed counts sampled from the active backend pipeline (`events.db`).
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
                    <div className="text-xs uppercase text-red-200">Warnings (30m)</div>
                    <div className="mt-1 font-mono text-3xl font-bold text-red-300">{analytics.warnings_last_30m}</div>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                    <div className="text-xs uppercase text-amber-200">Cautions (30m)</div>
                    <div className="mt-1 font-mono text-3xl font-bold text-amber-300">{analytics.cautions_last_30m}</div>
                  </div>
                  <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
                    <div className="text-xs uppercase text-purple-200">Faults (30m)</div>
                    <div className="mt-1 font-mono text-3xl font-bold text-purple-300">{analytics.faults_last_30m}</div>
                  </div>
                </div>
                <div className="mt-5 h-72 w-full">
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
                      <Line type="monotone" dataKey="pedestrians" stroke="#38bdf8" strokeWidth={2.2} dot={false} name="Pedestrians" />
                      <Line type="monotone" dataKey="vehicles" stroke="#a78bfa" strokeWidth={2.2} dot={false} name="Vehicles" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rs-card rounded-2xl p-6">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-200">
                  Live Tracked Road Users
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-violet-500/20 text-xs uppercase text-slate-400">
                      <tr>
                        <th className="py-2 pr-4">ID</th>
                        <th className="py-2 pr-4">Type</th>
                        <th className="py-2 pr-4">Distance (m)</th>
                        <th className="py-2 pr-4">Speed (km/h)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-violet-500/10 font-mono text-xs">
                      {objects.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2 pr-4 text-violet-200">{o.kind === 'person' ? `P#${o.id}` : `V#${o.id}`}</td>
                          <td className="py-2 pr-4 text-slate-200">{o.kind}</td>
                          <td className="py-2 pr-4 text-slate-300">{o.y.toFixed(1)}</td>
                          <td className="py-2 pr-4 text-slate-300">{(Math.hypot(o.vx, o.vy) * 3.6).toFixed(0)}</td>
                        </tr>
                      ))}
                      {objects.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400">
                            No tracked objects reported.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {page === 'events' && (
            <section className="rs-card rounded-2xl p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">Event Logs</h2>
                  <p className="text-xs text-slate-400">Latest 50 sign transitions from SQLite (`events.db`).</p>
                </div>
                <div className="font-mono text-xs text-violet-200">
                  Daily warnings: {(events.daily || []).map((d) => d.join(': ')).join(', ') || 'none'}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-violet-500/20 text-xs uppercase text-slate-400">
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

          {page === 'health' && (
            <section className="rs-card rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">System Health</h2>
                  <p className="text-xs text-slate-400">
                    Honest live hardware and software status. Simulated or disconnected components never read as operational.
                  </p>
                </div>
                <span className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${badgeTone(systemStatus)}`}>
                  {systemStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {componentRows.map(({ label, value, icon: Icon, detail }) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-violet-500/20 bg-slate-950/50 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                        <Icon className="h-4 w-4 text-violet-300" />
                        <span>{label}</span>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone(value)}`}>
                        {value}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{detail}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-xs text-slate-300 space-y-1.5">
                <div className="font-semibold uppercase tracking-wider text-violet-200">Engine Health Flags</div>
                <div>camera: <span className="font-mono">{connected ? String(health.camera) : 'false (offline)'}</span></div>
                <div>radar: <span className="font-mono">{connected ? String(health.radar) : 'false (offline)'}</span></div>
                <div>warning_device: <span className="font-mono">{connected ? String(health.warning_device) : 'false (offline)'}</span></div>
              </div>
            </section>
          )}

          {page === 'settings' && (
            <section className="rs-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">Settings &amp; Safety Rules</h2>
              <p className="text-xs text-slate-400">
                Read-only view of the live backend environment. Fail-safe warning rules cannot be disabled from the UI.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/50 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Pipeline Mode</div>
                  <div className="mt-1 font-mono text-white">{connected ? state?.mode : 'Disconnected'}</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/50 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Analytics Window</div>
                  <div className="mt-1 font-mono text-white">{analytics.window_minutes ?? 30} minutes (SQLite)</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/50 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Polling Interval</div>
                  <div className="mt-1 font-mono text-white">500 ms</div>
                </div>
                <div className="rounded-xl border border-violet-500/20 bg-slate-950/50 p-4 text-sm">
                  <div className="text-xs uppercase text-slate-400">Radar Source</div>
                  <div className="mt-1 font-mono text-violet-200">{connected ? state?.radar_source || '—' : 'Not connected'}</div>
                </div>
              </div>
              <div className="rounded-xl border border-violet-500/20 bg-slate-950/45 p-4 text-xs text-slate-300 space-y-1">
                <div>&bull; Warnings are automatic with no manual approval.</div>
                <div>&bull; Minimum warning hold: 3.0 seconds.</div>
                <div>&bull; Stale frames (&gt;2 s) or backend disconnect always show FAULT.</div>
                <div>&bull; Road Map is a schematic crossing view, not GPS.</div>
                <div className="pt-2 text-slate-400">Team: Roshni, Easwari Engineering College, Chennai.</div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
