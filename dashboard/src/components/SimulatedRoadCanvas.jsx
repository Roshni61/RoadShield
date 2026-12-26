import React, { useEffect, useRef } from 'react';

const ROAD_W = 7;
const Y_MIN = -8;
const Y_MAX = 65;

function createAsphaltPattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const tctx = tile.getContext('2d');
  tctx.fillStyle = '#24293d';
  tctx.fillRect(0, 0, 96, 96);

  // Deterministic subtle grain so there is no flicker across frames
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 650; i++) {
    const x = Math.floor(rand() * 96);
    const y = Math.floor(rand() * 96);
    const light = rand() > 0.5;
    const alpha = 0.04 + rand() * 0.08;
    tctx.fillStyle = light ? `rgba(203,213,225,${alpha})` : `rgba(5,7,16,${alpha * 1.4})`;
    tctx.fillRect(x, y, 2, 2);
  }
  return ctx.createPattern(tile, 'repeat');
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawPersonIcon(ctx, px, py, color, isRisk, phase) {
  ctx.save();
  ctx.translate(px, py);
  const swing = Math.sin(phase * 6) * 2.5;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs (stride)
  ctx.strokeStyle = isRisk ? '#fecaca' : '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 2);
  ctx.lineTo(-3 - swing * 0.4, 8);
  ctx.moveTo(3, 2);
  ctx.lineTo(3 + swing * 0.4, 8);
  ctx.stroke();

  // Shoulders / torso
  ctx.fillStyle = color;
  ctx.strokeStyle = isRisk ? '#fef2f2' : '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(0, -1, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawMotorcycleIcon(ctx, px, py, heading, color, isRisk) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(heading);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  drawRoundedRect(ctx, -6, -15, 16, 34, 6);
  ctx.fill();

  // Tires
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -3, -17, 6, 10, 2);
  ctx.fill();
  drawRoundedRect(ctx, -3, 7, 6, 10, 2);
  ctx.fill();

  // Body fairing
  ctx.fillStyle = color;
  ctx.strokeStyle = isRisk ? '#fecaca' : '#1e1b4b';
  ctx.lineWidth = 1.3;
  drawRoundedRect(ctx, -5, -13, 10, 25, 4);
  ctx.fill();
  ctx.stroke();

  // Handlebars
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(10, -7);
  ctx.stroke();

  // Rider shoulders & helmet
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(0, 1, 7, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Headlight beam (subtle)
  ctx.fillStyle = 'rgba(253,224,71,0.22)';
  ctx.beginPath();
  ctx.moveTo(-3, -17);
  ctx.lineTo(-10, -34);
  ctx.lineTo(10, -34);
  ctx.lineTo(3, -17);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawCarIcon(ctx, px, py, heading, kind, color, isRisk) {
  const isLarge = kind === 'bus' || kind === 'truck';
  const cw = isLarge ? 32 : 26;
  const ch = isLarge ? 62 : 46;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(heading);

  // Headlight glow (front is -y)
  ctx.fillStyle = 'rgba(254,240,138,0.16)';
  ctx.beginPath();
  ctx.moveTo(-cw / 2 + 3, -ch / 2);
  ctx.lineTo(-cw / 2 - 8, -ch / 2 - 28);
  ctx.lineTo(cw / 2 + 8, -ch / 2 - 28);
  ctx.lineTo(cw / 2 - 3, -ch / 2);
  ctx.closePath();
  ctx.fill();

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  drawRoundedRect(ctx, -cw / 2 + 3, -ch / 2 + 4, cw, ch, 7);
  ctx.fill();

  // Side mirrors
  ctx.fillStyle = color;
  ctx.fillRect(-cw / 2 - 3, -ch / 2 + 12, 4, 5);
  ctx.fillRect(cw / 2 - 1, -ch / 2 + 12, 4, 5);

  // Chassis
  ctx.fillStyle = color;
  ctx.strokeStyle = isRisk ? '#fecaca' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = isRisk ? 2 : 1.2;
  drawRoundedRect(ctx, -cw / 2, -ch / 2, cw, ch, 7);
  ctx.fill();
  ctx.stroke();

  // Windshield & rear glass
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  drawRoundedRect(ctx, -cw / 2 + 3.5, -ch / 2 + 9, cw - 7, isLarge ? 10 : 11, 3);
  ctx.fill();
  if (!isLarge) {
    drawRoundedRect(ctx, -cw / 2 + 4.5, ch / 2 - 15, cw - 9, 8, 2.5);
    ctx.fill();
  }

  // Roof highlight
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(ctx, -cw / 2 + 4.5, -ch / 2 + 21, cw - 9, isLarge ? 30 : 13, 3);
  ctx.fill();

  // Headlights & taillights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-cw / 2 + 3, -ch / 2 + 1, 6, 3);
  ctx.fillRect(cw / 2 - 9, -ch / 2 + 1, 6, 3);
  ctx.fillStyle = '#f87171';
  ctx.fillRect(-cw / 2 + 3, ch / 2 - 3, 6, 2.5);
  ctx.fillRect(cw / 2 - 9, ch / 2 - 3, 6, 2.5);

  ctx.restore();
}

function rectsOverlap(a, b) {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export default function SimulatedRoadCanvas({ objects = [], pair = null, sign = 'OFF', cameraFault = false }) {
  const canvasRef = useRef(null);
  const asphaltRef = useRef(null);
  const targetRef = useRef({ objects: [], pair: null, sign: 'OFF', cameraFault: false, updatedAt: performance.now() });
  const prevPosRef = useRef(new Map());
  const curPosRef = useRef(new Map());

  useEffect(() => {
    const now = performance.now();
    // Snapshot interpolated positions as new start positions to prevent jumping
    const nextPrev = new Map();
    for (const o of objects) {
      const cur = curPosRef.current.get(o.id);
      if (cur && Math.hypot(o.x - cur.x, o.y - cur.y) < 20) {
        nextPrev.set(o.id, { x: cur.x, y: cur.y });
      } else {
        nextPrev.set(o.id, { x: o.x, y: o.y });
      }
    }
    prevPosRef.current = nextPrev;
    targetRef.current = { objects, pair, sign, cameraFault, updatedAt: now };
  }, [objects, pair, sign, cameraFault]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!asphaltRef.current) asphaltRef.current = createAsphaltPattern(ctx);

    let rafId = null;

    const render = (now) => {
      const { objects: targetObjs, pair: activePair, sign: curSign, cameraFault: fault, updatedAt } = targetRef.current;
      const alpha = Math.min(1, Math.max(0, (now - updatedAt) / 480));
      const w = canvas.width;
      const h = canvas.height;

      // Clear background
      ctx.fillStyle = '#0c1022';
      ctx.fillRect(0, 0, w, h);

      const xMin = -4.5;
      const xMax = 11.5;
      const mapX = (x) => ((x - xMin) / (xMax - xMin)) * w;
      const mapY = (y) => h - 34 - ((y - Y_MIN) / (Y_MAX - Y_MIN)) * (h - 58);

      const roadLeft = mapX(0);
      const roadRight = mapX(ROAD_W);
      const roadCenter = mapX(ROAD_W / 2);

      // Footpaths / sidewalks with paving slab lines
      ctx.fillStyle = '#252942';
      ctx.fillRect(0, 0, roadLeft, h);
      ctx.fillRect(roadRight, 0, w - roadRight, h);
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (let py = 0; py < h; py += 28) {
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(roadLeft, py);
        ctx.moveTo(roadRight, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }
      // Sidewalk curbs
      ctx.fillStyle = '#47506d';
      ctx.fillRect(roadLeft - 7, 0, 7, h);
      ctx.fillRect(roadRight, 0, 7, h);

      // Textured asphalt road
      ctx.fillStyle = asphaltRef.current || '#24293d';
      ctx.fillRect(roadLeft, 0, roadRight - roadLeft, h);

      // Subtle tire wear bands
      ctx.fillStyle = 'rgba(10,12,24,0.18)';
      const laneW = (roadRight - roadLeft) / 2;
      ctx.fillRect(roadLeft + laneW * 0.22, 0, laneW * 0.16, h);
      ctx.fillRect(roadLeft + laneW * 0.62, 0, laneW * 0.16, h);
      ctx.fillRect(roadCenter + laneW * 0.22, 0, laneW * 0.16, h);
      ctx.fillRect(roadCenter + laneW * 0.62, 0, laneW * 0.16, h);

      // Crisp road edge lines
      ctx.strokeStyle = 'rgba(226,232,240,0.68)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(roadLeft + 3, 0);
      ctx.lineTo(roadLeft + 3, h);
      ctx.moveTo(roadRight - 3, 0);
      ctx.lineTo(roadRight - 3, h);
      ctx.stroke();

      // Dashed center divider
      ctx.save();
      ctx.setLineDash([16, 14]);
      ctx.strokeStyle = 'rgba(250,204,21,0.58)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(roadCenter, 0);
      ctx.lineTo(roadCenter, h);
      ctx.stroke();
      ctx.restore();

      // Subtle directional lane arrows
      ctx.fillStyle = 'rgba(226,232,240,0.2)';
      const arrowY = mapY(40);
      for (const ax of [roadLeft + laneW * 0.5, roadCenter + laneW * 0.5]) {
        ctx.beginPath();
        ctx.moveTo(ax, arrowY + 14);
        ctx.lineTo(ax - 7, arrowY);
        ctx.lineTo(ax + 7, arrowY);
        ctx.closePath();
        ctx.fill();
      }

      // Distance markers along left footpath
      ctx.fillStyle = 'rgba(203,213,225,0.6)';
      ctx.font = '600 11px Inter, "Segoe UI", system-ui, sans-serif';
      for (const d of [0, 15, 30, 45, 60]) {
        const py = mapY(d);
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(roadLeft, py);
        ctx.lineTo(roadRight, py);
        ctx.stroke();
        ctx.fillText(`${d} m`, 10, py + 4);
      }

      // Stop line before zebra crossing
      const crossTop = mapY(2.2);
      const crossBot = mapY(-2.2);
      ctx.fillStyle = 'rgba(241,245,249,0.72)';
      ctx.fillRect(roadLeft + 8, crossTop - 12, roadRight - roadLeft - 16, 4);

      // Zebra crossing tint + stripes
      if (curSign === 'WARN') {
        ctx.fillStyle = 'rgba(239,68,68,0.22)';
        ctx.fillRect(roadLeft, crossTop, roadRight - roadLeft, crossBot - crossTop);
      } else if (curSign === 'CAUTION') {
        ctx.fillStyle = 'rgba(245,158,11,0.16)';
        ctx.fillRect(roadLeft, crossTop, roadRight - roadLeft, crossBot - crossTop);
      }
      const stripes = 8;
      const stripeW = (roadRight - roadLeft - 18) / (stripes * 2 - 1);
      ctx.fillStyle = 'rgba(241,245,249,0.78)';
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(
          roadLeft + 9 + i * stripeW * 2,
          crossTop + 2,
          stripeW,
          Math.max(8, crossBot - crossTop - 4)
        );
      }

      // Camera fault overlay
      if (fault) {
        ctx.fillStyle = 'rgba(23, 14, 48, 0.72)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(192,132,252,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(18, 18, w - 36, h - 36);
        ctx.fillStyle = '#f3e8ff';
        ctx.font = '700 20px Inter, "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CAMERA SIGNAL FAULT', w / 2, h / 2 - 6);
        ctx.font = '500 13px Inter, "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ddd6fe';
        ctx.fillText('No trusted frames — fail-safe CAUTION active', w / 2, h / 2 + 18);
        ctx.textAlign = 'start';
        rafId = requestAnimationFrame(render);
        return;
      }

      // Interpolate positions smoothly
      const drawn = targetObjs.map((o) => {
        const prev = prevPosRef.current.get(o.id) || { x: o.x, y: o.y };
        const ix = prev.x + (o.x - prev.x) * alpha;
        const iy = prev.y + (o.y - prev.y) * alpha;
        curPosRef.current.set(o.id, { x: ix, y: iy });
        return { ...o, ix, iy };
      });

      const pairSet = new Set(activePair || []);
      // Draw risk link between colliding pair
      if (activePair && activePair.length === 2) {
        const pObj = drawn.find((o) => o.id === activePair[0]);
        const vObj = drawn.find((o) => o.id === activePair[1]);
        if (pObj && vObj) {
          ctx.save();
          ctx.strokeStyle = 'rgba(248,113,113,0.92)';
          ctx.setLineDash([7, 5]);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(mapX(pObj.ix), mapY(pObj.iy));
          ctx.lineTo(mapX(vObj.ix), mapY(vObj.iy));
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw icons first, then collision-avoiding labels on top
      const placedLabels = [];
      const phase = now / 1000;
      for (const o of drawn) {
        if (o.iy < Y_MIN - 6 || o.iy > Y_MAX + 6) continue;
        const px = mapX(o.ix);
        const py = mapY(o.iy);
        const isRisk = pairSet.has(o.id);
        const isPed = o.kind === 'person';

        if (isPed) {
          drawPersonIcon(ctx, px, py, isRisk ? '#ef4444' : '#38bdf8', isRisk, phase + o.id);
        } else if (o.kind === 'motorcycle' || o.kind === 'bicycle') {
          drawMotorcycleIcon(ctx, px, py, o.vy <= 0 ? Math.PI : 0, isRisk ? '#ef4444' : '#c084fc', isRisk);
        } else {
          drawCarIcon(ctx, px, py, o.vy <= 0 ? Math.PI : 0, o.kind, isRisk ? '#ef4444' : '#818cf8', isRisk);
        }

        // Subtle tracking box ring when object is part of risk pair
        if (isRisk) {
          ctx.strokeStyle = 'rgba(248,113,113,0.85)';
          ctx.lineWidth = 1.6;
          const rs = isPed ? 16 : 30;
          ctx.strokeRect(px - rs, py - rs, rs * 2, rs * 2);
        }
      }

      // Labels with simple collision avoidance
      for (const o of drawn) {
        if (o.iy < Y_MIN - 6 || o.iy > Y_MAX + 6) continue;
        const px = mapX(o.ix);
        const py = mapY(o.iy);
        const isRisk = pairSet.has(o.id);
        const isPed = o.kind === 'person';
        const kmh = Math.round(Math.hypot(o.vx, o.vy) * 3.6);
        const tag = `${isPed ? 'P' : 'V'}#${o.id} · ${o.iy.toFixed(0)}m · ${kmh} km/h`;

        ctx.font = '600 11px Inter, "Segoe UI", system-ui, sans-serif';
        const tw = ctx.measureText(tag).width + 12;
        const th = 20;
        let lx = px + (isPed ? 14 : 20);
        if (lx + tw > w - 6) lx = px - tw - (isPed ? 14 : 20);
        let ly = py - th / 2;

        // Avoid overlapping previously placed label rects
        for (let attempt = 0; attempt < 4; attempt++) {
          const rect = { x: lx, y: ly, w: tw, h: th };
          if (!placedLabels.some((r) => rectsOverlap(rect, r))) {
            placedLabels.push(rect);
            break;
          }
          ly += attempt % 2 === 0 ? -(th + 4) : (th + 4) * 2;
        }
        ly = Math.min(Math.max(8, ly), h - th - 8);
        lx = Math.min(Math.max(8, lx), w - tw - 8);

        ctx.fillStyle = isRisk ? 'rgba(127,29,29,0.92)' : 'rgba(9,13,30,0.88)';
        drawRoundedRect(ctx, lx, ly, tw, th, 5);
        ctx.fill();
        ctx.strokeStyle = isRisk ? '#f87171' : isPed ? '#38bdf8' : '#a78bfa';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(tag, lx + 6, ly + 13.5);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={860}
      height={390}
      className="h-full w-full rounded-xl border border-violet-500/20 bg-[#0c1022] object-cover"
    />
  );
}
