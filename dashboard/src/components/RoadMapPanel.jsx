import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Minus, Plus, RefreshCw } from 'lucide-react';
import { MAP_CONFIG } from '../config/mapConfig.js';

function markerColor(cam) {
  if (cam.sign === 'WARN') return '#ef4444';
  if (cam.sign === 'FAULT') return '#a855f7';
  if (cam.sign === 'CAUTION') return '#f59e0b';
  if (cam.risk === 'CRITICAL') return '#ef4444';
  if (cam.risk === 'HIGH') return '#f97316';
  if (cam.risk === 'MEDIUM') return '#eab308';
  return '#22c55e';
}

function makeMarkerIcon(cam, isSelected) {
  const color = markerColor(cam);
  const pulse = cam.sign === 'WARN' || cam.risk === 'CRITICAL' || cam.risk === 'HIGH';
  const ring = isSelected ? '#ffffff' : '#0b0e20';
  const size = isSelected ? 18 : 14;
  return L.divIcon({
    className: '',
    iconSize: [54, 54],
    iconAnchor: [27, 27],
    html: `<svg width="54" height="54" viewBox="0 0 54 54" style="cursor:pointer;">
      ${pulse ? `<circle cx="27" cy="27" r="18" fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="2" class="rs-risk-pulse" />` : ''}
      ${isSelected ? `<circle cx="27" cy="27" r="13" fill="none" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="3 2" />` : ''}
      <circle cx="27" cy="27" r="${size / 2}" fill="${color}" stroke="${ring}" stroke-width="2.5" />
    </svg>`,
  });
}

function SchematicFallback({ cameras = [], selectedId, onSelect, connected = false, onRetry }) {
  const lats = cameras.map((c) => c.location?.lat ?? MAP_CONFIG.lat);
  const lngs = cameras.map((c) => c.location?.lng ?? MAP_CONFIG.lng);
  const minLat = Math.min(...lats, MAP_CONFIG.lat - 0.02);
  const maxLat = Math.max(...lats, MAP_CONFIG.lat + 0.02);
  const minLng = Math.min(...lngs, MAP_CONFIG.lng - 0.02);
  const maxLng = Math.max(...lngs, MAP_CONFIG.lng + 0.02);
  const w = 360;
  const h = 180;
  const sx = (lng) => 36 + ((lng - minLng) / Math.max(0.001, maxLng - minLng)) * (w - 72);
  const sy = (lat) => h - 28 - ((lat - minLat) / Math.max(0.001, maxLat - minLat)) * (h - 56);

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-full w-full rounded-xl border border-violet-500/20 bg-[#0b1024]"
        role="img"
        aria-label="Schematic multi-camera crossing map fallback"
      >
        <path d={`M 20 ${h * 0.65} Q ${w * 0.45} ${h * 0.45} ${w - 20} ${h * 0.2}`} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="10" />
        <path d={`M ${w * 0.3} 14 L ${w * 0.72} ${h - 14}`} fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="8" />
        {cameras.map((cam) => {
          const cx = sx(cam.location?.lng ?? MAP_CONFIG.lng);
          const cy = sy(cam.location?.lat ?? MAP_CONFIG.lat);
          const color = markerColor(cam);
          const isSel = cam.id === selectedId;
          return (
            <g
              key={cam.id}
              onClick={() => onSelect?.(cam.id)}
              style={{ cursor: 'pointer' }}
            >
              {cam.sign === 'WARN' && (
                <circle cx={cx} cy={cy} r="15" fill={color} fillOpacity="0.24" stroke={color} strokeWidth="1.5" className="rs-risk-pulse" />
              )}
              <circle cx={cx} cy={cy} r={isSel ? 8 : 6} fill={color} stroke={isSel ? '#ffffff' : '#090d20'} strokeWidth="2" />
              <text x={cx + 10} y={cy + 3} fill="#f1f5f9" fontSize="9.5" fontWeight={isSel ? '700' : '500'}>
                {cam.id.toUpperCase()}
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
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 rounded-lg bg-[#090d20]/88 px-2.5 py-1 text-[10px] text-slate-300">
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
  cameras = [],
  selectedId,
  onSelect,
  connected = false,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());
  const fittedRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [tilesFailed, setTilesFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (tilesFailed || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: [MAP_CONFIG.lat, MAP_CONFIG.lng],
      zoom: 12,
      minZoom: 10,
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

    mapRef.current = map;
    fittedRef.current = false;
    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
  }, [tilesFailed, retryKey]);

  // Sync all 4 camera markers live without recreating map; clear markers when disconnected
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!connected || cameras.length === 0) {
      for (const marker of markersRef.current.values()) {
        map.removeLayer(marker);
      }
      markersRef.current.clear();
      return;
    }

    const activeIds = new Set(cameras.map((c) => c.id));
    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        map.removeLayer(marker);
        markersRef.current.delete(id);
      }
    }

    const coords = [];
    for (const cam of cameras) {
      const lat = cam.location?.lat ?? MAP_CONFIG.lat;
      const lng = cam.location?.lng ?? MAP_CONFIG.lng;
      coords.push([lat, lng]);
      const isSel = cam.id === selectedId;
      const tip = `${cam.name} · ${cam.sign} · ${cam.risk}`;
      let marker = markersRef.current.get(cam.id);
      if (!marker) {
        marker = L.marker([lat, lng], { icon: makeMarkerIcon(cam, isSel) })
          .bindTooltip(tip, { direction: 'top', offset: [0, -10] })
          .on('click', () => onSelectRef.current?.(cam.id))
          .addTo(map);
        markersRef.current.set(cam.id, marker);
      } else {
        marker.setLatLng([lat, lng]);
        marker.setIcon(makeMarkerIcon(cam, isSel));
        marker.setTooltipContent(tip);
      }
      marker.setZIndexOffset(isSel ? 500 : cam.sign === 'WARN' ? 300 : 100);
    }

    if (!fittedRef.current && coords.length > 0) {
      map.fitBounds(coords, { padding: [24, 24], maxZoom: 13 });
      fittedRef.current = true;
    }
  }, [cameras, selectedId, connected]);

  const zoomIn = () => mapRef.current?.zoomIn();
  const zoomOut = () => mapRef.current?.zoomOut();

  if (tilesFailed) {
    return (
      <SchematicFallback
        cameras={cameras}
        selectedId={selectedId}
        onSelect={onSelect}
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
      <div ref={containerRef} className="rs-leaflet-map h-full w-full min-h-[160px]" />

      <div className="pointer-events-none absolute left-2.5 top-2.5 z-[400] flex items-center gap-1.5 rounded-md border border-violet-400/35 bg-[#090d20]/88 px-2 py-0.5 text-[10px] font-semibold text-violet-200 backdrop-blur">
        <span>{MAP_CONFIG.label}</span>
        <span className="text-slate-400">·</span>
        <span className="text-slate-300">{cameras.length || 4} crossings</span>
      </div>

      <div className="absolute right-2.5 top-2.5 z-[400] flex flex-col overflow-hidden rounded-lg border border-violet-400/30 bg-[#090d20]/90">
        <button
          onClick={zoomIn}
          aria-label="Zoom in"
          className="flex h-6 w-6 items-center justify-center text-slate-200 hover:bg-violet-600/35"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <div className="h-px bg-violet-500/25" />
        <button
          onClick={zoomOut}
          aria-label="Zoom out"
          className="flex h-6 w-6 items-center justify-center text-slate-200 hover:bg-violet-600/35"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
