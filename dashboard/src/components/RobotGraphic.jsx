import React from 'react';

export default function RobotGraphic() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-violet-500/25 bg-gradient-to-b from-violet-950/45 to-[#0b0f26]/80 px-3 py-4 text-center shadow-[0_0_24px_rgba(139,92,246,0.12)]">
      <svg
        viewBox="0 0 120 112"
        className="h-24 w-24"
        role="img"
        aria-label="RoadShield safety assistant robot"
      >
        <defs>
          <linearGradient id="rsBotBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#312e81" />
          </linearGradient>
          <linearGradient id="rsBotVisor" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
        </defs>

        {/* Soft glow */}
        <ellipse cx="60" cy="98" rx="34" ry="7" fill="rgba(139,92,246,0.28)" />

        {/* Antenna */}
        <line x1="60" y1="12" x2="60" y2="25" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="10" r="5" fill="#38bdf8" />

        {/* Head */}
        <rect x="28" y="25" width="64" height="40" rx="14" fill="url(#rsBotBody)" stroke="#a78bfa" strokeWidth="2" />
        {/* Visor */}
        <rect x="37" y="36" width="46" height="18" rx="7" fill="#090d20" stroke="#6366f1" strokeWidth="1.5" />
        {/* Eyes */}
        <circle cx="50" cy="45" r="4.5" fill="url(#rsBotVisor)" />
        <circle cx="70" cy="45" r="4.5" fill="url(#rsBotVisor)" />

        {/* Ears / sensors */}
        <rect x="20" y="38" width="8" height="14" rx="4" fill="#6366f1" />
        <rect x="92" y="38" width="8" height="14" rx="4" fill="#6366f1" />

        {/* Body */}
        <rect x="36" y="69" width="48" height="24" rx="10" fill="url(#rsBotBody)" stroke="#8b5cf6" strokeWidth="1.8" />
        {/* Chest shield mark */}
        <path
          d="M60 74 L67 77 L66 85 L60 89 L54 85 L53 77 Z"
          fill="#38bdf8"
          fillOpacity="0.85"
        />

        {/* Side arms */}
        <rect x="23" y="72" width="9" height="16" rx="4.5" fill="#4f46e5" />
        <rect x="88" y="72" width="9" height="16" rx="4.5" fill="#4f46e5" />
      </svg>
      <p className="mt-2 text-xs font-medium leading-snug text-violet-200/90">
        Together for a Safer Tomorrow
      </p>
    </div>
  );
}
