'use client';

import React, { useState } from 'react';
import { IComplaint, ComplaintStatus } from '@/types';
import { getSlaCountdown, getUrgencyBadgeStyle } from '@/lib/utils';
import {
  Clock,
  Building,
  CheckCircle2,
  CopyCheck,
  Flame,
  ChevronDown,
  ChevronUp,
  GripVertical,
} from 'lucide-react';

interface KanbanBoardProps {
  complaints: IComplaint[];
  loading?: boolean;
  onSelectComplaint: (complaint: IComplaint) => void;
  onUpdateStatus: (complaintId: string, nextStatus: ComplaintStatus) => void;
}

const COLUMNS: { id: ComplaintStatus; title: string; color: string }[] = [
  { id: 'new', title: 'New & Triaged', color: 'border-sky-500/40 text-sky-400' },
  { id: 'assigned', title: 'Assigned', color: 'border-violet-500/40 text-violet-400' },
  { id: 'in_progress', title: 'In Progress', color: 'border-amber-500/40 text-amber-400' },
  { id: 'resolved', title: 'Resolved (Last 24h)', color: 'border-emerald-500/40 text-emerald-400' },
];

const MOVE_OPTIONS: { value: ComplaintStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
];

export default function KanbanBoard({
  complaints,
  loading = false,
  onSelectComplaint,
  onUpdateStatus,
}: KanbanBoardProps) {
  const [resolvedCollapsed, setResolvedCollapsed] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ComplaintStatus | null>(null);
  const [renderedAt] = useState<number>(() => Date.now());

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading Kanban board"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {COLUMNS.map((col) => (
          <div
            key={col.id}
            className="glass-panel rounded-2xl p-4 border border-white/10 space-y-3 h-[360px]"
          >
            <div className="h-6 w-32 bg-white/10 rounded animate-pulse" />
            <div className="h-24 w-full bg-white/5 rounded-xl animate-pulse" />
            <div className="h-24 w-full bg-white/5 rounded-xl animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetCol: ComplaintStatus) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!droppedId) return;

    const existing = complaints.find((c) => c.complaintId === droppedId);
    if (!existing || existing.status === targetCol) return;
    onUpdateStatus(droppedId, targetCol);
  };

  return (
    <div
      role="region"
      aria-label="Complaint Kanban board"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {COLUMNS.map((col) => {
        const isResolvedCol = col.id === 'resolved';
        const isDropActive = dragOverCol === col.id;

        const columnComplaints = complaints.filter((c) => {
          if (col.id === 'new') {
            return c.status === 'new' || c.status === 'triaged' || c.status === 'reopened';
          }
          if (col.id === 'resolved') {
            if (c.status !== 'resolved') return false;
            const rTime = new Date(c.resolvedAt || c.updatedAt).getTime();
            return renderedAt - rTime <= 24 * 60 * 60 * 1000;
          }
          return c.status === col.id;
        });

        const isCollapsed = isResolvedCol && resolvedCollapsed;

        return (
          <section
            key={col.id}
            aria-label={`${col.title} column, ${columnComplaints.length} tickets`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.id);
            }}
            onDragLeave={() => {
              if (dragOverCol === col.id) setDragOverCol(null);
            }}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`glass-panel rounded-2xl p-4 border flex flex-col transition-all bg-black/20 ${isDropActive ? 'border-cyan-400 ring-2 ring-cyan-400/30' : 'border-white/10'
              } ${isCollapsed ? 'min-h-[160px]' : 'h-[720px]'}`}
          >
            {/* Column Header */}
            <div className={`flex items-center justify-between pb-3 border-b ${col.color} mb-3`}>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-100">{col.title}</h3>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-200 text-xs font-bold font-mono">
                  {columnComplaints.length}
                </span>
              </div>

              {isResolvedCol && (
                <button
                  type="button"
                  aria-expanded={!resolvedCollapsed}
                  onClick={() => setResolvedCollapsed((prev) => !prev)}
                  className="min-h-[36px] px-2 rounded hover:bg-white/10 text-slate-300 hover:text-white transition flex items-center gap-1 text-xs cursor-pointer"
                >
                  <span>{resolvedCollapsed ? 'Expand' : 'Collapse'}</span>
                  {resolvedCollapsed ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            {isCollapsed && (
              <button
                type="button"
                onClick={() => setResolvedCollapsed(false)}
                className="my-auto text-center cursor-pointer p-4 rounded-xl border border-dashed border-slate-600 hover:border-slate-400 text-slate-300 text-xs transition"
              >
                <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-400 mb-1" aria-hidden="true" />
                <span>{columnComplaints.length} resolved in last 24h</span>
              </button>
            )}

            {/* Complaints List in Column */}
            {!isCollapsed && (
              <ul className="flex-1 overflow-y-auto space-y-3 pr-1" role="list">
                {columnComplaints.length === 0 ? (
                  <li className="h-32 flex items-center justify-center text-slate-400 text-sm italic">
                    No issues in this stage
                  </li>
                ) : (
                  columnComplaints.map((c) => {
                    const urgencyStyle = getUrgencyBadgeStyle(c.urgency);
                    const sla = getSlaCountdown(c.slaDueAt);
                    const isDragging = draggingId === c.complaintId;

                    return (
                      <li key={c.complaintId}>
                        <article
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(c.complaintId);
                            e.dataTransfer.setData('text/plain', c.complaintId);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          tabIndex={0}
                          role="button"
                          aria-label={`${c.complaintId}: ${c.summary || c.originalText}, urgency ${c.urgency}, Wing ${c.wing}`}
                          onClick={() => onSelectComplaint(c)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectComplaint(c);
                            }
                          }}
                          className={`p-3.5 rounded-xl bg-white/5 hover:bg-white/[0.08] border border-white/10 hover:border-cyan-500/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 transition-all shadow-sm cursor-pointer space-y-2.5 ${isDragging ? 'opacity-50' : ''
                            }`}
                        >
                          {/* Top Badges */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-cyan-300 flex items-center gap-1">
                              <GripVertical className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              {c.complaintId}
                            </span>

                            <div className="flex items-center gap-1.5">
                              {c.reportCount > 1 && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[11px] font-bold flex items-center gap-0.5"
                                  title={`${c.reportCount} reports merged`}
                                >
                                  <CopyCheck className="w-3 h-3" aria-hidden="true" />
                                  <span>{c.reportCount}</span>
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase border ${urgencyStyle.bg} ${urgencyStyle.border}`}
                              >
                                {c.urgency}
                              </span>
                            </div>
                          </div>

                          {/* Summary */}
                          <p className="text-sm font-semibold text-slate-100 leading-snug line-clamp-2">
                            {c.summary || c.originalText}
                          </p>

                          {/* Location & Category */}
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span className="flex items-center gap-1 font-medium">
                              <Building className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                              <span>
                                {c.wing}-{c.flatNumber.replace(/[^0-9]/g, '')}
                              </span>
                            </span>
                            <span className="text-[11px] uppercase font-bold text-slate-300 bg-white/5 px-2 py-0.5 rounded">
                              {c.category}
                            </span>
                          </div>

                          {/* SLA & Safety Alert */}
                          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                            {c.isSafetyRisk ? (
                              <span className="text-red-300 font-bold flex items-center gap-1">
                                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Safety Hazard</span>
                              </span>
                            ) : (
                              <span className="text-slate-300 truncate">{c.residentName}</span>
                            )}

                            {c.status !== 'resolved' ? (
                              <span
                                className={`flex items-center gap-1 font-bold ${sla.isOverdue ? 'text-red-300' : 'text-slate-300'
                                  }`}
                              >
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{sla.text}</span>
                              </span>
                            ) : (
                              <span className="text-emerald-300 flex items-center gap-1 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Done</span>
                              </span>
                            )}
                          </div>

                          {/* Non-drag keyboard-accessible Move To menu */}
                          <div
                            className="pt-1 flex items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <label
                              htmlFor={`move-${c.complaintId}`}
                              className="text-xs text-slate-400"
                            >
                              Move to…
                            </label>
                            <select
                              id={`move-${c.complaintId}`}
                              aria-label={`Move ${c.complaintId} to status`}
                              value={col.id}
                              onChange={(e) =>
                                onUpdateStatus(c.complaintId, e.target.value as ComplaintStatus)
                              }
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400 cursor-pointer"
                            >
                              {MOVE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </article>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
