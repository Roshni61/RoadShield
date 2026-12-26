import React from 'react';

const ROAD_W = 7;
const X_MIN = -4;
const X_MAX = 11;
const Y_MIN = -10;
const Y_MAX = 65;

export default function RoadMapPanel({ objects = [], pair = null, sign = 'OFF', connected = false }) {
  const w = 360;
  const h = 230;
  const mapX = (x) => 22 + ((x - X_MIN) / (X_MAX - X_MIN)) * (w - 44);
  const mapY = (y) => h - 22 - ((y - Y_MIN) / (Y_MAX - Y_MIN)) * (h - 44);
  const pairSet = new Set(pair || []);

  const crossYTop = mapY(2);
  const crossYBot = mapY(-2);
  const zoneFill =
    sign === 'WARN'
      ? 'rgba(239, 68, 68, 0.32)'
      : sign === 'CAUTION'
      ? 'rgba(245, 158, 11, 0.25)'
      : sign === 'FAULT'
      ? 'rgba(168, 85, 247, 0.28)'
      : 'rgba(139, 92, 246, 0.16)';

  const pObj = pair?.length === 2 ? objects.find((o) => o.id === pair[0]) : null;
  const vObj = pair?.length === 2 ? objects.find((o) => o.id === pair[1]) : null;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-auto w-full rounded-xl border border-violet-500/25 bg-[#090d20]"
        role="img"
        aria-label="Schematic crossing map (not GPS)"
      >
        {/* Background grid */}
        {[0, 15, 30, 45, 60].map((d) => (
          <g key={d}>
            <line
              x1={mapX(X_MIN)}
              y1={mapY(d)}
              x2={mapX(X_MAX)}
              y2={mapY(d)}
              stroke="rgba(148,163,184,0.12)"
              strokeDasharray="3 4"
            />
            <text x="4" y={mapY(d) + 3} fill="#94a3b8" fontSize="9" fontFamily="monospace">
              {d}m
            </text>
          </g>
        ))}

        {/* Road corridor */}
        <rect
          x={mapX(0)}
          y={10}
          width={mapX(ROAD_W) - mapX(0)}
          height={h - 20}
          fill="#1a1f3f"
          stroke="rgba(167,139,250,0.45)"
          strokeWidth="1.5"
        />

        {/* Center dashed line */}
        <line
          x1={mapX(ROAD_W / 2)}
          y1={10}
          x2={mapX(ROAD_W / 2)}
          y2={h - 10}
          stroke="rgba(226,232,240,0.28)"
          strokeDasharray="6 6"
        />

        {/* Crossing risk zone */}
        <rect
          x={mapX(0)}
          y={crossYTop}
          width={mapX(ROAD_W) - mapX(0)}
          height={Math.max(8, crossYBot - crossYTop)}
          fill={zoneFill}
          stroke={sign === 'WARN' ? '#ef4444' : '#8b5cf6'}
          strokeWidth="1.2"
        />
        <text
          x={mapX(ROAD_W) + 6}
          y={(crossYTop + crossYBot) / 2 + 3}
          fill="#cbd5e1"
          fontSize="9"
          fontFamily="sans-serif"
        >
          Risk Zone
        </text>

        {/* Active risk link */}
        {connected && pObj && vObj && (
          <line
            x1={mapX(pObj.x)}
            y1={mapY(pObj.y)}
            x2={mapX(vObj.x)}
            y2={mapY(vObj.y)}
            stroke="#f87171"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        )}

        {/* Tracked entities */}
        {connected &&
          objects
            .filter((o) => o.y >= Y_MIN - 2 && o.y <= Y_MAX + 2)
            .map((o) => {
              const cx = mapX(o.x);
              const cy = mapY(o.y);
              const isPed = o.kind === 'person';
              const isRisk = pairSet.has(o.id);
              const fill = isRisk ? '#ef4444' : isPed ? '#38bdf8' : '#a78bfa';
              const lbl = `${isPed ? 'P' : 'V'}#${o.id}`;
              return (
                <g key={o.id}>
                  <circle cx={cx} cy={cy} r={isRisk ? 6.5 : 5} fill={fill} stroke="#090d20" strokeWidth="1.5" />
                  <text x={cx + 8} y={cy + 3} fill="#f1f5f9" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                    {lbl}
                  </text>
                </g>
              );
            })}

        {!connected && (
          <text x={w / 2} y={h / 2} textAnchor="middle" fill="#d8b4fe" fontSize="12" fontWeight="700">
            BACKEND OFFLINE — NO POSITION DATA
          </text>
        )}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>Schematic crossing layout (not GPS)</span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> P# Pedestrian
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-violet-400" /> V# Vehicle
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500" /> Risk Pair
          </span>
        </span>
      </div>
    </div>
  );
}
