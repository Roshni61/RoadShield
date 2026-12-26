import React from 'react';

const LEVEL_META = {
  LOW: { angle: -67.5, color: '#22c55e', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  MEDIUM: { angle: -22.5, color: '#eab308', badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/35' },
  HIGH: { angle: 22.5, color: '#f97316', badge: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  CRITICAL: { angle: 67.5, color: '#ef4444', badge: 'bg-red-500/20 text-red-300 border-red-500/45' },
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
      <svg viewBox="0 0 280 150" className="w-full max-w-[260px]" role="img" aria-label={`Risk level ${risk}`}>
        {/* 4 discrete risk level arcs — no percentage */}
        <path d="M 42 128 A 98 98 0 0 1 76 54" fill="none" stroke="#22c55e" strokeWidth="16" strokeOpacity={risk === 'LOW' ? 1 : 0.22} />
        <path d="M 80 50 A 98 98 0 0 1 138 30" fill="none" stroke="#eab308" strokeWidth="16" strokeOpacity={risk === 'MEDIUM' ? 1 : 0.22} />
        <path d="M 142 30 A 98 98 0 0 1 200 50" fill="none" stroke="#f97316" strokeWidth="16" strokeOpacity={risk === 'HIGH' ? 1 : 0.22} />
        <path d="M 204 54 A 98 98 0 0 1 238 128" fill="none" stroke="#ef4444" strokeWidth="16" strokeOpacity={risk === 'CRITICAL' ? 1 : 0.22} />

        <g transform={`translate(140 128) rotate(${meta.angle})`}>
          <line x1="0" y1="0" x2="0" y2="-74" stroke={meta.color} strokeWidth="3.8" strokeLinecap="round" />
          <circle cx="0" cy="0" r="7.5" fill="#181c3a" stroke={meta.color} strokeWidth="2.8" />
        </g>

        {/* Well-spaced labels with zero overlap */}
        <text x="12" y="132" fill="#86efac" fontSize="9.5" fontWeight="700">LOW</text>
        <text x="72" y="20" fill="#fde047" fontSize="9.5" fontWeight="700" textAnchor="middle">MEDIUM</text>
        <text x="208" y="20" fill="#fdba74" fontSize="9.5" fontWeight="700" textAnchor="middle">HIGH</text>
        <text x="245" y="132" fill="#fca5a5" fontSize="9.5" fontWeight="700">CRIT</text>
      </svg>

      <div className={`mt-0.5 rounded-full border px-3.5 py-0.5 text-xs font-bold tracking-widest ${meta.badge}`}>
        {risk}
      </div>

      <div className="mt-3 grid w-full grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-violet-500/20 bg-slate-950/55 px-2 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">TTC</div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-white">
            {ttc !== null && ttc !== undefined ? `${ttc} s` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-violet-500/20 bg-slate-950/55 px-2 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Vehicle</div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-violet-200">
            {vehicleId !== null ? `V#${vehicleId}` : '—'}
          </div>
          {pedId !== null && <div className="text-[9px] text-slate-400">vs P#{pedId}</div>}
        </div>
        <div className="rounded-lg border border-violet-500/20 bg-slate-950/55 px-2 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Crossing</div>
          <div className="mt-0.5 tabular-nums text-sm font-bold text-sky-300">
            {crossingPedestrians !== null && crossingPedestrians !== undefined ? crossingPedestrians : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}
