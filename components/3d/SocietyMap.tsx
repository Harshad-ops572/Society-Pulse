'use client';

import React, { useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { IComplaint } from '@/types';
import { Layers, RotateCcw, MapPin } from 'lucide-react';
import type { WingHealth } from './SocietyMap3D';

// Lazy-load Three.js / R3F ONLY when the user opens the 3D view
const SocietyMap3D = dynamic(() => import('./SocietyMap3D'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center text-slate-300 text-sm">
      Loading optional 3D view...
    </div>
  ),
});

interface SocietyMapProps {
  complaints: IComplaint[];
  selectedWing: string | null;
  onSelectWing: (wing: string | null) => void;
}

function getWingHealth(wing: string, complaints: IComplaint[]): WingHealth {
  const wingComplaints = complaints.filter(
    (c) => c.wing === wing && c.status !== 'resolved' && c.status !== 'rejected'
  );

  const criticalCount = wingComplaints.filter((c) => c.urgency === 'critical').length;
  const highCount = wingComplaints.filter((c) => c.urgency === 'high').length;
  const mediumCount = wingComplaints.filter((c) => c.urgency === 'medium').length;
  const lowCount = wingComplaints.filter((c) => c.urgency === 'low').length;

  let color = '#22c55e';
  let statusText = 'All clear';
  if (criticalCount > 0) {
    color = '#ef4444';
    statusText = 'Critical alert';
  } else if (highCount > 0) {
    color = '#f97316';
    statusText = 'High attention';
  } else if (mediumCount > 0) {
    color = '#eab308';
    statusText = 'Moderate issues';
  } else if (lowCount > 0) {
    color = '#38bdf8';
    statusText = 'Minor issues';
  }

  return {
    color,
    statusText,
    count: wingComplaints.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    complaints: wingComplaints,
  };
}

function subscribeMedia(callback: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', callback);
  window.addEventListener('resize', callback);
  return () => {
    mq.removeEventListener('change', callback);
    window.removeEventListener('resize', callback);
  };
}

function getPrefer2DSnapshot(): boolean {
  if (typeof window === 'undefined') return true;
  return (
    window.innerWidth < 768 ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const WINGS = ['A', 'B', 'C', 'D'];

export default function SocietyMap({
  complaints,
  selectedWing,
  onSelectWing,
}: SocietyMapProps) {
  // Default to lightweight 2D view everywhere; 3D bundle loads only when explicitly opened
  const prefer2D = useSyncExternalStore(subscribeMedia, getPrefer2DSnapshot, () => true);
  const [userOpened3D, setUserOpened3D] = useState(false);
  const [hoveredWing, setHoveredWing] = useState<string | null>(null);

  const show3D = userOpened3D && !prefer2D;

  return (
    <section
      aria-label="Society wing status map"
      className="glass-panel rounded-2xl p-5 border border-white/10 space-y-4 relative overflow-hidden"
    >
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-100">Society Wing Map</h2>
          </div>
          <p className="text-sm text-slate-300 mt-0.5">
            Select any wing to filter the complaint queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {selectedWing && (
            <button
              type="button"
              onClick={() => onSelectWing(null)}
              className="min-h-[44px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear filter (Wing {selectedWing})</span>
            </button>
          )}

          {!prefer2D && (
            <button
              type="button"
              onClick={() => setUserOpened3D((prev) => !prev)}
              aria-pressed={show3D}
              className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>{show3D ? 'Switch to 2D View' : 'Open 3D View'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 2D Grid or Optional Lazy-Loaded 3D Canvas */}
      <div
        className={`w-full rounded-xl bg-[#070b14] border border-white/10 relative overflow-hidden ${
          show3D ? 'h-80' : 'min-h-[180px]'
        }`}
      >
        {show3D && hoveredWing && (
          <div className="absolute top-3 left-3 z-20 p-2.5 rounded-xl bg-black/80 backdrop-blur-md border border-cyan-500/30 text-xs shadow-xl pointer-events-none">
            <div className="font-bold text-cyan-300">Wing {hoveredWing}</div>
            <div className="flex items-center gap-2.5 mt-1 text-xs font-mono">
              <span className="text-red-400">Crit: {getWingHealth(hoveredWing, complaints).criticalCount}</span>
              <span className="text-orange-400">High: {getWingHealth(hoveredWing, complaints).highCount}</span>
              <span className="text-yellow-400">Med: {getWingHealth(hoveredWing, complaints).mediumCount}</span>
            </div>
          </div>
        )}

        {show3D ? (
          <SocietyMap3D
            selectedWing={selectedWing}
            onSelectWing={onSelectWing}
            onHoverWing={setHoveredWing}
            getHealth={(wing) => getWingHealth(wing, complaints)}
          />
        ) : (
          <div className="w-full p-5 pb-12">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 max-w-3xl mx-auto w-full">
              {WINGS.map((w) => {
                const health = getWingHealth(w, complaints);
                const isSelected = selectedWing === w;
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectWing(isSelected ? null : w)}
                    className={`min-h-[108px] p-4 rounded-xl border text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      isSelected
                        ? 'bg-cyan-500/20 border-cyan-400 ring-1 ring-cyan-400/50'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div
                      className="w-3.5 h-3.5 rounded-full mx-auto mb-2"
                      style={{ backgroundColor: health.color }}
                      aria-hidden="true"
                    />
                    <span className="font-bold text-slate-100 text-base block">Wing {w}</span>
                    <span className="text-sm text-slate-300 mt-0.5 block">
                      {health.count} {health.count === 1 ? 'issue' : 'issues'}
                    </span>
                    <span
                      className="text-xs font-semibold uppercase tracking-wide block mt-1"
                      style={{ color: health.color }}
                    >
                      {health.statusText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Legend strip overlay */}
        <div className="absolute bottom-0 left-0 right-0 px-3 py-2 bg-black/60 backdrop-blur-md border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" aria-hidden="true" />
              <span>Critical</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" aria-hidden="true" />
              <span>High</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>All clear</span>
            </span>
          </div>
          {prefer2D && (
            <span className="text-xs text-slate-400">2D mode (mobile / reduced motion)</span>
          )}
        </div>
      </div>
    </section>
  );
}
