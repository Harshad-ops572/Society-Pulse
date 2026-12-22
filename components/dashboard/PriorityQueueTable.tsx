'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { IComplaint } from '@/types';
import {
  getSlaCountdown,
  getStatusBadgeStyle,
  getUrgencyBadgeStyle,
  timeAgo,
} from '@/lib/utils';
import {
  Search,
  Download,
  CheckCircle2,
  CopyCheck,
  Flame,
  Building,
} from 'lucide-react';

interface PriorityQueueTableProps {
  complaints: IComplaint[];
  onSelectComplaint: (complaint: IComplaint) => void;
  onBulkResolve: (ids: string[]) => void;
  onBulkMerge: (ids: string[]) => void;
}

const PAGE_STEP = 50;

interface QueueRowProps {
  complaint: IComplaint;
  selected: boolean;
  onSelectComplaint: (complaint: IComplaint) => void;
  onToggleSelect: (complaintId: string) => void;
}

const PriorityQueueRow = React.memo(function PriorityQueueRow({
  complaint: c,
  selected,
  onSelectComplaint,
  onToggleSelect,
}: QueueRowProps) {
  const uStyle = getUrgencyBadgeStyle(c.urgency);
  const sStyle = getStatusBadgeStyle(c.status);
  const sla = getSlaCountdown(c.slaDueAt);

  return (
    <tr
      tabIndex={0}
      onClick={() => onSelectComplaint(c)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectComplaint(c);
        }
      }}
      className="hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 transition-colors cursor-pointer group"
    >
      <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          aria-label={`Select complaint ${c.complaintId}`}
          checked={selected}
          onChange={() => onToggleSelect(c.complaintId)}
          className="rounded bg-black/40 border-white/20 text-cyan-500 focus:ring-0"
        />
      </td>

      <td className="py-3 px-3">
        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${uStyle.bg} ${uStyle.border}`}
          >
            {c.urgency}
          </span>
          <span className="font-mono font-bold text-slate-300 text-[11px]">
            {c.urgencyScore}
          </span>
          {c.isSafetyRisk && <Flame className="w-3.5 h-3.5 text-red-400" />}
        </div>
      </td>

      <td className="py-3 px-3 font-mono font-bold text-cyan-300">{c.complaintId}</td>

      <td className="py-3 px-3 max-w-xs">
        <p className="font-semibold text-slate-100 group-hover:text-cyan-200 transition-colors truncate">
          {c.summary || c.originalText}
        </p>
        <p className="text-[11px] text-slate-400 truncate mt-0.5">{c.originalText}</p>
      </td>

      <td className="py-3 px-3 whitespace-nowrap">
        <div className="flex items-center gap-1 font-semibold text-slate-200">
          <Building className="w-3 h-3 text-cyan-400" />
          <span>
            {c.wing}-{c.flatNumber.replace(/[^0-9]/g, '')}
          </span>
        </div>
        <span className="text-[10px] text-slate-500">{c.residentName}</span>
      </td>

      <td className="py-3 px-3 whitespace-nowrap">
        <span className="text-slate-400 block">{timeAgo(c.createdAt)}</span>
        {c.status !== 'resolved' && (
          <span
            className={`text-[10px] font-bold block ${
              sla.isOverdue ? 'text-red-400' : 'text-slate-500'
            }`}
          >
            {sla.text}
          </span>
        )}
      </td>

      <td className="py-3 px-3 whitespace-nowrap">
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${sStyle.bg} ${sStyle.text}`}
        >
          {sStyle.label}
        </span>
      </td>

      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
        {c.assignedTo || <span className="text-slate-500 italic">Unassigned</span>}
      </td>
    </tr>
  );
});

export default function PriorityQueueTable({
  complaints,
  onSelectComplaint,
  onBulkResolve,
  onBulkMerge,
}: PriorityQueueTableProps) {
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterUrgency, setFilterUrgency] = useState('all');
  const [filterWing, setFilterWing] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (c.status === 'resolved' || c.status === 'rejected' || c.archivedAt) return false;
      if (filterCategory !== 'all' && c.category !== filterCategory) return false;
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (filterUrgency !== 'all' && c.urgency !== filterUrgency) return false;
      if (filterWing !== 'all' && c.wing !== filterWing) return false;
      if (s) {
        const match =
          c.complaintId.toLowerCase().includes(s) ||
          c.summary.toLowerCase().includes(s) ||
          c.originalText.toLowerCase().includes(s) ||
          c.flatNumber.toLowerCase().includes(s) ||
          c.residentName.toLowerCase().includes(s);
        if (!match) return false;
      }
      return true;
    });
  }, [complaints, search, filterCategory, filterStatus, filterUrgency, filterWing]);

  // Progressive rendering keeps DOM small for very large queues without adding dependencies
  const visibleRows = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const remainingCount = filtered.length - visibleRows.length;

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) =>
      prev.length === filtered.length ? [] : filtered.map((c) => c.complaintId)
    );
  }, [filtered]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }, []);

  return (
    <div className="glass-panel rounded-2xl border border-white/10 overflow-hidden space-y-4 p-5">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search complaints, flat numbers, or keywords"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            placeholder="Search complaints, flat numbers, keywords..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Categories</option>
            <option value="water">Water</option>
            <option value="lift">Lift</option>
            <option value="parking">Parking</option>
            <option value="noise">Noise</option>
            <option value="cleaning">Cleaning</option>
            <option value="electrical">Electrical</option>
            <option value="security">Security</option>
            <option value="other">Other</option>
          </select>

          <select
            aria-label="Filter by status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="reopened">Reopened</option>
          </select>

          <select
            aria-label="Filter by urgency"
            value={filterUrgency}
            onChange={(e) => setFilterUrgency(e.target.value)}
            className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Urgency</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter by wing"
            value={filterWing}
            onChange={(e) => setFilterWing(e.target.value)}
            className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Wings</option>
            <option value="A">Wing A</option>
            <option value="B">Wing B</option>
            <option value="C">Wing C</option>
            <option value="D">Wing D</option>
          </select>

          <a
            href="/api/export"
            download
            className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-between text-xs text-cyan-200">
          <span className="font-semibold">{selectedIds.length} complaints selected</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBulkMerge(selectedIds)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <CopyCheck className="w-3.5 h-3.5" />
              <span>Merge As Duplicates</span>
            </button>
            <button
              type="button"
              onClick={() => onBulkResolve(selectedIds)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark Resolved</span>
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <caption className="sr-only">Active complaints priority queue</caption>
          <thead className="text-slate-300 border-b border-white/10 uppercase tracking-wider text-[11px]">
            <tr>
              <th scope="col" className="py-2 px-2 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all visible complaints"
                  checked={selectedIds.length > 0 && selectedIds.length === filtered.length}
                  onChange={toggleSelectAll}
                  className="rounded bg-black/40 border-white/20 text-cyan-500 focus:ring-0"
                />
              </th>
              <th scope="col" className="py-2.5 px-3">Urgency &amp; Score</th>
              <th scope="col" className="py-2.5 px-3">Complaint ID</th>
              <th scope="col" className="py-2.5 px-3">Summary &amp; Issue</th>
              <th scope="col" className="py-2.5 px-3">Flat &amp; Wing</th>
              <th scope="col" className="py-2.5 px-3">Age &amp; SLA</th>
              <th scope="col" className="py-2.5 px-3">Status</th>
              <th scope="col" className="py-2.5 px-3">Assigned To</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400 italic">
                  No complaints match current filters
                </td>
              </tr>
            ) : (
              visibleRows.map((c) => (
                <PriorityQueueRow
                  key={c.complaintId}
                  complaint={c}
                  selected={selectedSet.has(c.complaintId)}
                  onSelectComplaint={onSelectComplaint}
                  onToggleSelect={toggleSelect}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {remainingCount > 0 && (
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-semibold cursor-pointer"
          >
            Show {Math.min(PAGE_STEP, remainingCount)} more ({remainingCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
