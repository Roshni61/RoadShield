import React from 'react';

const LEVEL_META = {
  LOW: { angle: -67.5, color: '#22c55e', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  MEDIUM: { angle: -22.5, color: '#eab308', badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/35' },
  HIGH: { angle: 22.5, color: '#f97316', badge: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  CRITICAL: { angle: 67.5, color: '#ef4444', badge: 'bg-red-500/20 text-red-300 border-red-500/45 shadow-[0_0_16px_rgba(239,68,68,0.28)]' },
  UNKNOWN: { angle: 0, color: '#a855f7', badge: 'bg-purple-500/20 text-purple-200 border-purple-500/40' },
};

export default function RiskGauge({
  risk = 'UNKNOWN',
  ttc = null,
  pair = null,
  crossingPedestrians = null,
}) {
  const meta = LEVEL_META[risk] || LEVEL_META.UNKNOWN;
  const vehicleId = Array.isArray(pair) && pair.length >= 2 ? pair[1] : null;
  const pedId = Array.isArray(pair) && pair.length >= 2 ? pair[0] : null;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 260 150" className="w-full max-w-[260px]" role="img" aria-label={`Risk level ${risk}`}>
        {/* 4 discrete level arcs — no collision percentage */}
        <path d="M 30 130 A 100 100 0 0 1 65 53" fill="none" stroke="#22c55e" strokeWidth="18" strokeOpacity={risk === 'LOW' ? 1 : 0.22} />
        <path d="M 69 49 A 100 100 0 0 1 128 30" fill="none" stroke="#eab308" strokeWidth="18" strokeOpacity={risk === 'MEDIUM' ? 1 : 0.22} />
        <path d="M 132 30 A 100 100 0 0 1 191 49" fill="none" stroke="#f97316" strokeWidth="18" strokeOpacity={risk === 'HIGH' ? 1 : 0.22} />
        <path d="M 195 53 A 100 100 0 0 1 230 130" fill="none" stroke="#ef4444" strokeWidth="18" strokeOpacity={risk === 'CRITICAL' ? 1 : 0.22} />

        <g transform={`translate(130 130) rotate(${meta.angle})`}>
          <line x1="0" y1="0" x2="0" y2="-78" stroke={meta.color} strokeWidth="4" strokeLinecap="round" />
          <circle cx="0" cy="0" r="8" fill="#1e2245" stroke={meta.color} strokeWidth="3" />
        </g>

        <text x="16" y="146" fill="#86efac" fontSize="9" fontWeight="700">LOW</text>
        <text x="72" y="21" fill="#fde047" fontSize="9" fontWeight="700">MED</text>
        <text x="159" y="21" fill="#fdba74" fontSize="9" fontWeight="700">HIGH</text>
        <text x="208" y="146" fill="#fca5a5" fontSize="9" fontWeight="700">CRIT</text>
      </svg>

      <div className={`mt-1 rounded-full border px-4 py-1 text-sm font-extrabold tracking-widest ${meta.badge}`}>
        {risk}
      </div>

      <div className="mt-4 grid w-full grid-cols-1 gap-2.5 text-sm sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
        <div className="rounded-xl border border-violet-500/20 bg-slate-950/55 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">TTC</div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {ttc !== null && ttc !== undefined ? `${ttc} s` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-violet-500/20 bg-slate-950/55 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Approaching</div>
          <div className="mt-1 font-mono text-base font-bold text-violet-200">
            {vehicleId !== null ? `V#${vehicleId}` : '—'}
          </div>
          {pedId !== null && (
            <div className="text-[10px] text-slate-400">vs P#{pedId}</div>
          )}
        </div>
        <div className="rounded-xl border border-violet-500/20 bg-slate-950/55 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Crossing Peds</div>
          <div className="mt-1 font-mono text-base font-bold text-sky-300">
            {crossingPedestrians !== null && crossingPedestrians !== undefined ? crossingPedestrians : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}
