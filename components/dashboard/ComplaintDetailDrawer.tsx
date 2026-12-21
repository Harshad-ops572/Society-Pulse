'use client';

import React, { useState } from 'react';
import { IComplaint, ComplaintStatus, ComplaintCategory, UrgencyLevel } from '@/types';
import { formatDate, getStatusBadgeStyle } from '@/lib/utils';
import {
  X,
  Sparkles,
  Flame,
  Save,
  Send,
  Lock,
  CheckCircle2,
  Trash2,
  AlertOctagon,
  AlertTriangle,
} from 'lucide-react';

interface DrawerProps {
  complaint: IComplaint | null;
  currentUser?: { name: string; role: string } | null;
  onClose: () => void;
  onUpdate: (updatedComplaint: IComplaint) => void;
  onDelete?: (complaintId: string) => void;
}

export default function ComplaintDetailDrawer(props: DrawerProps) {
  if (!props.complaint) return null;
  return (
    <DrawerBody
      key={props.complaint.complaintId}
      complaint={props.complaint}
      currentUser={props.currentUser}
      onClose={props.onClose}
      onUpdate={props.onUpdate}
      onDelete={props.onDelete}
    />
  );
}

function DrawerBody({
  complaint,
  currentUser,
  onClose,
  onUpdate,
  onDelete,
}: Omit<DrawerProps, 'complaint'> & { complaint: IComplaint }) {
  const [status, setStatus] = useState<ComplaintStatus>(complaint.status);
  const [assignedTo, setAssignedTo] = useState<string>(complaint.assignedTo || '');
  const [category, setCategory] = useState<ComplaintCategory>(complaint.category);
  const [urgency, setUrgency] = useState<UrgencyLevel>(complaint.urgency);
  const [urgencyScore] = useState<number>(complaint.urgencyScore);
  const [internalNoteInput, setInternalNoteInput] = useState('');
  const [residentUpdateNote, setResidentUpdateNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Admin delete state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';
  const confidencePercent =
    typeof complaint.aiConfidence === 'number'
      ? Math.round(complaint.aiConfidence * 100)
      : null;
  const isLowConfidence =
    complaint.needsManualTriage ||
    (typeof complaint.aiConfidence === 'number' && complaint.aiConfidence < 0.7);
  const isRuleBasedFallback = complaint.aiSource === 'heuristic';

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);

    try {
      const res = await fetch(`/api/complaints/${complaint.complaintId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          assignedTo: assignedTo.trim() || null,
          category,
          urgency,
          urgencyScore,
          internalNote: internalNoteInput.trim() || undefined,
          timelineNote: residentUpdateNote.trim() || undefined,
          actorName: currentUser?.name || 'Committee Member',
        }),
      });

      const data = await res.json();
      if (data.success && data.complaint) {
        onUpdate(data.complaint);
        setInternalNoteInput('');
        setResidentUpdateNote('');
        setSaveSuccess(true);
        if (status === 'resolved' || status === 'rejected') {
          setTimeout(() => {
            onClose();
          }, 300);
        } else {
          setTimeout(() => setSaveSuccess(false), 2500);
        }
      }
    } catch (err) {
      console.error('Update drawer error:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTicket = async () => {
    if (deleteConfirmId.trim() !== complaint.complaintId) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/complaints/${complaint.complaintId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete complaint');
      }
      setShowDeleteModal(false);
      onDelete?.(complaint.complaintId);
      onClose();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Error deleting complaint');
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = getStatusBadgeStyle(status);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Complaint details for ${complaint.complaintId}`}
      className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end"
    >
      <div className="w-full max-w-2xl bg-[#0d1322] border-l border-white/10 h-full overflow-y-auto flex flex-col shadow-2xl p-6 space-y-6">
        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xl font-extrabold text-cyan-300">
              {complaint.complaintId}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${statusBadge.bg} ${statusBadge.text}`}
            >
              {statusBadge.label}
            </span>
            {complaint.aiOverridden && (
              <span className="px-2 py-0.5 rounded text-xs bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold">
                Committee Overridden
              </span>
            )}
          </div>

          <button
            type="button"
            aria-label="Close complaint details"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Rule-based fallback notice */}
        {isRuleBasedFallback && (
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-600/60 text-slate-200 text-xs flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>Rule-based triage, AI unavailable</strong> — classified using keyword rules rather than Gemini AI.
            </span>
          </div>
        )}

        {/* Low confidence human review flag */}
        {isLowConfidence && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>Needs human review:</strong> Low triage confidence
              {confidencePercent !== null ? ` (${confidencePercent}%)` : ''}. Please confirm category and urgency below.
            </span>
          </div>
        )}

        {/* Human Override Log Note */}
        {complaint.aiOverridden && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>Human Override:</strong> Suggested{' '}
              <span className="underline font-bold">
                {complaint.originalAiCategory || complaint.originalAiUrgency || 'previous classification'}
              </span>
              , changed by {complaint.overriddenBy || 'Committee Volunteer'}.
            </span>
          </div>
        )}

        {saveSuccess && (
          <div role="status" className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Changes and notes saved successfully.</span>
          </div>
        )}

        {/* Safety Risk Alert */}
        {complaint.isSafetyRisk && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-100 text-xs flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-bold block">Safety Hazard Flagged</span>
              <span className="text-red-200">
                This issue involves electrical, lift, gas, fire, or water safety risk.
                {complaint.safetyEscalated ? ' Immediate safety escalation logged.' : ''}
              </span>
            </div>
          </div>
        )}

        {/* Original Report Box */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold uppercase tracking-wider">
              Resident Report ({complaint.language.toUpperCase()})
            </span>
            <span>{formatDate(complaint.createdAt)}</span>
          </div>
          <p className="text-slate-100 text-base italic font-medium leading-relaxed">
            &ldquo;{complaint.originalText}&rdquo;
          </p>
          {complaint.translatedText && complaint.language !== 'en' && (
            <div className="pt-2 border-t border-white/5 text-sm text-slate-300">
              <span className="text-cyan-400 font-semibold">English Translation: </span>
              <span className="text-slate-100">{complaint.translatedText}</span>
            </div>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 border-t border-white/5">
            <span>
              Reported by: <strong className="text-slate-100">{complaint.residentName}</strong>{' '}
              ({complaint.phone || 'No phone'})
            </span>
            <span>
              Flat: <strong className="text-slate-100">{complaint.wing}-{complaint.flatNumber}</strong>
            </span>
          </div>
        </div>

        {/* Photo Attachment */}
        {complaint.photoUrl && (
          <div className="space-y-1.5">
            <span className="text-xs text-slate-300 font-semibold block">Attached Evidence:</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={complaint.photoUrl}
              alt="Complaint attachment"
              className="rounded-xl border border-white/10 max-h-56 object-cover"
            />
          </div>
        )}

        {/* AI Triage Confidence, Why This Score & Override Controls */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/25 to-violet-950/25 border border-cyan-500/25 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-100">
              <Sparkles className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span>Triage Confidence &amp; Override</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold">
                Urgency: {urgencyScore}/100
              </span>
              {confidencePercent !== null && (
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    confidencePercent < 70
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  Confidence: {confidencePercent}%
                </span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-black/35 border border-white/10 space-y-1">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
              Why this score
            </span>
            <p className="text-sm text-slate-200 leading-relaxed">
              {complaint.urgencyReason || 'No rationale recorded for this ticket.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="drawer-category" className="block text-xs text-slate-300 mb-1">
                Category Override
              </label>
              <select
                id="drawer-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="water">Water</option>
                <option value="lift">Lift</option>
                <option value="parking">Parking</option>
                <option value="noise">Noise</option>
                <option value="cleaning">Cleaning</option>
                <option value="electrical">Electrical</option>
                <option value="security">Security</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="drawer-urgency" className="block text-xs text-slate-300 mb-1">
                Urgency Override
              </label>
              <select
                id="drawer-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Status & Assignment */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label htmlFor="drawer-status" className="block text-xs text-slate-300 mb-1 font-semibold">
              Status Stage
            </label>
            <select
              id="drawer-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
              <option value="reopened">Reopened</option>
            </select>
          </div>

          <div>
            <label htmlFor="drawer-assignee" className="block text-xs text-slate-300 mb-1 font-semibold">
              Assign To
            </label>
            <input
              id="drawer-assignee"
              type="text"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="e.g. Ramesh (Plumber) / Otis AMC"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>
        </div>

        {/* Send update to resident note */}
        <div className="space-y-2 text-sm">
          <label htmlFor="drawer-resident-update" className="block text-xs text-slate-200 font-semibold flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>Send Progress Update to Resident (Visible on Tracking page)</span>
          </label>
          <textarea
            id="drawer-resident-update"
            rows={2}
            value={residentUpdateNote}
            onChange={(e) => setResidentUpdateNote(e.target.value)}
            placeholder="e.g., Plumber has been dispatched and will arrive between 3-4 PM."
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        {/* Internal Committee Notes (Private) */}
        <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-xs">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Internal Notes (Hidden from Residents)</span>
          </div>

          {complaint.internalNotes && complaint.internalNotes.length > 0 && (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {complaint.internalNotes.map((note, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-white/5 border border-white/5 space-y-0.5 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span className="font-semibold">{note.author}</span>
                    <span>{formatDate(note.createdAt)}</span>
                  </div>
                  <p className="text-slate-100">{note.note}</p>
                </div>
              ))}
            </div>
          )}

          <textarea
            rows={2}
            aria-label="Add internal committee note"
            value={internalNoteInput}
            onChange={(e) => setInternalNoteInput(e.target.value)}
            placeholder="Add confidential notes, contractor invoices, quotes, or internal discussion..."
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm"
          />
        </div>

        {/* Timeline History */}
        <div className="space-y-2 text-xs">
          <span className="font-bold text-slate-200 block">Activity History</span>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {complaint.timeline.map((ev, i) => (
              <div key={i} className="p-2.5 rounded-lg bg-white/5 border border-white/5 space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span className="font-semibold">{ev.by}</span>
                  <span>{formatDate(ev.at)}</span>
                </div>
                <p className="text-slate-100">{ev.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Save & Actions CTA */}
        <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-semibold cursor-pointer"
            >
              Close
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmId('');
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}
                className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-sm font-semibold transition-colors cursor-pointer"
                title="Permanently delete ticket (Admin only)"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:opacity-95 disabled:opacity-50 text-white font-bold text-sm shadow-md cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
          </button>
        </div>

        {/* Admin Confirmation Modal for Ticket Deletion */}
        {showDeleteModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#0f172a] border border-red-500/40 p-6 space-y-4 shadow-2xl">
              <div className="flex items-center gap-2.5 text-red-400">
                <AlertOctagon className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-slate-100">Confirm Ticket Deletion</h3>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">
                This action is <strong className="text-red-300">permanent and irreversible</strong>. It will delete complaint{' '}
                <span className="font-mono font-bold text-cyan-300">{complaint.complaintId}</span> and linked attachments.
              </p>

              <div className="space-y-1.5 text-sm">
                <label className="block text-slate-300">
                  Type <span className="font-mono font-bold text-slate-100 select-all">{complaint.complaintId}</span> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmId}
                  onChange={(e) => setDeleteConfirmId(e.target.value)}
                  placeholder={complaint.complaintId}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-slate-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              {deleteError && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-xs">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={deleting}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteTicket}
                  disabled={deleteConfirmId.trim() !== complaint.complaintId || deleting}
                  className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deleting ? 'Deleting...' : 'Permanently Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
