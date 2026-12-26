import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Minus, Plus, RefreshCw } from 'lucide-react';
import { MAP_CONFIG } from '../config/mapConfig.js';

const RISK_COLORS = {
  LOW: '#22c55e',
  MEDIUM: '#eab308',
  HIGH: '#f97316',
  CRITICAL: '#ef4444',
  UNKNOWN: '#a855f7',
};

function SchematicFallback({ objects = [], pair = null, sign = 'OFF', connected = false, onRetry }) {
  const w = 360;
  const h = 190;
  const mapX = (x) => 26 + ((x + 4) / 15) * (w - 52);
  const mapY = (y) => h - 18 - ((y + 10) / 75) * (h - 36);
  const pairSet = new Set(pair || []);
  const zoneColor =
    sign === 'WARN' ? 'rgba(239,68,68,0.32)' : sign === 'CAUTION' ? 'rgba(245,158,11,0.26)' : 'rgba(139,92,246,0.18)';

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-full w-full rounded-xl border border-violet-500/20 bg-[#0b1024]"
        role="img"
        aria-label="Schematic crossing fallback (map tiles unavailable)"
      >
        <rect x={mapX(0)} y={8} width={mapX(7) - mapX(0)} height={h - 16} fill="#1d2240" stroke="rgba(167,139,250,0.4)" />
        <line x1={mapX(3.5)} y1={8} x2={mapX(3.5)} y2={h - 8} stroke="rgba(226,232,240,0.25)" strokeDasharray="5 5" />
        <rect x={mapX(0)} y={mapY(2)} width={mapX(7) - mapX(0)} height={Math.max(8, mapY(-2) - mapY(2))} fill={zoneColor} stroke={sign === 'WARN' ? '#ef4444' : '#8b5cf6'} />
        <text x={mapX(7) + 8} y={(mapY(2) + mapY(-2)) / 2 + 3} fill="#cbd5e1" fontSize="9.5">
          Crossing
        </text>
        {connected &&
          objects
            .filter((o) => o.y >= -10 && o.y <= 65)
            .map((o) => {
              const cx = mapX(o.x);
              const cy = mapY(o.y);
              const isPed = o.kind === 'person';
              const isRisk = pairSet.has(o.id);
              return (
                <g key={o.id}>
                  <circle cx={cx} cy={cy} r={isRisk ? 6 : 4.5} fill={isRisk ? '#ef4444' : isPed ? '#38bdf8' : '#a78bfa'} />
                  <text x={cx + 7} y={cy + 3} fill="#f1f5f9" fontSize="9" fontWeight="600">
                    {isPed ? `P#${o.id}` : `V#${o.id}`}
                  </text>
                </g>
              );
            })}
        {!connected && (
          <text x={w / 2} y={h / 2} textAnchor="middle" fill="#d8b4fe" fontSize="11" fontWeight="700">
            BACKEND OFFLINE
          </text>
        )}
      </svg>
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 rounded-lg bg-[#090d20]/85 px-2.5 py-1 text-[10px] text-slate-300">
        <span>Schematic fallback (OSM tiles unavailable)</span>
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded bg-violet-600/40 px-1.5 py-0.5 text-[10px] font-medium text-violet-100 hover:bg-violet-600/65"
        >
          <RefreshCw className="h-2.5 w-2.5" /> Retry
        </button>
      </div>
    </div>
  );
}

export default function RoadMapPanel({
  objects = [],
  pair = null,
  sign = 'OFF',
  risk = 'LOW',
  connected = false,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const pulseRef = useRef(null);
  const markerRef = useRef(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const color = RISK_COLORS[risk] || RISK_COLORS.UNKNOWN;

  useEffect(() => {
    if (tilesFailed || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: [MAP_CONFIG.lat, MAP_CONFIG.lng],
      zoom: MAP_CONFIG.zoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      zoomControl: false,
      attributionControl: true,
    });

    let errCount = 0;
    const tileLayer = L.tileLayer(MAP_CONFIG.tileUrl, {
      attribution: MAP_CONFIG.attribution,
      maxZoom: MAP_CONFIG.maxZoom,
    });

    tileLayer.on('tileerror', () => {
      errCount += 1;
      if (errCount >= 2) setTilesFailed(true);
    });
    tileLayer.addTo(map);

    // Pulsing risk zone SVG icon anchored at the crossing
    const pulseIcon = L.divIcon({
      className: '',
      iconSize: [96, 96],
      iconAnchor: [48, 48],
      html: `<svg width="96" height="96" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r="30" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2" class="rs-risk-pulse" />
        <circle cx="48" cy="48" r="18" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="1.5" />
      </svg>`,
    });
    pulseRef.current = L.marker([MAP_CONFIG.lat, MAP_CONFIG.lng], {
      icon: pulseIcon,
      interactive: false,
    }).addTo(map);

    // Crisp crossing pin marker
    const pinIcon = L.divIcon({
      className: '',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      html: `<div style="width:20px;height:20px;border-radius:999px;background:${color};border:3px solid #0b0e20;box-shadow:0 0 12px ${color};"></div>`,
    });
    markerRef.current = L.marker([MAP_CONFIG.lat, MAP_CONFIG.lng], { icon: pinIcon })
      .bindTooltip(`${MAP_CONFIG.name}`, { direction: 'top', offset: [0, -10] })
      .addTo(map);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      pulseRef.current = null;
      markerRef.current = null;
    };
  }, [tilesFailed, retryKey]);

  // Update risk colour without tearing down map tiles
  useEffect(() => {
    if (!pulseRef.current || !markerRef.current) return;
    pulseRef.current.setIcon(
      L.divIcon({
        className: '',
        iconSize: [96, 96],
        iconAnchor: [48, 48],
        html: `<svg width="96" height="96" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r="30" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2" class="rs-risk-pulse" />
          <circle cx="48" cy="48" r="18" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="1.5" />
        </svg>`,
      })
    );
    markerRef.current.setIcon(
      L.divIcon({
        className: '',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        html: `<div style="width:20px;height:20px;border-radius:999px;background:${color};border:3px solid #0b0e20;box-shadow:0 0 12px ${color};"></div>`,
      })
    );
  }, [color]);

  const zoomIn = () => mapRef.current?.zoomIn();
  const zoomOut = () => mapRef.current?.zoomOut();

  if (tilesFailed) {
    return (
      <SchematicFallback
        objects={objects}
        pair={pair}
        sign={sign}
        connected={connected}
        onRetry={() => {
          setTilesFailed(false);
          setRetryKey((k) => k + 1);
        }}
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-violet-500/20">
      <div ref={containerRef} className="rs-leaflet-map h-full w-full min-h-[175px]" />

      {/* Demo location badge */}
      <div className="pointer-events-none absolute left-2.5 top-2.5 z-[400] flex items-center gap-1.5 rounded-md border border-violet-400/35 bg-[#090d20]/88 px-2 py-0.5 text-[10px] font-semibold text-violet-200 backdrop-blur">
        <span>{MAP_CONFIG.label}</span>
        <span className="text-slate-400">·</span>
        <span className="tabular-nums text-slate-300">
          {MAP_CONFIG.lat.toFixed(4)}, {MAP_CONFIG.lng.toFixed(4)}
        </span>
      </div>

      {/* Custom zoom controls */}
      <div className="absolute right-2.5 top-2.5 z-[400] flex flex-col overflow-hidden rounded-lg border border-violet-400/30 bg-[#090d20]/90">
        <button
          onClick={zoomIn}
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center text-slate-200 hover:bg-violet-600/35"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <div className="h-px bg-violet-500/25" />
        <button
          onClick={zoomOut}
          aria-label="Zoom out"
          className="flex h-7 w-7 items-center justify-center text-slate-200 hover:bg-violet-600/35"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
