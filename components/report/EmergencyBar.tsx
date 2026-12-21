'use client';

import React, { useEffect, useState } from 'react';
import { useLanguage } from '@/components/LanguageContext';
import { isPlaceholderPhone } from '@/lib/validators';
import { PhoneCall, AlertOctagon } from 'lucide-react';

export interface HelplineContact {
  name: string;
  role: string;
  phone: string;
}

interface EmergencyBarProps {
  /** Emphasized variant shown when triage detects critical / safety risk */
  variant?: 'default' | 'alerted';
  /** Optional callback to share loaded contacts with parent */
  onContactsLoaded?: (contacts: HelplineContact[]) => void;
}

const INDIA_EMERGENCY_FALLBACK: HelplineContact[] = [
  { name: 'National Emergency', role: 'Police / Fire / Ambulance', phone: '112' },
  { name: 'Fire Brigade', role: 'Fire Emergency', phone: '101' },
];

export default function EmergencyBar({ variant = 'default', onContactsLoaded }: EmergencyBarProps) {
  const { language } = useLanguage();
  const [contacts, setContacts] = useState<HelplineContact[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/public/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const valid: HelplineContact[] = Array.isArray(data?.helpline)
          ? (data.helpline as HelplineContact[]).filter((c) => c && !isPlaceholderPhone(c.phone))
          : [];
        setContacts(valid);
        setLoaded(true);
        onContactsLoaded?.(valid);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayContacts = contacts.length > 0 ? contacts : INDIA_EMERGENCY_FALLBACK;
  const usingNationalFallback = loaded && contacts.length === 0;

  return (
    <div
      role={variant === 'alerted' ? 'alert' : 'region'}
      aria-label={language === 'hi' ? 'आपातकालीन संपर्क' : 'Emergency contacts'}
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
        variant === 'alerted'
          ? 'bg-red-950/75 border-red-500/60 text-red-50'
          : 'bg-red-950/50 border-red-500/45 text-red-50'
      }`}
    >
      <div className="flex items-start gap-3">
        <AlertOctagon className="w-6 h-6 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-white leading-snug">
            {variant === 'alerted'
              ? language === 'hi'
                ? 'कमेटी को सूचित कर दिया गया है — अभी कॉल करें'
                : 'Committee has been alerted — Call now if unsafe'
              : language === 'hi'
              ? 'आपातकाल? अभी कॉल करें (एआई की प्रतीक्षा न करें)'
              : 'Emergency? Call now — do not wait for AI triage'}
          </h2>
          <p className="text-sm text-red-100 leading-relaxed">
            {language === 'hi'
              ? 'लिफ्ट में फँसना, आग, गैस रिसाव या बिजली की स्पार्किंग के लिए सीधे कॉल करें।'
              : 'For lift entrapment, fire, gas leak, or electrical sparking, call directly right away.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5 pt-1">
        {displayContacts.map((contact, idx) => (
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

      {usingNationalFallback && (
        <p className="text-xs text-red-200/90">
          {language === 'hi'
            ? 'सोसायटी सुरक्षा/लिफ्ट नंबर अभी सेट नहीं हैं। भारत के आधिकारिक आपातकालीन नंबर ऊपर दिखाए गए हैं।'
            : 'Society Security/Lift AMC numbers are not yet configured in Admin Settings. Showing official India emergency numbers.'}
        </p>
      )}
    </div>
  );
}
