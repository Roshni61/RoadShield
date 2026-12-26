import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  Car,
  CheckCircle2,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  MapPin,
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
import { MAP_CONFIG } from './config/mapConfig.js';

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
    return 'bg-violet-500/15 text-violet-200 border-violet-500/30';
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

function formatShortTime(unixSec) {
  return new Date(unixSec * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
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

  const health = connected ? state?.health || {} : {};
  const cameraFault = !connected || health.camera === false;
  const isFault = !connected || state?.sign === 'FAULT';
  const sign = !connected ? 'FAULT' : state?.sign || 'FAULT';
  const risk = !connected ? 'UNKNOWN' : state?.risk || 'UNKNOWN';
  const isVideo = Boolean(connected && state?.mode?.startsWith('video'));
  const objects = connected && !cameraFault && Array.isArray(state?.objects) ? state.objects : [];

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
    sign === 'WARN' ? 'ACTIVE' : sign === 'CAUTION' ? 'CAUTION' : sign === 'FAULT' ? 'FAULT' : 'STANDBY';

  // During a camera fault, Pedestrians and Vehicles show "-"
  const displayedPedestrians = cameraFault ? '-' : (state?.pedestrians ?? '-');
  const displayedVehicles = cameraFault ? '-' : (state?.vehicles ?? '-');
  const crossingPedestrians = cameraFault
    ? null
    : typeof state?.crossing_pedestrians === 'number'
    ? state.crossing_pedestrians
    : objects.filter((o) => o.kind === 'person' && Math.abs(o.y) <= 2 && o.x >= 0 && o.x <= 7).length;

  const approachingVehId = Array.isArray(state?.pair) && state.pair.length >= 2 ? state.pair[1] : null;

  // During a camera fault (or system FAULT), emit null so Recharts shows a gap instead of zero
  const chartData = useMemo(
    () =>
      (analytics.points || []).map((p) => {
        const isGap =
          p.sign === 'FAULT' ||
          (p.sign === 'CAUTION' && p.pedestrians === 0 && p.vehicles === 0);
        return {
          time: formatShortTime(p.at),
          pedestrians: isGap ? null : p.pedestrians,
          vehicles: isGap ? null : p.vehicles,
        };
      }),
    [analytics.points]
  );

  const componentRows = [
    { label: 'Camera', value: components.camera, icon: Camera, detail: isVideo ? 'Live video source' : 'Simulated generator' },
    { label: 'Radar', value: components.radar, icon: Radio, detail: connected ? state?.radar_source || 'No real radar' : 'Backend offline' },
    { label: 'LED Display', value: components.led_display, icon: Monitor, detail: 'Software text mapping (no physical display selected)' },
    { label: 'MQTT', value: components.mqtt, icon: Wifi, detail: 'Mosquitto broker / ESP32 heartbeat link' },
  ];

  return (
    <div className={`flex min-h-screen text-slate-100 ${page === 'dashboard' ? 'lg:h-screen lg:overflow-hidden' : ''}`}>
      {/* Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-violet-500/20 bg-[#080b1c]/95 p-3.5 md:flex">
        <div className="flex items-center gap-2.5 border-b border-violet-500/18 px-1.5 pb-4 pt-0.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-700 shadow-md shadow-violet-950/60">
            <Shield className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-bold tracking-tight text-white">RoadShield</div>
            <div className="truncate text-[10px] font-medium uppercase tracking-wider text-violet-300/80">
              AI Collision Guard
            </div>
          </div>
        </div>

        <nav className="mt-3 flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                  active
                    ? 'border border-violet-400/35 bg-violet-600/25 text-white'
                    : 'border border-transparent text-slate-400 hover:bg-violet-500/10 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-violet-300' : 'text-slate-400'}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3">
          <RobotGraphic />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Bar */}
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-violet-500/18 bg-[#0b0f26]/90 px-4 lg:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connected ? 'animate-ping bg-emerald-400' : 'bg-purple-400'
                }`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-purple-400'
                }`}
              />
            </span>
            <span className="truncate text-xs font-bold tracking-wide text-white">
              {connected ? 'LIVE' : hasPolled ? 'BACKEND OFFLINE' : 'CONNECTING'}
            </span>
            {!isVideo && connected && (
              <span className="rounded border border-violet-400/35 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-200">
                SIMULATION
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden tabular-nums text-xs text-slate-300 sm:inline">{formatClock(clock)}</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${badgeTone(
                systemStatus
              )}`}
            >
              <Activity className="h-3 w-3" />
              {systemStatus}
            </span>
          </div>
        </header>

        {/* Mobile navigation */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-violet-500/18 bg-[#0a0e22] px-3 py-1.5 md:hidden">
          {NAV_ITEMS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
                page === id ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {page === 'dashboard' && (
          <main className="flex flex-1 flex-col gap-3 p-3.5 lg:min-h-0 lg:overflow-hidden lg:p-4">
            {/* Row 1: 4 Compact KPI Cards */}
            <section className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rs-card flex items-center justify-between rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Pedestrians</div>
                  <div className="mt-0.5 tabular-nums text-2xl font-bold text-white">{displayedPedestrians}</div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <Users className="h-5 w-5" />
                </div>
              </div>

              <div className="rs-card flex items-center justify-between rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Vehicles</div>
                  <div className="mt-0.5 tabular-nums text-2xl font-bold text-white">{displayedVehicles}</div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                  <Car className="h-5 w-5" />
                </div>
              </div>

              <div className="rs-card flex items-center justify-between rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Current Risk</div>
                  <div className={`mt-0.5 text-xl font-bold tracking-wide ${riskTone(risk)}`}>{risk}</div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>

              <div className="rs-card flex items-center justify-between rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Warning Status</div>
                  <div className={`mt-0.5 flex items-baseline gap-2 text-xl font-bold tracking-wide ${signTone(sign)}`}>
                    <span>{warningLabel}</span>
                    <span className="text-[10px] font-medium text-slate-400">({sign})</span>
                  </div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
              </div>
            </section>

            {/* Row 2: Live View + Risk Assessment (with fixed-height Slow Down slot inside!) */}
            <section className="grid grid-cols-1 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-3">
              {/* Live View */}
              <div className="rs-card flex flex-col rounded-xl p-3.5 lg:col-span-2 lg:min-h-0">
                <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-violet-300" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Live View</h2>
                    <span className="rounded border border-violet-400/35 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-200">
                      {isVideo ? 'VIDEO' : 'SIMULATION'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums text-[11px] text-slate-300">
                    <span>Pedestrians: <strong className="text-sky-300">{displayedPedestrians}</strong></span>
                    <span>Vehicles: <strong className="text-violet-300">{displayedVehicles}</strong></span>
                  </div>
                </div>

                <div className="min-h-[240px] flex-1 overflow-hidden">
                  {isVideo ? (
                    <img
                      src={`/api/frame?${frameTick}`}
                      alt="RoadShield Live View"
                      className="h-full w-full rounded-xl border border-violet-500/20 bg-[#0c1022] object-contain"
                    />
                  ) : (
                    <SimulatedRoadCanvas
                      objects={objects}
                      pair={connected ? state?.pair : null}
                      sign={sign}
                      cameraFault={cameraFault}
                    />
                  )}
                </div>

                <div className="mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg border border-violet-500/15 bg-[#090d20] px-3 py-1.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    LED Sign (Simulated)
                  </span>
                  <span className={`text-xs font-bold tracking-widest ${signTone(sign)}`}>
                    {connected ? state?.led_text || '(OFF)' : 'SYSTEM FAULT - SLOW DOWN'}
                  </span>
                </div>
              </div>

              {/* Risk Assessment + fixed-height Slow Down slot so the page NEVER jumps */}
              <div className="rs-card flex flex-col justify-between rounded-xl p-3.5 lg:min-h-0">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Risk Assessment</h2>
                    <span className="text-[10px] text-slate-400">
                      {approachingVehId !== null ? `Focus V#${approachingVehId}` : 'Monitoring'}
                    </span>
                  </div>
                  <RiskGauge
                    risk={risk}
                    ttc={connected ? state?.ttc ?? null : null}
                    pair={connected ? state?.pair ?? null : null}
                    crossingPedestrians={crossingPedestrians}
                  />
                </div>

                {/* Fixed-height status/warning banner slot under Risk Assessment */}
                <div className="mt-2.5 h-[58px] shrink-0">
                  {connected && sign === 'WARN' ? (
                    <div className="rs-slow-banner flex h-full items-center justify-between gap-2 rounded-xl px-3.5 text-white">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ShieldAlert className="h-5 w-5 shrink-0 text-red-100" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-extrabold leading-tight">Slow Down!</div>
                          <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-red-100/90">
                            {risk} · {state?.led_text || 'PEDESTRIAN CROSSING'}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 tabular-nums text-xs font-bold">
                        {state?.ttc !== null && state?.ttc !== undefined ? `${state.ttc} s` : '—'}
                      </div>
                    </div>
                  ) : sign === 'CAUTION' ? (
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3.5 text-amber-200">
                      <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-300" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">CAUTION — Sensor Degraded</div>
                        <div className="truncate text-[10px] text-amber-200/80">
                          {cameraFault ? 'Camera unavailable · SLOW DOWN' : state?.led_text || 'SLOW DOWN'}
                        </div>
                      </div>
                    </div>
                  ) : isFault ? (
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-purple-400/45 bg-purple-950/75 px-3.5 text-purple-100">
                      <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-purple-300" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">FAULT — Fail-Safe Active</div>
                        <div className="truncate text-[10px] text-purple-200/80">
                          {!connected ? 'Backend offline' : state?.mode || 'Both sensors unavailable'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-3.5 text-emerald-200/90">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">No Active Warning</div>
                        <div className="truncate text-[10px] text-slate-400">
                          Sign OFF · Automatic monitoring active
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Row 3: Trends + Recent Events (latest 4) + Road Map */}
            <section className="grid shrink-0 grid-cols-1 gap-3 lg:h-[228px] lg:grid-cols-3">
              {/* Traffic Trends */}
              <div className="rs-card flex flex-col rounded-xl p-3.5 lg:min-h-0">
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Trends (30m)
                  </h2>
                  <div className="flex gap-2.5 tabular-nums text-[10px] text-slate-400">
                    <span>W: <strong className="text-red-300">{analytics.warnings_last_30m}</strong></span>
                    <span>C: <strong className="text-amber-300">{analytics.cautions_last_30m}</strong></span>
                    <span>F: <strong className="text-purple-300">{analytics.faults_last_30m}</strong></span>
                  </div>
                </div>
                <div className="min-h-[165px] flex-1">
                  {chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 4, right: 10, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} minTickGap={42} />
                        <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f132a',
                            borderColor: 'rgba(139,92,246,0.4)',
                            borderRadius: '8px',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '2px' }} />
                        <Line
                          type="monotone"
                          dataKey="pedestrians"
                          stroke="#38bdf8"
                          strokeWidth={3}
                          dot={false}
                          connectNulls={false}
                          isAnimationActive={false}
                          name="Pedestrians"
                        />
                        <Line
                          type="monotone"
                          dataKey="vehicles"
                          stroke="#c084fc"
                          strokeWidth={2.2}
                          strokeDasharray="6 4"
                          dot={false}
                          connectNulls={false}
                          isAnimationActive={false}
                          name="Vehicles"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-violet-500/20 text-xs text-slate-400">
                      Waiting for analytics samples...
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Events (latest 4) */}
              <div className="rs-card flex flex-col rounded-xl p-3.5 lg:min-h-0">
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Recent Events
                  </h2>
                  <button
                    onClick={() => setPage('events')}
                    className="text-[10px] font-medium text-violet-300 hover:text-violet-200"
                  >
                    View all
                  </button>
                </div>
                <div className="flex-1 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-violet-500/18 text-[10px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-1.5 pr-2 font-medium">Time</th>
                        <th className="py-1.5 pr-2 font-medium">Sign</th>
                        <th className="py-1.5 pr-2 font-medium">Risk</th>
                        <th className="py-1.5 text-right font-medium">TTC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-violet-500/10 tabular-nums">
                      {(events.recent || []).slice(0, 4).map((r, idx) => (
                        <tr key={`${r[0]}-${idx}`}>
                          <td className="py-2 pr-2 text-slate-300">{formatTime(r[0])}</td>
                          <td className={`py-2 pr-2 font-bold ${signTone(r[1])}`}>{r[1]}</td>
                          <td className={`py-2 pr-2 font-medium ${riskTone(r[2])}`}>{r[2]}</td>
                          <td className="py-2 text-right text-slate-300">
                            {r[3] !== null && r[3] !== undefined ? `${r[3]} s` : '—'}
                          </td>
                        </tr>
                      ))}
                      {(events.recent || []).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-400">
                            No events recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-1 shrink-0 text-[10px] text-slate-400">
                  Daily warnings: {(events.daily || []).slice(0, 2).map((d) => d.join(': ')).join(' · ') || 'none'}
                </div>
              </div>

              {/* Road Map (Leaflet + OSM, Chennai Demo location, schematic fallback) */}
              <div className="rs-card flex flex-col rounded-xl p-3.5 lg:min-h-0">
                <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-violet-300" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Road Map</h2>
                  </div>
                  <span className="truncate text-[10px] text-slate-400">{MAP_CONFIG.label} · Chennai</span>
                </div>
                <div className="min-h-[165px] flex-1">
                  <RoadMapPanel
                    objects={objects}
                    pair={connected ? state?.pair : null}
                    sign={sign}
                    risk={risk}
                    connected={connected}
                  />
                </div>
              </div>
            </section>
          </main>
        )}

        {page !== 'dashboard' && (
          <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-4 p-5">
            {page === 'analytics' && (
              <>
                <div className="rs-card rounded-2xl p-5">
                  <h2 className="text-base font-bold text-white">Live Analytics (Last 30 Minutes)</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Real counts persisted in SQLite. Gaps indicate camera fault / unavailable frames (never plotted as zero).
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5">
                      <div className="text-[11px] uppercase text-red-200">Warnings (30m)</div>
                      <div className="mt-1 tabular-nums text-2xl font-bold text-red-300">{analytics.warnings_last_30m}</div>
                    </div>
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                      <div className="text-[11px] uppercase text-amber-200">Cautions (30m)</div>
                      <div className="mt-1 tabular-nums text-2xl font-bold text-amber-300">{analytics.cautions_last_30m}</div>
                    </div>
                    <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-3.5">
                      <div className="text-[11px] uppercase text-purple-200">Faults (30m)</div>
                      <div className="mt-1 tabular-nums text-2xl font-bold text-purple-300">{analytics.faults_last_30m}</div>
                    </div>
                  </div>
                  <div className="mt-4 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} minTickGap={36} />
                        <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f132a', borderColor: 'rgba(139,92,246,0.4)', borderRadius: '8px' }} />
                        <Legend />
                        <Line type="monotone" dataKey="pedestrians" stroke="#38bdf8" strokeWidth={3} dot={false} connectNulls={false} isAnimationActive={false} name="Pedestrians" />
                        <Line type="monotone" dataKey="vehicles" stroke="#c084fc" strokeWidth={2.2} strokeDasharray="6 4" dot={false} connectNulls={false} isAnimationActive={false} name="Vehicles" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rs-card rounded-2xl p-5">
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-200">Live Tracked Road Users</h3>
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
                      <tbody className="divide-y divide-violet-500/10 tabular-nums text-xs">
                        {objects.map((o) => (
                          <tr key={o.id}>
                            <td className="py-2 pr-4 font-semibold text-violet-200">{o.kind === 'person' ? `P#${o.id}` : `V#${o.id}`}</td>
                            <td className="py-2 pr-4 text-slate-200">{o.kind}</td>
                            <td className="py-2 pr-4 text-slate-300">{o.y.toFixed(1)}</td>
                            <td className="py-2 pr-4 text-slate-300">{(Math.hypot(o.vx, o.vy) * 3.6).toFixed(0)}</td>
                          </tr>
                        ))}
                        {objects.length === 0 && (
                          <tr>
                            <td colSpan={4} className="py-4 text-center text-slate-400">
                              {cameraFault ? 'Camera fault — no trusted detections.' : 'No tracked objects reported.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {page === 'events' && (
              <div className="rs-card rounded-2xl p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">Event Logs</h2>
                    <p className="text-xs text-slate-400">Latest 50 sign transitions from SQLite (events.db).</p>
                  </div>
                  <div className="tabular-nums text-xs text-violet-200">
                    Daily warnings: {(events.daily || []).map((d) => d.join(': ')).join(' · ') || 'none'}
                  </div>
                </div>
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
                    <tbody className="divide-y divide-violet-500/10 tabular-nums text-xs">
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
              </div>
            )}

            {page === 'health' && (
              <div className="rs-card space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">System Health</h2>
                    <p className="text-xs text-slate-400">
                      Honest live status. Simulated or disconnected components never read as All Systems Operational.
                    </p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${badgeTone(systemStatus)}`}>
                    {systemStatus}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {componentRows.map(({ label, value, icon: Icon, detail }) => (
                    <div key={label} className="rounded-xl border border-violet-500/18 bg-slate-950/50 p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-semibold text-white">
                          <Icon className="h-4 w-4 text-violet-300" />
                          <span>{label}</span>
                        </div>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone(value)}`}>
                          {value}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">{detail}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-violet-500/18 bg-slate-950/45 p-4 text-xs text-slate-300 space-y-1">
                  <div className="font-semibold uppercase tracking-wider text-violet-200">Engine Health Flags</div>
                  <div>camera: {connected ? String(health.camera) : 'false (offline)'}</div>
                  <div>radar: {connected ? String(health.radar) : 'false (offline)'}</div>
                  <div>warning_device: {connected ? String(health.warning_device) : 'false (offline)'}</div>
                </div>
              </div>
            )}

            {page === 'settings' && (
              <div className="rs-card space-y-4 rounded-2xl p-5">
                <h2 className="text-base font-bold text-white">Settings &amp; Safety Rules</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-violet-500/18 bg-slate-950/50 p-3.5 text-sm">
                    <div className="text-[11px] uppercase text-slate-400">Pipeline Mode</div>
                    <div className="mt-1 font-medium text-white">{connected ? state?.mode : 'Disconnected'}</div>
                  </div>
                  <div className="rounded-xl border border-violet-500/18 bg-slate-950/50 p-3.5 text-sm">
                    <div className="text-[11px] uppercase text-slate-400">Map Demo Location</div>
                    <div className="mt-1 tabular-nums text-white">
                      {MAP_CONFIG.lat}, {MAP_CONFIG.lng} ({MAP_CONFIG.label})
                    </div>
                  </div>
                  <div className="rounded-xl border border-violet-500/18 bg-slate-950/50 p-3.5 text-sm">
                    <div className="text-[11px] uppercase text-slate-400">Analytics Window</div>
                    <div className="mt-1 text-white">{analytics.window_minutes ?? 30} minutes (SQLite)</div>
                  </div>
                  <div className="rounded-xl border border-violet-500/18 bg-slate-950/50 p-3.5 text-sm">
                    <div className="text-[11px] uppercase text-slate-400">Radar Source</div>
                    <div className="mt-1 text-violet-200">{connected ? state?.radar_source || '—' : 'Not connected'}</div>
                  </div>
                </div>
                <div className="rounded-xl border border-violet-500/18 bg-slate-950/45 p-4 text-xs text-slate-300 space-y-1">
                  <div>• Warnings are automatic with no manual approval.</div>
                  <div>• Minimum warning hold: 3.0 seconds.</div>
                  <div>• Stale frames (&gt;2 s) or backend disconnect always show FAULT.</div>
                  <div>• Map coordinates are configured in dashboard/src/config/mapConfig.js.</div>
                </div>
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
