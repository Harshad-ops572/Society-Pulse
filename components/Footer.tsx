'use client';

import React from 'react';
import Link from 'next/link';
import { useLanguage } from './LanguageContext';
import { isPlaceholderPhone } from '@/lib/validators';
import { Sparkles, PhoneCall, ShieldCheck } from 'lucide-react';

interface HelplineItem {
  name: string;
  role: string;
  phone: string;
}

export default function Footer() {
  const { t, language } = useLanguage();
  const [helplineList, setHelplineList] = React.useState<HelplineItem[]>([]);

  React.useEffect(() => {
    fetch('/api/public/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.helpline)) {
          const valid = (data.helpline as HelplineItem[]).filter(
            (h) => h && !isPlaceholderPhone(h.phone)
          );
          setHelplineList(valid);
        }
      })
      .catch(() => {});
  }, []);

  const hasHelplines = helplineList.length > 0;

  return (
    <footer className="border-t border-slate-200 dark:border-white/10 border-white/10 bg-[#080c18] footer-surface text-slate-400 text-sm py-10 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className={`grid grid-cols-1 gap-8 mb-8 ${
            hasHelplines ? 'md:grid-cols-4' : 'md:grid-cols-3'
          }`}
        >
          {/* Brand */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-600 to-violet-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-base text-slate-100">{t.appName}</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-sm">
              {t.footerTagline}
            </p>
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>{t.footerStatus}</span>
            </div>
          </div>

          {/* Quick links */}
          <div className="space-y-2">
            <p className="text-slate-100 font-semibold text-xs tracking-wider uppercase">
              {t.footerQuickActions}
            </p>
            <ul className="space-y-1">
              <li>
                <Link
                  href="/report"
                  className="inline-flex items-center min-h-[44px] md:min-h-0 md:py-1 hover:text-cyan-400 transition-colors"
                >
                  {t.navReport}
                </Link>
              </li>
              <li>
                <Link
                  href="/track"
                  className="inline-flex items-center min-h-[44px] md:min-h-0 md:py-1 hover:text-cyan-400 transition-colors"
                >
                  {t.navTrack}
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="inline-flex items-center min-h-[44px] md:min-h-0 md:py-1 hover:text-cyan-400 transition-colors"
                >
                  {t.navLogin}
                </Link>
              </li>
            </ul>
          </div>

          {/* Society Helpline (hidden entirely when no valid numbers are configured) */}
          {hasHelplines && (
            <div className="space-y-2">
              <p className="text-slate-100 font-semibold text-xs tracking-wider uppercase">
                {t.footerHelplineTitle}
              </p>
              <ul className="space-y-1 text-slate-300 text-sm">
                {helplineList.map((item, idx) => (
                  <li key={`${item.name}-${idx}`}>
                    <a
                      href={`tel:${item.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-2 min-h-[44px] md:min-h-0 md:py-1 hover:text-cyan-400 transition-colors"
                    >
                      <PhoneCall className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>
                        {item.name}:{' '}
                        <strong className="text-slate-100 font-mono">{item.phone}</strong>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Society Notice */}
          <div className="space-y-2">
            <p className="text-slate-100 font-semibold text-xs tracking-wider uppercase flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              {t.footerPrivacyTitle}
            </p>
            <p className="text-slate-300 text-sm leading-relaxed">
              {t.footerPrivacyDesc}
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-400 text-xs">
          <p>
            © {new Date().getFullYear()} SocietyPulse.{' '}
            {language === 'hi' ? 'आवासीय समुदायों के लिए निर्मित।' : 'Built for residential communities.'}
          </p>
          <p>{t.footerBottomNote}</p>
        </div>
      </div>
    </footer>
  );
}
