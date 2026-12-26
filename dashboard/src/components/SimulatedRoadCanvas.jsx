import React, { useEffect, useRef } from 'react';

const ROAD_W = 7;
const Y_MIN = -8;
const Y_MAX = 65;

export default function SimulatedRoadCanvas({ objects = [], pair = null, sign = 'OFF', cameraFault = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // Background navy slate
    ctx.fillStyle = '#090d20';
    ctx.fillRect(0, 0, w, h);

    // Coordinate mapping: x in [-4, 11] across canvas, y in [Y_MIN, Y_MAX] vertically (crossing near bottom)
    const xMin = -4.5;
    const xMax = 11.5;
    const mapX = (x) => ((x - xMin) / (xMax - xMin)) * w;
    const mapY = (y) => h - 30 - ((y - Y_MIN) / (Y_MAX - Y_MIN)) * (h - 56);

    // Sidewalks
    ctx.fillStyle = '#151936';
    ctx.fillRect(0, 0, mapX(0), h);
    ctx.fillRect(mapX(ROAD_W), 0, w - mapX(ROAD_W), h);

    // Road asphalt
    ctx.fillStyle = '#1b2042';
    ctx.fillRect(mapX(0), 0, mapX(ROAD_W) - mapX(0), h);

    // Road edges
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mapX(0), 0);
    ctx.lineTo(mapX(0), h);
    ctx.moveTo(mapX(ROAD_W), 0);
    ctx.lineTo(mapX(ROAD_W), h);
    ctx.stroke();

    // Dashed center lane line
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mapX(ROAD_W / 2), 0);
    ctx.lineTo(mapX(ROAD_W / 2), h);
    ctx.stroke();
    ctx.restore();

    // Distance markers (metres before crossing)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const d of [0, 15, 30, 45, 60]) {
      const py = mapY(d);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapX(0), py);
      ctx.lineTo(mapX(ROAD_W), py);
      ctx.stroke();
      ctx.fillText(`${d}m`, 8, py + 4);
    }

    // Zebra crossing zone around y = 0 (ZONE = +-2m)
    const crossTop = mapY(2);
    const crossBot = mapY(-2);
    ctx.fillStyle = sign === 'WARN' ? 'rgba(239, 68, 68, 0.18)' : 'rgba(139, 92, 246, 0.12)';
    ctx.fillRect(mapX(0), crossTop, mapX(ROAD_W) - mapX(0), crossBot - crossTop);

    const stripes = 7;
    const stripeW = (mapX(ROAD_W) - mapX(0)) / (stripes * 2 - 1);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    for (let i = 0; i < stripes; i++) {
      ctx.fillRect(mapX(0) + i * stripeW * 2, crossTop + 2, stripeW, Math.max(4, crossBot - crossTop - 4));
    }

    if (cameraFault) {
      ctx.fillStyle = 'rgba(88, 28, 135, 0.52)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f3e8ff';
      ctx.font = 'bold 18px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAMERA SIGNAL FAULT', w / 2, h / 2 - 6);
      ctx.font = '13px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = '#ddd6fe';
      ctx.fillText('No trusted frames — fail-safe active', w / 2, h / 2 + 18);
      ctx.textAlign = 'start';
      return;
    }

    // Highlight active risk pair link
    const pairSet = new Set(pair || []);
    if (pair && pair.length === 2) {
      const pObj = objects.find((o) => o.id === pair[0]);
      const vObj = objects.find((o) => o.id === pair[1]);
      if (pObj && vObj) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mapX(pObj.x), mapY(pObj.y));
        ctx.lineTo(mapX(vObj.x), mapY(vObj.y));
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw tracked objects with bounding boxes & tracking IDs
    for (const o of objects) {
      if (o.y < Y_MIN - 5 || o.y > Y_MAX + 5) continue;
      const px = mapX(o.x);
      const py = mapY(o.y);
      const isRisk = pairSet.has(o.id);
      const isPed = o.kind === 'person';
      const bw = isPed ? 22 : o.kind === 'motorcycle' || o.kind === 'bicycle' ? 22 : 34;
      const bh = isPed ? 22 : o.kind === 'motorcycle' || o.kind === 'bicycle' ? 32 : 44;

      const stroke = isRisk ? '#ef4444' : isPed ? '#38bdf8' : '#a78bfa';
      const fill = isRisk
        ? 'rgba(239, 68, 68, 0.25)'
        : isPed
        ? 'rgba(56, 189, 248, 0.22)'
        : 'rgba(167, 139, 250, 0.22)';

      ctx.fillStyle = fill;
      ctx.fillRect(px - bw / 2, py - bh / 2, bw, bh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isRisk ? 2.5 : 1.75;
      ctx.strokeRect(px - bw / 2, py - bh / 2, bw, bh);

      const kmh = Math.round(Math.hypot(o.vx, o.vy) * 3.6);
      const label = `${isPed ? 'P' : 'V'}-${o.id} ${o.kind}`;
      const sub = `${o.y.toFixed(1)}m · ${kmh} km/h`;

      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 10;
      const lx = Math.min(Math.max(4, px + bw / 2 + 4), w - tw - 4);
      const ly = Math.min(Math.max(16, py - bh / 2), h - 30);

      ctx.fillStyle = 'rgba(9, 13, 32, 0.88)';
      ctx.fillRect(lx, ly - 10, tw, 28);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly - 10, tw, 28);

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, lx + 5, ly + 2);
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(sub, lx + 5, ly + 14);
    }
  }, [objects, pair, sign, cameraFault]);

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={320}
      className="h-auto w-full rounded-xl border border-violet-500/25 bg-[#090d20]"
    />
  );
}
