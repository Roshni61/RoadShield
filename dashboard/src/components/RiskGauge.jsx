import React from 'react';

const LEVEL_META = {
  LOW: { angle: -67.5, color: '#22c55e', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  MEDIUM: { angle: -22.5, color: '#eab308', badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30' },
  HIGH: { angle: 22.5, color: '#f97316', badge: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
  CRITICAL: { angle: 67.5, color: '#ef4444', badge: 'bg-red-500/20 text-red-300 border-red-500/40' },
  UNKNOWN: { angle: 0, color: '#a855f7', badge: 'bg-purple-500/20 text-purple-200 border-purple-500/40' },
};

export default function RiskGauge({ risk = 'UNKNOWN', ttc = null, pair = null }) {
  const meta = LEVEL_META[risk] || LEVEL_META.UNKNOWN;
  const vehicleId = Array.isArray(pair) && pair.length >= 2 ? pair[1] : null;
  const pedId = Array.isArray(pair) && pair.length >= 2 ? pair[0] : null;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 260 150" className="w-full max-w-[270px]" role="img" aria-label={`Risk level ${risk}`}>
        {/* 4 discrete level arcs (no percentage!) */}
        <path d="M 30 130 A 100 100 0 0 1 65 53" fill="none" stroke="#22c55e" strokeWidth="18" strokeOpacity={risk === 'LOW' ? 1 : 0.25} />
        <path d="M 69 49 A 100 100 0 0 1 128 30" fill="none" stroke="#eab308" strokeWidth="18" strokeOpacity={risk === 'MEDIUM' ? 1 : 0.25} />
        <path d="M 132 30 A 100 100 0 0 1 191 49" fill="none" stroke="#f97316" strokeWidth="18" strokeOpacity={risk === 'HIGH' ? 1 : 0.25} />
        <path d="M 195 53 A 100 100 0 0 1 230 130" fill="none" stroke="#ef4444" strokeWidth="18" strokeOpacity={risk === 'CRITICAL' ? 1 : 0.25} />

        {/* Needle */}
        <g transform={`translate(130 130) rotate(${meta.angle})`}>
          <line x1="0" y1="0" x2="0" y2="-78" stroke={meta.color} strokeWidth="4" strokeLinecap="round" />
          <circle cx="0" cy="0" r="8" fill="#1e2245" stroke={meta.color} strokeWidth="3" />
        </g>

        <text x="18" y="146" fill="#86efac" fontSize="9" fontWeight="600">LOW</text>
        <text x="72" y="22" fill="#fde047" fontSize="9" fontWeight="600">MED</text>
        <text x="160" y="22" fill="#fdba74" fontSize="9" fontWeight="600">HIGH</text>
        <text x="210" y="146" fill="#fca5a5" fontSize="9" fontWeight="600">CRIT</text>
      </svg>

      <div className={`mt-1 rounded-full border px-4 py-1 text-sm font-bold tracking-wider ${meta.badge}`}>
        {risk}
      </div>

      <div className="mt-4 grid w-full grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-violet-500/20 bg-slate-950/50 p-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">TTC</div>
          <div className="mt-1 font-mono text-lg font-semibold text-white">
            {ttc !== null && ttc !== undefined ? `${ttc} s` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-violet-500/20 bg-slate-950/50 p-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">Approaching Vehicle</div>
          <div className="mt-1 font-mono text-lg font-semibold text-violet-200">
            {vehicleId !== null ? `V-${vehicleId}` : '—'}
          </div>
          {pedId !== null && (
            <div className="text-[11px] text-slate-400">Paired with P-{pedId}</div>
          )}
        </div>
      </div>
    </div>
  );
}
