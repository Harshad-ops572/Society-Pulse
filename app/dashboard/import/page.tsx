'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  FileText,
  Upload,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Layers,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageSquare,
  ShieldAlert,
  Loader2,
  Split,
} from 'lucide-react';
import { SAMPLE_WHATSAPP_CHAT } from '@/lib/whatsappParser';
import { CandidateImportTicket } from '@/app/api/import/whatsapp/route';
import { useLanguage } from '@/components/LanguageContext';
import { ComplaintCategory, UrgencyLevel } from '@/types';

const MAX_IMPORT_BYTES = 200 * 1024;
const ALL_CATEGORIES: ComplaintCategory[] = [
  'water',
  'lift',
  'parking',
  'noise',
  'cleaning',
  'electrical',
  'security',
  'other',
];
const ALL_URGENCIES: UrgencyLevel[] = ['critical', 'high', 'medium', 'low'];
const WING_OPTIONS = ['Common/Unknown', ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))];

const URGENCY_SCORES: Record<UrgencyLevel, number> = {
  critical: 92,
  high: 78,
  medium: 55,
  low: 25,
};

type DuplicateDecision = 'create' | 'skip';

export default function WhatsAppImportPage() {
  const { t } = useLanguage();

  // Input states
  const [chatText, setChatText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Review states
  const [candidates, setCandidates] = useState<CandidateImportTicket[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [duplicateDecisions, setDuplicateDecisions] = useState<Record<string, DuplicateDecision>>({});
  const [resolveChecks, setResolveChecks] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<'gemini' | 'heuristic' | null>(null);
  const [stats, setStats] = useState<{
    totalMessages: number;
    noiseSkipped: number;
    complaintsFound: number;
    possibleDuplicatesCount: number;
    criticalCount: number;
    duplicatesMerged: number;
  } | null>(null);

  // Persistence & Undo states
  const [isSaving, setIsSaving] = useState(false);
  const [savedBatchId, setSavedBatchId] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState<number>(0);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoSuccess, setUndoSuccess] = useState(false);
  const [undoMessage, setUndoMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const textBytes = useMemo(() => new TextEncoder().encode(chatText).length, [chatText]);

  const handleFileUpload = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.txt')) {
      setParseError(t.importErrTxtOnly);
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setParseError(t.importErrSize);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = typeof e.target?.result === 'string' ? e.target.result : '';
      if (content) {
        setChatText(content);
        setParseError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleParse = async (retryCount = 0) => {
    if (!chatText.trim()) {
      setParseError(t.importErrEmpty);
      return;
    }
    if (textBytes > MAX_IMPORT_BYTES) {
      setParseError(t.importErrSize);
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setSaveError(null);

    try {
      const res = await fetch('/api/import/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chatText }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status >= 500 && retryCount === 0) {
          return handleParse(1);
        }
        throw new Error(data.error || 'Failed to extract complaints from chat export.');
      }

      const incoming = (data.candidates || []) as CandidateImportTicket[];
      setCandidates(incoming);
      setStats({
        totalMessages: data.stats?.totalMessages ?? 0,
        noiseSkipped: data.stats?.noiseSkipped ?? 0,
        complaintsFound: incoming.length,
        possibleDuplicatesCount: data.stats?.possibleDuplicatesCount ?? 0,
        criticalCount: data.stats?.criticalCount ?? 0,
        duplicatesMerged: data.stats?.duplicatesMerged ?? 0,
      });
      setAiSource(data.aiSource === 'gemini' ? 'gemini' : 'heuristic');
      setSelectedIds(new Set(incoming.map((c) => c.candidateId)));

      // Default every possible duplicate to "Create anyway" (never drop silently)
      const initialDecisions: Record<string, DuplicateDecision> = {};
      for (const c of incoming) {
        if (c.possibleDuplicate) {
          initialDecisions[c.candidateId] = 'create';
        }
      }
      setDuplicateDecisions(initialDecisions);
      // Likely resolved always defaults to UNCHECKED
      setResolveChecks({});
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : t.errorOccurred);
    } finally {
      setIsParsing(false);
    }
  };

  const activeCandidatesToImport = useMemo(
    () =>
      candidates.filter(
        (c) => selectedIds.has(c.candidateId) && duplicateDecisions[c.candidateId] !== 'skip'
      ),
    [candidates, selectedIds, duplicateDecisions]
  );

  const toggleSelectAll = () => {
    if (selectedIds.size === candidates.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(candidates.map((c) => c.candidateId)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setDuplicateChoice = (id: string, choice: DuplicateDecision) => {
    setDuplicateDecisions((prev) => ({ ...prev, [id]: choice }));
    if (choice === 'create') {
      setSelectedIds((prev) => new Set(prev).add(id));
    }
  };

  const updateCandidateField = <K extends keyof CandidateImportTicket>(
    id: string,
    field: K,
    value: CandidateImportTicket[K]
  ) => {
    setCandidates((prev) =>
      prev.map((c) => {
        if (c.candidateId !== id) return c;
        if (field === 'urgency') {
          const nextUrg = value as UrgencyLevel;
          return { ...c, urgency: nextUrg, urgencyScore: URGENCY_SCORES[nextUrg] };
        }
        return { ...c, [field]: value };
      })
    );
  };

  const splitCluster = (candidateId: string) => {
    const target = candidates.find((c) => c.candidateId === candidateId);
    if (!target || target.messages.length < 2) return;

    const splitItems: CandidateImportTicket[] = target.messages.map((line, idx) => {
      const colonIdx = line.indexOf(':');
      const rawSender = colonIdx > 0 ? line.slice(0, colonIdx).replace(/\([^)]*\)/g, '').trim() : target.residentName;
      const rawText = colonIdx > 0 ? line.slice(colonIdx + 1).trim() : line;
      return {
        ...target,
        candidateId: `${target.candidateId}-S${idx + 1}`,
        summary: rawText.slice(0, 120) || target.summary,
        originalText: rawText || line,
        residentName: rawSender || target.residentName,
        reportCount: 1,
        likelyResolved: false,
        resolutionNote: undefined,
        messages: [line],
      };
    });

    setCandidates((prev) => {
      const out: CandidateImportTicket[] = [];
      for (const c of prev) {
        if (c.candidateId === candidateId) out.push(...splitItems);
        else out.push(c);
      }
      return out;
    });

    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(candidateId);
      splitItems.forEach((item) => next.add(item.candidateId));
      return next;
    });

    setStats((prev) =>
      prev
        ? {
            ...prev,
            complaintsFound: prev.complaintsFound + splitItems.length - 1,
          }
        : prev
    );
  };

  const handleSaveImport = async () => {
    setSaveError(null);
    if (activeCandidatesToImport.length === 0) {
      setSaveError(t.importErrNoSelected);
      return;
    }

    setIsSaving(true);
    const batchId = `BATCH-${Date.now().toString(36).toUpperCase()}`;

    try {
      const payloadTickets = activeCandidatesToImport.map((c) => ({
        candidateId: c.candidateId,
        summary: c.summary,
        originalText: c.originalText,
        category: c.category,
        urgency: c.urgency,
        urgencyScore: c.urgencyScore,
        wing: c.wing,
        flatNumber: c.flatNumber,
        residentName: c.residentName,
        reportCount: c.reportCount,
        likelyResolved: c.likelyResolved,
        createAsResolved: !c.isSafetyRisk && Boolean(resolveChecks[c.candidateId]),
        resolutionNote: c.resolutionNote,
        isSafetyRisk: c.isSafetyRisk,
        messages: c.messages,
      }));

      const res = await fetch('/api/import/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId,
          tickets: payloadTickets,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save imported complaints');
      }

      setSavedBatchId(batchId);
      setSavedCount(data.importedCount);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : t.errorOccurred);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUndoImport = async () => {
    if (!savedBatchId) return;
    setIsUndoing(true);
    setSaveError(null);

    try {
      const res = await fetch('/api/import/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchId: savedBatchId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to undo import');
      }

      setUndoSuccess(true);
      setUndoMessage(data.message || 'Batch rolled back.');
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : t.errorOccurred);
    } finally {
      setIsUndoing(false);
    }
  };

  const resetForm = () => {
    setCandidates([]);
    setSelectedIds(new Set());
    setDuplicateDecisions({});
    setResolveChecks({});
    setStats(null);
    setAiSource(null);
    setSavedBatchId(null);
    setSavedCount(0);
    setUndoSuccess(false);
    setUndoMessage(null);
    setSaveError(null);
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8 overflow-x-hidden">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-mono mb-1.5">
              <Link href="/dashboard" className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 hover:underline">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>{t.importBackDashboard}</span>
              </Link>
              <span>/</span>
              <span>{t.importSectionTag}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
              <MessageSquare className="w-7 h-7 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{t.importTitle}</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-300 mt-1">{t.importSubtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setChatText(SAMPLE_WHATSAPP_CHAT);
              setParseError(null);
            }}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 transition-colors flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{t.importLoadSample}</span>
          </button>
        </div>

        {/* Success / Undo State */}
        {savedBatchId && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/35 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-100">{t.importDoneTitle}</h2>
                  <p className="text-sm text-slate-300">
                    {t.importDoneDesc
                      .replace('{count}', String(savedCount))
                      .replace('{batchId}', savedBatchId)}
                  </p>
                </div>
              </div>

              {!undoSuccess ? (
                <button
                  type="button"
                  onClick={() => void handleUndoImport()}
                  disabled={isUndoing}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-red-500/15 text-red-300 border border-red-500/35 hover:bg-red-500/25 transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{isUndoing ? t.importUndoingBtn : t.importUndoBtn}</span>
                </button>
              ) : (
                <span role="status" className="text-sm text-amber-300 font-semibold">
                  {undoMessage}
                </span>
              )}
            </div>

            {saveError && (
              <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-sm text-red-200">
                {saveError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <Link
                href="/dashboard"
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white transition flex items-center justify-center gap-2"
              >
                <span>{t.importGoDashboard}</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-xl text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 transition cursor-pointer"
              >
                {t.importAnotherBtn}
              </button>
            </div>
          </div>
        )}

        {/* Step 1: Chat Input */}
        {candidates.length === 0 && !savedBatchId && (
          <div className="space-y-5">
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className="glass-panel border-2 border-dashed border-white/20 hover:border-cyan-500/40 rounded-2xl p-5 sm:p-6 transition-colors space-y-4"
            >
              <div className="flex flex-col items-center justify-center text-center space-y-2 py-2">
                <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-cyan-300">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-100">{t.importDropTitle}</h2>
                <p className="text-sm text-slate-300 max-w-lg">{t.importDropHint}</p>
                <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-slate-100 border border-white/15 transition">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>{t.importBrowseFile}</span>
                  <input
                    type="file"
                    accept=".txt"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <textarea
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={t.importPlaceholder}
                  rows={10}
                  aria-label={t.importDropTitle}
                  className="w-full rounded-xl bg-black/45 border border-white/15 p-3.5 text-sm font-mono text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono">
                  <span>{t.importLimitNote}</span>
                  <span className={textBytes > MAX_IMPORT_BYTES ? 'text-red-300 font-bold' : ''}>
                    {(textBytes / 1024).toFixed(1)} KB / 200 KB
                  </span>
                </div>
              </div>
            </div>

            {parseError && (
              <div
                role="alert"
                className="p-4 rounded-xl border border-red-500/40 bg-red-950/35 text-red-200 text-sm flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
                <span>{parseError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setChatText('');
                  setParseError(null);
                }}
                disabled={!chatText || isParsing}
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-slate-300 hover:text-white rounded-xl border border-white/10 disabled:opacity-40 cursor-pointer"
              >
                {t.importClearBtn}
              </button>
              <button
                type="button"
                onClick={() => void handleParse(0)}
                disabled={!chatText.trim() || isParsing || textBytes > MAX_IMPORT_BYTES}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t.importExtractingBtn}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>{t.importExtractBtn}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Review Screen */}
        {candidates.length > 0 && !savedBatchId && (
          <div className="space-y-5">
            {/* Summary Banner */}
            {stats && (
              <div className="glass-panel rounded-2xl border border-cyan-500/30 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs uppercase tracking-wider text-cyan-300 font-bold">
                      {t.importSummaryTag}
                    </span>
                    {aiSource && (
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                          aiSource === 'gemini'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        }`}
                      >
                        {aiSource === 'gemini' ? t.importSourceGemini : t.importSourceFallback}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 text-sm font-semibold text-slate-200 rounded-xl border border-white/15 hover:bg-white/10 transition cursor-pointer"
                    >
                      {t.importCancelBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveImport()}
                      disabled={isSaving || activeCandidatesToImport.length === 0}
                      className="min-h-[44px] flex-1 sm:flex-none px-5 py-2 text-sm font-bold rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>{t.importSavingBtn}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {t.importSaveBtn.replace(
                              '{count}',
                              String(activeCandidatesToImport.length)
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Clear Summary KPI Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-xl font-black font-mono text-slate-100 block">
                      {stats.totalMessages}
                    </span>
                    <span className="text-xs text-slate-300">{t.importStatMessages}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-xl font-black font-mono text-slate-300 block">
                      {stats.noiseSkipped}
                    </span>
                    <span className="text-xs text-slate-300">{t.importStatNoise}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-xl font-black font-mono text-emerald-300 block">
                      {candidates.length}
                    </span>
                    <span className="text-xs text-slate-300">{t.importStatTickets}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-xl font-black font-mono text-amber-300 block">
                      {candidates.filter((c) => Boolean(c.possibleDuplicate)).length}
                    </span>
                    <span className="text-xs text-slate-300">{t.importStatDuplicates}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 col-span-2 sm:col-span-1">
                    <span className="text-xl font-black font-mono text-red-300 block">
                      {candidates.filter((c) => c.urgency === 'critical').length}
                    </span>
                    <span className="text-xs text-slate-300">{t.importStatCritical}</span>
                  </div>
                </div>
              </div>
            )}

            {saveError && (
              <div role="alert" className="p-4 rounded-xl border border-red-500/40 bg-red-950/35 text-red-200 text-sm">
                {saveError}
              </div>
            )}

            {/* Ticket Review List */}
            <div className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
              <div className="p-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-black/25">
                <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 text-sm font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === candidates.length && candidates.length > 0}
                    onChange={toggleSelectAll}
                    className="w-5 h-5 rounded border-white/25 bg-black/40 text-cyan-500 focus:ring-cyan-500 cursor-pointer"
                  />
                  <span>
                    {t.importSelectAll
                      .replace('{selected}', String(selectedIds.size))
                      .replace('{total}', String(candidates.length))}
                  </span>
                </label>
                <span className="text-xs text-slate-300">{t.importEditHint}</span>
              </div>

              <div className="divide-y divide-white/10">
                {candidates.map((ticket) => {
                  const isSkippedDup = duplicateDecisions[ticket.candidateId] === 'skip';
                  const isSelected = selectedIds.has(ticket.candidateId) && !isSkippedDup;
                  const isExpanded = expandedId === ticket.candidateId;
                  const dupChoice = duplicateDecisions[ticket.candidateId] ?? 'create';

                  return (
                    <article
                      key={ticket.candidateId}
                      className={`p-4 sm:p-5 space-y-3 transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ticket ${ticket.summary}`}
                          checked={selectedIds.has(ticket.candidateId)}
                          disabled={isSkippedDup}
                          onChange={() => toggleSelect(ticket.candidateId)}
                          className="mt-1.5 w-5 h-5 rounded border-white/25 bg-black/40 text-cyan-500 focus:ring-cyan-500 cursor-pointer shrink-0"
                        />

                        <div className="flex-1 min-w-0 space-y-3">
                          {/* Read-only Possible Duplicate Warning (Skip vs Create anyway — no merge) */}
                          {ticket.possibleDuplicate && (
                            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="font-bold text-amber-200 flex items-center gap-1.5">
                                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                                  <span>
                                    {t.importPossibleDupLabel.replace(
                                      '{id}',
                                      ticket.possibleDuplicate.complaintId
                                    )}
                                  </span>
                                </span>
                                <Link
                                  href={`/track?id=${encodeURIComponent(ticket.possibleDuplicate.complaintId)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-cyan-300 hover:underline inline-flex items-center gap-1"
                                >
                                  <span>
                                    {t.importViewExisting.replace(
                                      '{id}',
                                      ticket.possibleDuplicate.complaintId
                                    )}
                                  </span>
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                              </div>

                              <div className="flex flex-wrap gap-2" role="group" aria-label="Duplicate handling choice">
                                <button
                                  type="button"
                                  aria-pressed={dupChoice === 'create'}
                                  onClick={() => setDuplicateChoice(ticket.candidateId, 'create')}
                                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                    dupChoice === 'create'
                                      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400'
                                      : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                                  }`}
                                >
                                  {t.importActionCreateAnyway}
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={dupChoice === 'skip'}
                                  onClick={() => setDuplicateChoice(ticket.candidateId, 'skip')}
                                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                    dupChoice === 'skip'
                                      ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                                      : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                                  }`}
                                >
                                  {t.importActionSkip}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Inline Badges */}
                          <div className="flex flex-wrap items-center gap-2">
                            {ticket.reportCount > 1 && (
                              <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 inline-flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {t.importReportsMerged.replace('{count}', String(ticket.reportCount))}
                                </span>
                              </span>
                            )}
                            {ticket.isSafetyRisk && (
                              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-500/20 text-red-200 border border-red-500/40 inline-flex items-center gap-1">
                                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{t.importSafetyRisk}</span>
                              </span>
                            )}
                          </div>

                          {/* Editable Summary */}
                          <div>
                            <label htmlFor={`summary-${ticket.candidateId}`} className="block text-xs text-slate-300 mb-1">
                              {t.importSummaryLabel}
                            </label>
                            <input
                              id={`summary-${ticket.candidateId}`}
                              type="text"
                              value={ticket.summary}
                              onChange={(e) =>
                                updateCandidateField(ticket.candidateId, 'summary', e.target.value)
                              }
                              className="w-full min-h-[44px] bg-black/45 border border-white/15 rounded-xl px-3 py-2 text-sm font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                            />
                          </div>

                          {/* Mobile-friendly Inline Edit Grid: Category, Urgency, Wing, Flat */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label htmlFor={`cat-${ticket.candidateId}`} className="block text-xs text-slate-300 mb-1">
                                {t.importCategoryLabel}
                              </label>
                              <select
                                id={`cat-${ticket.candidateId}`}
                                value={ticket.category}
                                onChange={(e) =>
                                  updateCandidateField(
                                    ticket.candidateId,
                                    'category',
                                    e.target.value as ComplaintCategory
                                  )
                                }
                                className="w-full min-h-[44px] bg-black/45 border border-white/15 rounded-xl text-sm px-2.5 text-slate-100 capitalize focus:outline-none focus:ring-2 focus:ring-cyan-500"
                              >
                                {ALL_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor={`urg-${ticket.candidateId}`} className="block text-xs text-slate-300 mb-1">
                                {t.importUrgencyLabel}
                              </label>
                              <select
                                id={`urg-${ticket.candidateId}`}
                                value={ticket.urgency}
                                onChange={(e) =>
                                  updateCandidateField(
                                    ticket.candidateId,
                                    'urgency',
                                    e.target.value as UrgencyLevel
                                  )
                                }
                                className="w-full min-h-[44px] bg-black/45 border border-white/15 rounded-xl text-sm px-2.5 text-slate-100 capitalize focus:outline-none focus:ring-2 focus:ring-cyan-500"
                              >
                                {ALL_URGENCIES.map((urg) => (
                                  <option key={urg} value={urg}>
                                    {urg}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor={`wing-${ticket.candidateId}`} className="block text-xs text-slate-300 mb-1">
                                {t.importWingLabel}
                              </label>
                              <select
                                id={`wing-${ticket.candidateId}`}
                                value={ticket.wing}
                                onChange={(e) =>
                                  updateCandidateField(ticket.candidateId, 'wing', e.target.value)
                                }
                                className="w-full min-h-[44px] bg-black/45 border border-white/15 rounded-xl text-sm px-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                              >
                                {WING_OPTIONS.map((w) => (
                                  <option key={w} value={w}>
                                    {w}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor={`flat-${ticket.candidateId}`} className="block text-xs text-slate-300 mb-1">
                                {t.importFlatLabel}
                              </label>
                              <input
                                id={`flat-${ticket.candidateId}`}
                                type="text"
                                value={ticket.flatNumber}
                                onChange={(e) =>
                                  updateCandidateField(ticket.candidateId, 'flatNumber', e.target.value)
                                }
                                className="w-full min-h-[44px] bg-black/45 border border-white/15 rounded-xl px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                              />
                            </div>
                          </div>

                          {/* Likely Resolved Suggestion (unchecked by default, never for safety risk) */}
                          {ticket.likelyResolved && !ticket.isSafetyRisk && (
                            <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-2 text-sm">
                              <p className="font-semibold text-emerald-300">
                                {t.importLikelyResolvedTitle}
                              </p>
                              {ticket.resolutionNote && (
                                <p className="text-xs text-slate-300 italic">{ticket.resolutionNote}</p>
                              )}
                              <label className="min-h-[44px] flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(resolveChecks[ticket.candidateId])}
                                  onChange={(e) =>
                                    setResolveChecks((prev) => ({
                                      ...prev,
                                      [ticket.candidateId]: e.target.checked,
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-white/30 bg-black/40 text-emerald-500"
                                />
                                <span>{t.importLikelyResolvedCheckbox}</span>
                              </label>
                            </div>
                          )}

                          {ticket.isSafetyRisk && ticket.likelyResolved && (
                            <p className="text-xs text-red-300">{t.importSafetyNoResolveNote}</p>
                          )}

                          {/* Expandable messages + Split cluster control */}
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedId(isExpanded ? null : ticket.candidateId)}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 border border-white/10 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                                  <span>
                                    {t.importHideMessages.replace(
                                      '{count}',
                                      String(ticket.messages.length)
                                    )}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                  <span>
                                    {t.importViewMessages.replace(
                                      '{count}',
                                      String(ticket.messages.length)
                                    )}
                                  </span>
                                </>
                              )}
                            </button>

                            {ticket.messages.length > 1 && (
                              <button
                                type="button"
                                onClick={() => splitCluster(ticket.candidateId)}
                                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-xs font-semibold text-violet-300 border border-violet-500/30 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Split className="w-4 h-4" aria-hidden="true" />
                                <span>{t.importSplitBtn}</span>
                              </button>
                            )}
                          </div>

                          {isExpanded && (
                            <div className="mt-2 space-y-2 pl-3 border-l-2 border-white/20 text-xs font-mono text-slate-200">
                              {ticket.messages.map((m, idx) => (
                                <div key={idx} className="bg-black/35 p-2.5 rounded-lg border border-white/10 break-words">
                                  {m}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
