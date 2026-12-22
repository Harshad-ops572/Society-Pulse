'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '@/components/LanguageContext';
import { isPlaceholderPhone } from '@/lib/validators';
import {
  Sparkles,
  Zap,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
  UserCheck,
  Droplets,
  Layers,
  Car,
  Volume2,
  Trash2,
  Shield,
  Wrench,
  Languages,
  PhoneCall,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { ComplaintCategory, UrgencyLevel } from '@/types';

const CATEGORY_ICONS: Record<ComplaintCategory, React.ComponentType<{ className?: string }>> = {
  water: Droplets,
  lift: Layers,
  parking: Car,
  noise: Volume2,
  cleaning: Trash2,
  electrical: Zap,
  security: Shield,
  other: Wrench,
};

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

interface HelplineContact {
  name: string;
  role: string;
  phone: string;
}

interface TriageDemoData {
  language: 'en' | 'hi' | 'hinglish';
  translatedText: string;
  summary: string;
  category: ComplaintCategory;
  urgency: UrgencyLevel;
  urgencyScore: number;
  urgencyReason: string;
  isSafetyRisk: boolean;
  confidence?: number;
  aiSource?: 'gemini' | 'heuristic';
  scoreFactors?: string[];
  suggestedAssigneeRole: string;
  suggestedAction: string;
  isSample?: boolean;
}

export default function LiveTriageDemo() {
  const { t, language } = useLanguage();

  const sampleChips = [
    { label: t.demoChipLiftLabel, text: 'lift band hai, koi andar fasa hua hai, B wing' },
    { label: t.demoChipWaterLabel, text: 'pani 2 din se nahi aa raha, flat A-302' },
    { label: t.demoChipParkingLabel, text: 'parking me kisi ne gaadi khadi kar di hai, meri gaadi nahi nikal rahi' },
    { label: t.demoChipNoiseLabel, text: 'Music bahut loud hai raat ko 1 baje tak, C-101' },
    { label: t.demoChipSarcasmLabel, text: 'Wah kya amazing service hai, 3 din se lift band hai' },
    { label: t.demoChipChatterLabel, text: 'Good morning everyone! Have a great day' },
    { label: t.demoChipMixedLabel, text: 'Tower B की लिफ्ट 4th floor pe stuck hai, koi andar फंसा है!' },
  ];

  const [inputText, setInputText] = useState(sampleChips[0].text);
  const [lastSubmittedText, setLastSubmittedText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TriageDemoData | null>(null);

  // Client-side human override (demo only — nothing saved)
  const [overrideCategory, setOverrideCategory] = useState<ComplaintCategory | null>(null);
  const [overrideUrgency, setOverrideUrgency] = useState<UrgencyLevel | null>(null);

  // Rate limit countdown state
  const [retrySecondsLeft, setRetrySecondsLeft] = useState(0);

  // Configured society emergency contacts from Settings (hidden if none exist)
  const [helplineContacts, setHelplineContacts] = useState<HelplineContact[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.helpline)) return;
        const valid = (data.helpline as HelplineContact[]).filter(
          (entry) => entry && !isPlaceholderPhone(entry.phone)
        );
        setHelplineContacts(valid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (retrySecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setRetrySecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retrySecondsLeft]);

  const mapErrorCode = (code: string | undefined, fallback: string, seconds?: number) => {
    switch (code) {
      case 'RATE_LIMITED':
        return t.demoErrorRateLimit.replace('{seconds}', String(seconds ?? 60));
      case 'TOO_SHORT':
        return t.demoErrorTooShort;
      case 'TOO_LONG':
        return t.demoErrorTooLong;
      case 'INVALID_INPUT':
        return t.demoErrorInvalid;
      case 'SERVER_ERROR':
        return t.demoErrorServer;
      default:
        return fallback;
    }
  };

  const handleTriage = async (customText?: string) => {
    if (retrySecondsLeft > 0) return;
    const textToTriage = (customText ?? inputText).trim();
    if (!textToTriage) return;

    setLoading(true);
    setError(null);
    setLastSubmittedText(textToTriage);
    setOverrideCategory(null);
    setOverrideUrgency(null);

    try {
      const res = await fetch('/api/public/triage-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToTriage, lang: language }),
      });

      const data = await res.json();
      if (res.status === 429) {
        const headerRetry = Number(res.headers.get('Retry-After'));
        const waitSec =
          typeof data.retryAfter === 'number' && data.retryAfter > 0
            ? Math.ceil(data.retryAfter)
            : Number.isFinite(headerRetry) && headerRetry > 0
            ? Math.ceil(headerRetry)
            : 60;
        setRetrySecondsLeft(waitSec);
        setError(mapErrorCode('RATE_LIMITED', data.error || t.demoErrorServer, waitSec));
        return;
      }

      if (!res.ok) {
        setError(mapErrorCode(data.errorCode, data.error || t.demoErrorServer));
        return;
      }

      setResult(data.result as TriageDemoData);
    } catch {
      setError(t.demoErrorNetwork);
    } finally {
      setLoading(false);
    }
  };

  const getUrgencyColor = (urgency: UrgencyLevel) => {
    switch (urgency) {
      case 'critical':
        return 'bg-red-500/15 text-red-300 border-red-500/35';
      case 'high':
        return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
      case 'medium':
        return 'bg-yellow-500/15 text-yellow-300 border-yellow-500/35';
      default:
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    }
  };

  const getCategoryLabel = (cat: ComplaintCategory): string => {
    const map: Record<ComplaintCategory, string> = {
      water: t.catWater,
      lift: t.catLift,
      parking: t.catParking,
      noise: t.catNoise,
      cleaning: t.catCleaning,
      electrical: t.catElectrical,
      security: t.catSecurity,
      other: t.catOther,
    };
    return map[cat] || cat;
  };

  const effectiveCategory: ComplaintCategory = overrideCategory ?? result?.category ?? 'other';
  const effectiveUrgency: UrgencyLevel = overrideUrgency ?? result?.urgency ?? 'medium';
  const isOverridden = overrideCategory !== null || overrideUrgency !== null;
  const CategoryIcon = CATEGORY_ICONS[effectiveCategory] || Wrench;

  const confidencePercent =
    typeof result?.confidence === 'number' ? Math.round(result.confidence * 100) : null;
  const isLowConfidence = typeof result?.confidence === 'number' && result.confidence < 0.6;
  const showEmergencyBanner =
    Boolean(result) &&
    (effectiveUrgency === 'critical' || Boolean(result?.isSafetyRisk)) &&
    helplineContacts.length > 0;

  return (
    <section id="try-triage" className="w-full max-w-5xl mx-auto py-16 px-4 sm:px-6 scroll-mt-20">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-56 h-56 bg-cyan-500/8 rounded-full blur-[80px] pointer-events-none" />

        {/* Header */}
        <div className="mb-6 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>{t.demoBadge}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight">
            {t.demoTitle}
          </h2>
          <p className="text-base text-slate-300">{t.demoSubtitle}</p>
        </div>

        {/* Sample chips */}
        <div className="mb-4">
          <p className="text-sm font-semibold text-slate-300 mb-2">{t.demoSampleLabel}</p>
          <div className="flex flex-wrap gap-2">
            {sampleChips.map((chip) => {
              const isActive = lastSubmittedText === chip.text;
              return (
                <button
                  key={chip.text}
                  type="button"
                  disabled={loading || retrySecondsLeft > 0}
                  aria-pressed={isActive}
                  onClick={() => {
                    setInputText(chip.text);
                    void handleTriage(chip.text);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium border transition-all text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                      : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Input box */}
        <div className="space-y-3">
          <div className="relative">
            <textarea
              rows={3}
              value={inputText}
              maxLength={300}
              onChange={(e) => setInputText(e.target.value)}
              aria-label={t.demoTextareaLabel}
              placeholder={t.demoTextareaPlaceholder}
              className="w-full px-4 py-3 rounded-2xl bg-black/40 border border-white/15 text-slate-100 placeholder:text-slate-400 text-base focus:outline-none focus:ring-2 focus:ring-cyan-500/50 resize-none transition-all"
            />
            <div className="absolute right-3 bottom-3 text-xs text-slate-400 font-mono">
              {inputText.length}/300
            </div>
          </div>

          {retrySecondsLeft > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-sm flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{t.demoRateLimitWait.replace('{seconds}', String(retrySecondsLeft))}</span>
            </div>
          )}

          {error && retrySecondsLeft === 0 && (
            <div
              role="alert"
              aria-live="polite"
              className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
            <p className="text-sm text-slate-300">{t.demoFooterNote}</p>

            <button
              type="button"
              onClick={() => void handleTriage()}
              disabled={loading || !inputText.trim() || retrySecondsLeft > 0}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>{t.demoBtnTriaging}</span>
                </>
              ) : retrySecondsLeft > 0 ? (
                <span>{retrySecondsLeft}s</span>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{t.demoBtnTriage}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Result Region */}
        <div aria-live="polite" aria-atomic="false">
          <AnimatePresence>
            {result && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
                className="mt-6 p-5 sm:p-6 rounded-2xl bg-black/40 border border-white/10 space-y-5"
              >
                {/* Emergency banner (ONLY shown when critical/safety risk AND Settings helplines exist) */}
                {showEmergencyBanner && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl bg-red-950/80 border border-red-500/60 text-red-50 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1">
                        <p className="text-sm sm:text-base font-extrabold text-white">
                          {t.demoEmergencyTitle}
                        </p>
                        <p className="text-sm text-red-100 leading-relaxed">{t.demoEmergencyDesc}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {helplineContacts.map((contact, idx) => (
                        <a
                          key={`${contact.name}-${idx}`}
                          href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm transition-colors"
                        >
                          <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{contact.name}:</span>
                          <span className="font-mono">{contact.phone}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Result Header & Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-100">{t.demoResultTitle}</span>
                    {(result.isSample || result.aiSource === 'heuristic') && (
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {t.demoFallbackBadge}
                      </span>
                    )}
                    {isOverridden && (
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/35">
                        {t.demoOverrideBadge}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-xs font-semibold text-slate-200">
                      <Languages className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                      <span className="capitalize">{result.language}</span>
                    </span>

                    {confidencePercent !== null && (
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-bold border ${
                          isLowConfidence
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {t.demoConfidenceLabel}: {confidencePercent}%
                      </span>
                    )}

                    {result.isSafetyRisk && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-500/20 border border-red-500/40 text-xs font-bold text-red-300">
                        <ShieldAlert className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                        <span>{t.demoSafetyBadge}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Low confidence human-review notice */}
                {isLowConfidence && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-sm flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="font-semibold">{t.demoLowConfidenceBadge}</span>
                  </div>
                )}

                {/* Result Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* 1. Category */}
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                      {t.demoCategoryLabel}
                    </span>
                    <div className="flex items-center gap-2 text-base font-bold text-slate-100">
                      <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-400">
                        <CategoryIcon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <span>{getCategoryLabel(effectiveCategory)}</span>
                    </div>
                  </div>

                  {/* 2. Urgency + Gauge */}
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                      {t.demoUrgencyLabel}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold uppercase border ${getUrgencyColor(
                          effectiveUrgency
                        )}`}
                      >
                        {effectiveUrgency}
                      </span>
                      <span className="text-xs font-mono font-bold text-cyan-300">
                        {t.demoScoreLabel}: {result.urgencyScore}/100
                      </span>
                    </div>
                    <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          result.urgencyScore > 80
                            ? 'bg-red-500'
                            : result.urgencyScore > 60
                            ? 'bg-orange-500'
                            : result.urgencyScore > 35
                            ? 'bg-yellow-400'
                            : 'bg-emerald-400'
                        }`}
                        style={{ width: `${result.urgencyScore}%` }}
                      />
                    </div>
                  </div>

                  {/* 3. Assignee Role (no truncate!) */}
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                      {t.demoAssigneeLabel}
                    </span>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-100 capitalize">
                      <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>
                        {result.suggestedAssigneeRole} {t.demoTeamSuffix}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed break-words">
                      {result.suggestedAction}
                    </p>
                  </div>
                </div>

                {/* Translation, Rationale & Score Factors */}
                <div className="space-y-3 pt-3 border-t border-white/10 text-sm">
                  <div>
                    <span className="text-slate-300 font-semibold block">
                      {t.demoTranslationLabel}:
                    </span>
                    <p className="text-slate-100 italic mt-1 bg-black/25 p-2.5 rounded-lg border border-white/10 font-mono">
                      &ldquo;{result.translatedText}&rdquo;
                    </p>
                  </div>

                  <div>
                    <span className="text-slate-300 font-semibold block">
                      {t.demoRationaleLabel}:
                    </span>
                    <p className="text-slate-200 mt-0.5 leading-relaxed">{result.urgencyReason}</p>
                  </div>

                  {result.scoreFactors && result.scoreFactors.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                      <span className="text-xs font-bold text-slate-200 uppercase tracking-wider block">
                        {t.demoWhyScoreLabel}
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-sm text-slate-300">
                        {result.scoreFactors.map((factor, idx) => (
                          <li key={idx}>{factor}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Client-side Human Override Demo Control */}
                <div className="p-4 rounded-xl bg-violet-950/25 border border-violet-500/25 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                      <SlidersHorizontal className="w-4 h-4 text-violet-400" aria-hidden="true" />
                      <span>{t.demoOverrideHeading}</span>
                    </div>
                    {isOverridden && (
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideCategory(null);
                          setOverrideUrgency(null);
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.demoOverrideReset}</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-300">{t.demoOverrideNote}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="demo-override-category" className="block text-xs font-semibold text-slate-300 mb-1">
                        {t.demoCategoryLabel}
                      </label>
                      <select
                        id="demo-override-category"
                        value={effectiveCategory}
                        onChange={(e) => setOverrideCategory(e.target.value as ComplaintCategory)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400 cursor-pointer"
                      >
                        {ALL_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {getCategoryLabel(cat)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="demo-override-urgency" className="block text-xs font-semibold text-slate-300 mb-1">
                        {t.demoUrgencyLabel}
                      </label>
                      <select
                        id="demo-override-urgency"
                        value={effectiveUrgency}
                        onChange={(e) => setOverrideUrgency(e.target.value as UrgencyLevel)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-sm text-slate-100 capitalize focus:outline-none focus:ring-2 focus:ring-violet-400 cursor-pointer"
                      >
                        {ALL_URGENCIES.map((urg) => (
                          <option key={urg} value={urg} className="capitalize">
                            {urg}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Bottom CTA to Report */}
                <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <span className="text-sm text-slate-300">{t.demoBottomPrompt}</span>
                  <Link
                    href={`/report?text=${encodeURIComponent(inputText)}`}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-bold text-sm flex items-center justify-center gap-1.5 transition-all"
                  >
                    <span>{t.demoBottomCta}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
