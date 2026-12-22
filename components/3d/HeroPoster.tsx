'use client';

import React from 'react';
import { useTheme } from '@/components/ThemeProvider';

export default function HeroPoster() {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <div
      className={`w-full h-full relative overflow-hidden flex items-center justify-center select-none pointer-events-none transition-colors ${
        isLight ? 'bg-gradient-to-br from-slate-100 via-sky-50 to-indigo-50' : 'bg-[#070b16]'
      }`}
      aria-label="Housing society building skyline preview"
    >
      {/* Static radial gradients (zero GPU blur filter cost) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(circle at 25% 32%, rgba(6, 182, 212, 0.14) 0%, transparent 45%), radial-gradient(circle at 75% 60%, rgba(139, 92, 246, 0.14) 0%, transparent 48%)'
            : 'radial-gradient(circle at 25% 32%, rgba(6, 182, 212, 0.12) 0%, transparent 45%), radial-gradient(circle at 75% 60%, rgba(139, 92, 246, 0.14) 0%, transparent 48%)',
        }}
      />

      {/* Architectural Skyline Vector Silhouette */}
      <svg
        className={`w-full h-full max-w-4xl max-h-[500px] ${isLight ? 'opacity-45' : 'opacity-70'}`}
        viewBox="0 0 1000 600"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id="towerAGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isLight ? '#cbd5e1' : '#1e293b'} />
            <stop offset="100%" stopColor={isLight ? '#e2e8f0' : '#0B1020'} />
          </linearGradient>
          <linearGradient id="towerBGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isLight ? '#c7d2fe' : '#262452'} />
            <stop offset="100%" stopColor={isLight ? '#e0e7ff' : '#0B1020'} />
          </linearGradient>
          <linearGradient id="towerCGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isLight ? '#bae6fd' : '#133c3b'} />
            <stop offset="100%" stopColor={isLight ? '#e0f2fe' : '#0B1020'} />
          </linearGradient>
        </defs>

        {/* Ground grid horizon */}
        <line x1="50" y1="520" x2="950" y2="520" stroke={isLight ? '#94a3b8' : '#334155'} strokeWidth="1" strokeDasharray="6 6" />
        <line x1="150" y1="540" x2="850" y2="540" stroke={isLight ? '#cbd5e1' : '#1e293b'} strokeWidth="1" strokeDasharray="4 4" />

        {/* Tower A (Left) */}
        <g transform="translate(180, 180)">
          <rect x="0" y="0" width="130" height="340" rx="4" fill="url(#towerAGrad)" stroke="#0891b2" strokeWidth="1.2" strokeOpacity="0.45" />
          <rect x="-5" y="-12" width="140" height="12" rx="2" fill={isLight ? '#94a3b8' : '#0f172a'} stroke="#0891b2" strokeWidth="1" strokeOpacity="0.4" />
          <circle cx="65" cy="-22" r="14" fill="#0284c7" opacity="0.7" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <g key={row}>
              <rect x="20" y={30 + row * 38} width="22" height="14" rx="2" fill="#0891b2" opacity={row % 2 === 0 ? 0.55 : 0.2} />
              <rect x="54" y={30 + row * 38} width="22" height="14" rx="2" fill="#0891b2" opacity={row % 3 === 0 ? 0.6 : 0.22} />
              <rect x="88" y={30 + row * 38} width="22" height="14" rx="2" fill="#0284c7" opacity={row % 2 === 1 ? 0.5 : 0.18} />
            </g>
          ))}
          <text x="65" y="325" textAnchor="middle" fill={isLight ? '#0e7490' : '#67e8f9'} fontSize="12" fontWeight="bold" letterSpacing="1">WING A</text>
        </g>

        {/* Tower B (Center Back) */}
        <g transform="translate(420, 100)">
          <rect x="0" y="0" width="160" height="420" rx="4" fill="url(#towerBGrad)" stroke="#7c3aed" strokeWidth="1.2" strokeOpacity="0.45" />
          <rect x="-6" y="-16" width="172" height="16" rx="2" fill={isLight ? '#a5b4fc' : '#1e1b4b'} stroke="#7c3aed" strokeWidth="1" strokeOpacity="0.4" />
          <rect x="55" y="-36" width="50" height="20" rx="3" fill="#6d28d9" opacity="0.75" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((row) => (
            <g key={row}>
              <rect x="24" y={25 + row * 38} width="26" height="14" rx="2" fill="#7c3aed" opacity={row % 2 === 0 ? 0.5 : 0.18} />
              <rect x="67" y={25 + row * 38} width="26" height="14" rx="2" fill="#8b5cf6" opacity={row % 3 === 1 ? 0.55 : 0.2} />
              <rect x="110" y={25 + row * 38} width="26" height="14" rx="2" fill="#7c3aed" opacity={row % 2 === 1 ? 0.5 : 0.2} />
            </g>
          ))}
          <text x="80" y="405" textAnchor="middle" fill={isLight ? '#5b21b6' : '#c4b5fd'} fontSize="12" fontWeight="bold" letterSpacing="1">WING B</text>
        </g>

        {/* Tower C (Right) */}
        <g transform="translate(680, 150)">
          <rect x="0" y="0" width="140" height="370" rx="4" fill="url(#towerCGrad)" stroke="#059669" strokeWidth="1.2" strokeOpacity="0.45" />
          <rect x="-5" y="-14" width="150" height="14" rx="2" fill={isLight ? '#6ee7b7' : '#064e3b'} stroke="#059669" strokeWidth="1" strokeOpacity="0.4" />
          <circle cx="70" cy="-24" r="14" fill="#047857" opacity="0.7" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
            <g key={row}>
              <rect x="22" y={28 + row * 38} width="24" height="14" rx="2" fill="#059669" opacity={row % 2 === 0 ? 0.55 : 0.2} />
              <rect x="58" y={28 + row * 38} width="24" height="14" rx="2" fill="#10b981" opacity={row % 3 === 2 ? 0.6 : 0.2} />
              <rect x="94" y={28 + row * 38} width="24" height="14" rx="2" fill="#059669" opacity={row % 2 === 1 ? 0.5 : 0.2} />
            </g>
          ))}
          <text x="70" y="355" textAnchor="middle" fill={isLight ? '#047857' : '#6ee7b7'} fontSize="12" fontWeight="bold" letterSpacing="1">WING C</text>
        </g>
      </svg>
    </div>
  );
}
