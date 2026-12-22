'use client';

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MotionConfig, motion } from 'framer-motion';
import { useLanguage } from '@/components/LanguageContext';
import HeroPoster from '@/components/3d/HeroPoster';
import {
  ShieldAlert,
  ArrowRight,
  ArrowDown,
  Lock,
  EyeOff,
  CheckCircle2,
  ServerOff,
  Shield,
  MessageSquarePlus,
  Sparkles,
  ClipboardCheck,
  UserCheck,
  LogIn,
  BadgeCheck,
  Activity,
  Search,
} from 'lucide-react';

// Optional background-only 3D scene — never blocks first paint, mounted on idle
const HeroScene = dynamic(() => import('@/components/3d/HeroScene'), {
  ssr: false,
  loading: () => null,
});

// Lazy-load below-the-fold interactive landing sections with reserved heights to avoid CLS
const ChaosToClarity = dynamic(() => import('@/components/landing/ChaosToClarity'), {
  loading: () => (
    <div className="w-full min-h-[700px] section-band border-y" aria-hidden="true" />
  ),
});

const LiveTriageDemo = dynamic(() => import('@/components/landing/LiveTriageDemo'), {
  loading: () => (
    <div className="w-full max-w-5xl mx-auto py-16 px-4 sm:px-6 min-h-[460px]" aria-hidden="true" />
  ),
});

interface PublicStats {
  activeIssues: number | null;
  resolvedThisMonth: number | null;
  avgResolutionHours: number | null;
  satisfactionPercent: number | null;
  isDemoData: boolean;
  hasDemoData: boolean;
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

function getAllow3DSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.innerWidth < 768;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  const isLowMemory = typeof memory === 'number' && memory <= 4;
  return !reducedMotion && !isMobile && !isLowMemory;
}

export default function LandingClient() {
  const { t, language } = useLanguage();
  const router = useRouter();

  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);
  const [mount3D, setMount3D] = useState(false);
  const [demoLoginLoading, setDemoLoginLoading] = useState(false);

  const allow3D = useSyncExternalStore(subscribeMedia, getAllow3DSnapshot, () => false);

  // Mount optional 3D hero only after the main thread is idle
  useEffect(() => {
    if (!allow3D) return;
    type IdleWin = Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const w = window as IdleWin;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(() => setMount3D(true), { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setMount3D(true), 250);
    return () => window.clearTimeout(timer);
  }, [allow3D]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success) return;
        setStats({
          activeIssues: data.activeIssues,
          resolvedThisMonth: data.resolvedThisMonth,
          avgResolutionHours: data.avgResolutionHours,
          satisfactionPercent: data.satisfactionPercent,
          isDemoData: Boolean(data.isDemoData),
          hasDemoData: Boolean(data.hasDemoData),
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleDemoRoleLogin = async () => {
    setDemoLoginLoading(true);
    try {
      const res = await fetch('/api/auth/demo-login', { method: 'POST' });
      if (!res.ok) {
        router.push('/login');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      router.push('/login');
    } finally {
      setDemoLoginLoading(false);
    }
  };

  const scrollToTriage = () => {
    const el = document.getElementById('chaos-to-clarity');
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  const steps = [
    {
      icon: MessageSquarePlus,
      title: t.howStep1Title,
      desc: t.howStep1Desc,
      accent: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
    },
    {
      icon: Sparkles,
      title: t.howStep2Title,
      desc: t.howStep2Desc,
      accent: 'bg-violet-500/15 border-violet-500/30 text-violet-400',
    },
    {
      icon: ClipboardCheck,
      title: t.howStep3Title,
      desc: t.howStep3Desc,
      accent: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
    },
  ];

  const trustItems = [
    {
      icon: Lock,
      title: t.trustItem1Title,
      desc: t.trustItem1Desc,
      accent: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
    },
    {
      icon: EyeOff,
      title: t.trustItem2Title,
      desc: t.trustItem2Desc,
      accent: 'bg-violet-500/15 border-violet-500/30 text-violet-400',
    },
    {
      icon: CheckCircle2,
      title: t.trustItem3Title,
      desc: t.trustItem3Desc,
      accent: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
    },
    {
      icon: ServerOff,
      title: t.trustItem4Title,
      desc: t.trustItem4Desc,
      accent: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col w-full overflow-x-hidden">
        {/* 1. HERO: Single primary CTA + secondary CTA, optional 3D background */}
        <section className="relative w-full min-h-[560px] sm:min-h-[620px] flex items-center overflow-hidden">
          {/* Always paint lightweight HeroPoster first so 3D never blocks first paint */}
          <div className="absolute inset-0 z-0" aria-hidden="true">
            <HeroPoster />
            {allow3D && mount3D && (
              <div
                className={`absolute inset-0 transition-opacity duration-700 ${
                  sceneReady ? 'opacity-75' : 'opacity-0 pointer-events-none'
                }`}
              >
                <HeroScene onLoaded={() => setSceneReady(true)} />
              </div>
            )}
            {/* Readability veil so text always meets WCAG AA contrast in both themes */}
            <div className="absolute inset-0 hero-veil pointer-events-none" />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 w-full">
            <div className="max-w-2xl space-y-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-cyan-300 text-xs font-semibold uppercase tracking-wider"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t.tagline}</span>
              </motion.div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-5xl font-black text-slate-100 tracking-tight leading-[1.12]">
                  {t.heroTitle}
                </h1>
                <p lang="hi" className="text-base sm:text-lg font-semibold text-cyan-300">
                  {t.hindiSubline}
                </p>
              </div>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                {t.heroDescription}
              </p>

              {/* Single primary CTA + secondary CTA */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                <Link
                  href="/report"
                  className="min-h-[48px] px-7 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:opacity-95 text-white font-bold text-base shadow-lg transition-all flex items-center justify-center gap-2 group"
                >
                  <ShieldAlert className="w-5 h-5" />
                  <span>{t.heroReportCta}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                <button
                  type="button"
                  onClick={scrollToTriage}
                  className="min-h-[48px] px-6 py-3 rounded-xl glass-panel hover:bg-white/15 text-slate-100 font-semibold text-base transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{t.heroSecondaryCta}</span>
                  <ArrowDown className="w-4 h-4 text-cyan-400" />
                </button>
              </div>

              {/* Compact live telemetry line with Demo badge / empty state */}
              <div className="pt-4 border-t border-white/15 space-y-2">
                <div className="flex flex-wrap items-center gap-3 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                    <Activity className="w-4 h-4 text-cyan-400" />
                    {language === 'hi' ? 'सोसायटी स्थिति' : 'Society status'}
                  </span>
                  {(stats?.isDemoData || stats?.hasDemoData) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      {stats.isDemoData ? t.demoDataBadge : t.mixedDemoDataBadge}
                    </span>
                  )}
                </div>

                {!statsLoading && stats?.activeIssues === 0 && !stats.isDemoData ? (
                  <p className="text-base font-semibold text-emerald-300">
                    {t.noOpenIssuesTitle}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm sm:text-base">
                    <span>
                      <strong className="font-mono text-cyan-300">
                        {statsLoading ? '…' : stats?.activeIssues ?? '—'}
                      </strong>{' '}
                      <span className="text-slate-300">{t.statOpen}</span>
                    </span>
                    <span>
                      <strong className="font-mono text-emerald-300">
                        {statsLoading ? '…' : stats?.resolvedThisMonth ?? '—'}
                      </strong>{' '}
                      <span className="text-slate-300">{t.statResolved}</span>
                    </span>
                    <span>
                      <strong className="font-mono text-amber-300">
                        {statsLoading
                          ? '…'
                          : stats?.avgResolutionHours !== null && stats?.avgResolutionHours !== undefined
                          ? `${stats.avgResolutionHours}h`
                          : '—'}
                      </strong>{' '}
                      <span className="text-slate-300">{t.statAvgTime}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. CHAOS TO CLARITY (12 messages → 3 tickets) directly under Hero */}
        <div className="below-fold-tall">
          <ChaosToClarity />
        </div>

        {/* 3. LIVE TRIAGE DEMO SANDBOX */}
        <div className="below-fold-section">
          <LiveTriageDemo />
        </div>

        {/* 4. HOW IT WORKS IN 3 STEPS */}
        <section className="below-fold-section w-full py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10">
          <div className="text-center max-w-2xl mx-auto space-y-2 mb-10">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight">
              {t.howItWorksTitle}
            </h2>
            <p className="text-base text-slate-300">{t.howItWorksSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="glass-panel rounded-2xl p-6 space-y-3"
                >
                  <div
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center ${step.accent}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-100">{step.title}</h3>
                  <p className="text-base text-slate-300 leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. PRIVACY & TRUST SECTION */}
        <section className="below-fold-section w-full py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-white/10">
          <div className="glass-panel rounded-3xl p-8 sm:p-12 shadow-xl space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                <Shield className="w-3.5 h-3.5" />
                <span>{t.trustBadge}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight">
                {t.trustTitle}
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">{t.trustSubtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {trustItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-3"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center ${item.accent}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-100">{item.title}</h3>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. FINAL RESIDENT CTA */}
        <section className="below-fold-section w-full py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
          <div className="glass-panel rounded-3xl p-8 sm:p-12 border border-cyan-500/25 shadow-xl space-y-5">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight">
              {t.finalCtaTitle}
            </h2>
            <p className="text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
              {t.finalCtaDesc}
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5 pt-2">
              <Link
                href="/report"
                className="min-h-[48px] px-8 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:opacity-95 text-white font-bold text-base shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <span>{t.heroReportCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/track"
                className="min-h-[48px] px-7 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-100 font-semibold text-base border border-white/15 transition-colors flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4 text-violet-400" />
                <span>{t.heroTrackCta}</span>
              </Link>
            </div>
          </div>
        </section>

        {/* SEPARATE "FOR COMMITTEES" AREA (keeps evaluators & admins separate from resident flow) */}
        <section
          aria-labelledby="for-committees-heading"
          className="below-fold-section w-full py-14 px-4 sm:px-6 lg:px-8 section-band border-t"
        >
          <div className="max-w-5xl mx-auto glass-panel rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-bold uppercase tracking-wider">
                {t.forCommitteesBadge}
              </span>
              <h2
                id="for-committees-heading"
                className="text-xl sm:text-2xl font-bold text-slate-100"
              >
                {t.forCommitteesTitle}
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">
                {t.forCommitteesDesc}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto shrink-0">
              <button
                type="button"
                onClick={handleDemoRoleLogin}
                disabled={demoLoginLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold text-sm border border-cyan-500/35 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <UserCheck className="w-4 h-4" />
                <span>{demoLoginLoading ? t.enteringDemo : t.tryAsCommittee}</span>
              </button>

              <Link
                href="/login"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-100 font-semibold text-sm border border-white/15 transition-colors flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4 text-violet-400" />
                <span>{t.committeeLoginCta}</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
