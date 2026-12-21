'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import confetti from 'canvas-confetti';
import { useLanguage } from '@/components/LanguageContext';
import { compressImage } from '@/lib/compressImage';
import { heuristicTriage } from '@/lib/ai';
import { getUrgencyBadgeStyle } from '@/lib/utils';
import EmergencyBar from '@/components/report/EmergencyBar';
import { ComplaintCategory, UrgencyLevel } from '@/types';
import {
  Mic,
  MicOff,
  Image as ImageIcon,
  X,
  Upload,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Check,
  AlertTriangle,
  Sparkles,
  MessageCircle,
  WifiOff,
  Keyboard,
} from 'lucide-react';

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface ReportDraft {
  text?: string;
  wing?: string;
  flatNumber?: string;
  residentName?: string;
  phone?: string;
  commonArea?: string;
}

function readInitialDraft(): ReportDraft {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get('text');
    const raw = localStorage.getItem('society_report_draft');
    const parsed = raw ? (JSON.parse(raw) as ReportDraft) : {};
    return prefill ? { ...parsed, text: prefill } : parsed;
  } catch {
    return {};
  }
}

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface SpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
}

export default function ReportPage() {
  const { t, language } = useLanguage();

  // Wizard Step: 1 | 2 | 3 | 4 (success)
  const [step, setStep] = useState<number>(1);
  const [initialDraft] = useState<ReportDraft>(() => readInitialDraft());

  // Form State (restored synchronously from URL prefill or saved draft)
  const [text, setText] = useState(initialDraft.text || '');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : Boolean(getSpeechConstructor())
  );
  const [voiceError, setVoiceError] = useState<'permission' | 'no-speech' | 'network' | 'failed' | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);

  // Photo
  const [, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [attachmentId, setAttachmentId] = useState<string>('');

  // Location & Resident
  const [wing, setWing] = useState(initialDraft.wing || 'A');
  const [flatNumber, setFlatNumber] = useState(initialDraft.flatNumber || '');
  const [commonArea, setCommonArea] = useState(initialDraft.commonArea || '');
  const [residentName, setResidentName] = useState(initialDraft.residentName || '');
  const [phone, setPhone] = useState(initialDraft.phone || '');
  const [honeypot, setHoneypot] = useState('');

  // AI Classification override in step 3
  const [categoryOverride, setCategoryOverride] = useState<ComplaintCategory | null>(null);
  const [categoryConfirmed, setCategoryConfirmed] = useState(false);
  const [reportSeparately, setReportSeparately] = useState(false);

  // Network & Idempotency Resilience
  const [isNetworkOffline, setIsNetworkOffline] = useState<boolean>(() =>
    typeof window === 'undefined' ? false : !navigator.onLine
  );
  const [networkError, setNetworkError] = useState(false);
  const [idempotencyKey] = useState<string>(
    () => `draft-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
  );

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submittedEmergency, setSubmittedEmergency] = useState(false);
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Save draft in localStorage whenever user edits fields
  useEffect(() => {
    if (typeof window !== 'undefined' && step < 4) {
      if (text.trim() || flatNumber.trim() || residentName.trim()) {
        localStorage.setItem(
          'society_report_draft',
          JSON.stringify({
            text,
            wing,
            flatNumber,
            residentName,
            phone,
            commonArea,
          })
        );
        const timer = window.setTimeout(() => setDraftSaved(true), 0);
        return () => window.clearTimeout(timer);
      }
    }
  }, [text, wing, flatNumber, residentName, phone, commonArea, step]);

  // Online/Offline network monitoring
  useEffect(() => {
    const handleOnline = () => {
      setIsNetworkOffline(false);
      if (networkError) {
        setNetworkError(false);
        setErrorMessage(null);
      }
    };
    const handleOffline = () => {
      setIsNetworkOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [networkError]);

  // Compute rule-based preview deterministically (zero setState-in-effect)
  const aiDetected = useMemo(() => {
    if (text.trim().length < 4) return null;
    const triage = heuristicTriage(text, wing, flatNumber, commonArea);
    return {
      category: triage.category,
      urgency: triage.urgency,
      urgencyScore: triage.urgencyScore,
      isSafetyRisk: triage.isSafetyRisk,
      summary: triage.summary,
      translatedText: triage.translatedText,
      confidence: triage.confidence,
      duplicateOfId: triage.duplicateOfId || null,
    };
  }, [text, wing, flatNumber, commonArea]);

  const selectedCategory: ComplaintCategory = categoryOverride || aiDetected?.category || 'other';
  const confirmedCategory: ComplaintCategory = selectedCategory;
  const selectedUrgency: UrgencyLevel = aiDetected?.urgency || 'medium';
  const duplicateCandidate: string | null = aiDetected?.duplicateOfId || null;

  const setConfirmedCategory = (cat: ComplaintCategory) => setCategoryOverride(cat);
  const setSelectedCategory = (cat: ComplaintCategory) => setCategoryOverride(cat);

  // Voice recording toggle / hold with explicit permission-denied and error states
  const startRecording = () => {
    setVoiceError(null);
    const SpeechRecognitionClass = getSpeechConstructor();
    if (!SpeechRecognitionClass) {
      setErrorMessage(t.speechNotSupported);
      return;
    }

    try {
      const recognition: SpeechRecognitionInstance = new SpeechRecognitionClass();
      recognition.lang = voiceLang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsRecording(true);
        setVoiceError(null);
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let currentTranscript = '';
        for (let i = 0; i < Object.keys(event.results).length; i++) {
          currentTranscript += event.results[i][0].transcript + ' ';
        }
        const cleaned = currentTranscript.trim();
        setVoiceTranscript(cleaned);
        setText((prev) => {
          if (!prev.includes(cleaned)) {
            return prev ? `${prev} ${cleaned}` : cleaned;
          }
          return prev;
        });
      };

      recognition.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setVoiceError('permission');
        } else if (e.error === 'no-speech') {
          setVoiceError('no-speech');
        } else if (e.error === 'network') {
          setVoiceError('network');
        } else {
          setVoiceError('failed');
        }
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setVoiceError('failed');
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
    }
  };

  // Photo Handling with client compression & clear bilingual errors
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);

    if (!file.type.startsWith('image/')) {
      setPhotoError(
        language === 'hi'
          ? 'कृपया केवल फोटो फ़ाइल (JPEG, PNG या WEBP) चुनें।'
          : 'Please choose an image file (JPEG, PNG, or WEBP).'
      );
      return;
    }

    try {
      setIsUploadingPhoto(true);
      const compressed = await compressImage(file, 1024 * 1024);
      setPhotoFile(compressed);

      const objectUrl = URL.createObjectURL(compressed);
      setPhotoPreview(objectUrl);

      const formData = new FormData();
      formData.append('file', compressed);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Upload failed');
      }
      if (data.attachmentId) {
        setAttachmentId(data.attachmentId);
      }
      if (data.url) {
        setPhotoUrl(data.url);
      }
    } catch {
      setPhotoError(
        language === 'hi'
          ? 'फोटो अपलोड नहीं हो सकी। इंटरनेट धीमा हो सकता है — आप बिना फोटो के भी शिकायत दर्ज कर सकते हैं।'
          : 'Photo could not be uploaded. On slow connections, you can continue and submit without a photo.'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const removePhoto = () => {
    setPhotoFile(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(null);
    setPhotoUrl('');
    setAttachmentId('');
    setPhotoError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Submit Handler with slow-3G timeout and bilingual human-readable errors
  const handleSubmit = async () => {
    if (honeypot.trim() !== '') return;
    setErrorMessage(null);
    setNetworkError(false);
    setIsSubmitting(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      const fullFlat = flatNumber.toUpperCase().startsWith(`${wing}-`)
        ? flatNumber.toUpperCase()
        : `${wing}-${flatNumber.replace(/[^0-9A-Za-z]/g, '')}`;

      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text,
          wing,
          flatNumber: fullFlat,
          commonArea,
          residentName,
          phone,
          photoUrl,
          attachmentId,
          voiceTranscript,
          honeypot,
          confirmedCategory,
          reportSeparately,
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error(
            language === 'hi'
              ? 'बहुत अधिक शिकायतें भेजी गईं। कृपया कुछ मिनट बाद पुनः प्रयास करें।'
              : 'Too many submissions in a short time. Please wait a few minutes and try again.'
          );
        }
        if (res.status === 400) {
          throw new Error(
            language === 'hi'
              ? 'कृपया विवरण, फ्लैट नंबर और नाम सही से जांचें और पुनः प्रयास करें।'
              : data.error || 'Please check your description, flat number, and name, then try again.'
          );
        }
        throw new Error(
          language === 'hi'
            ? 'सर्वर अभी व्यस्त है। आपका ड्राफ्ट सुरक्षित है — कृपया दोबारा प्रयास करें।'
            : 'Our server had trouble saving your complaint. Your draft is safe — please try again.'
        );
      }

      const isEmergency = Boolean(
        data.triage?.isSafetyRisk ||
          data.triage?.urgency === 'critical' ||
          data.complaint?.isSafetyRisk ||
          data.complaint?.urgency === 'critical' ||
          aiDetected?.isSafetyRisk ||
          aiDetected?.urgency === 'critical'
      );

      setSubmittedId(data.complaint.complaintId);
      setSubmittedEmergency(isEmergency);
      if (data.message) {
        setSubmissionMessage(data.message);
      }
      setStep(4);
      setNetworkError(false);

      if (typeof window !== 'undefined') {
        localStorage.removeItem('society_report_draft');
      }

      // Skip confetti for reduced motion or critical emergencies
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced && !isEmergency) {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b'],
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setNetworkError(true);
        setErrorMessage(
          language === 'hi'
            ? 'इंटरनेट बहुत धीमा है और अनुरोध का समय समाप्त हो गया। आपका ड्राफ्ट सुरक्षित है — कृपया पुनः प्रयास करें।'
            : 'The request timed out on a slow connection. Your draft is safely saved — please tap retry.'
        );
      } else if (typeof window !== 'undefined' && !navigator.onLine) {
        setNetworkError(true);
        setErrorMessage(
          language === 'hi'
            ? 'इंटरनेट कनेक्शन नहीं है। आपका ड्राफ्ट सुरक्षित है — कनेक्शन आते ही पुनः प्रयास करें।'
            : 'No internet connection. Your draft is safely saved. Please retry once back online.'
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : language === 'hi'
            ? 'शिकायत दर्ज नहीं हो सकी। कृपया पुनः प्रयास करें।'
            : 'Submission failed. Please try again.'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = () => {
    if (!submittedId) return;
    navigator.clipboard.writeText(submittedId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen py-8 sm:py-10 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto space-y-6">
      {/* Emergency-first Call Now Bar (never waits for AI triage) */}
      {step < 4 && <EmergencyBar variant="default" />}

      {/* Offline indicator */}
      {isNetworkOffline && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-sm flex items-center gap-2.5"
        >
          <WifiOff className="w-5 h-5 shrink-0" />
          <span>
            {language === 'hi'
              ? 'आप ऑफ़लाइन हैं। आपका ड्राफ्ट सुरक्षित है — इंटरनेट आने पर सबमिट करें।'
              : 'You are offline. Your draft is saved locally — submit once back online.'}
          </span>
        </div>
      )}

      {/* Step Header */}
      <div className="mb-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-semibold uppercase tracking-wider mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{language === 'hi' ? 'सरल 3-चरण रिपोर्ट' : '3-Step Report'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-100 tracking-tight">
          {language === 'hi' ? 'सोसायटी समस्या दर्ज करें' : 'Report a Society Issue'}
        </h1>
        <p className="text-base text-slate-300 mt-1">
          {language === 'hi'
            ? 'हिंदी, हिंग्लिश या अंग्रेजी में बोलें या लिखें। स्वचालित ट्राइएज आपकी शिकायत को वर्गीकृत करता है।'
            : 'Type or speak in Hindi, Hinglish, or English. Automated triage categorises your complaint for the committee.'}
        </p>

        {/* Progress bar */}
        {step < 4 && (
          <div className="mt-6 max-w-md mx-auto">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-300 mb-2">
              <span aria-current={step === 1 ? 'step' : undefined} className={step >= 1 ? 'text-cyan-300 font-bold' : ''}>
                1. {t.wizardStep1.split('. ')[1]}
              </span>
              <span aria-current={step === 2 ? 'step' : undefined} className={step >= 2 ? 'text-cyan-300 font-bold' : ''}>
                2. {t.wizardStep2.split('. ')[1]}
              </span>
              <span aria-current={step === 3 ? 'step' : undefined} className={step >= 3 ? 'text-cyan-300 font-bold' : ''}>
                3. {t.wizardStep3.split('. ')[1]}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={3}
              aria-valuenow={step}
              aria-label={language === 'hi' ? `चरण ${step} / 3` : `Step ${step} of 3`}
              className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden border border-white/10"
            >
              <motion.div
                className="h-full bg-gradient-to-r from-cyan-500 to-violet-600 rounded-full"
                initial={{ width: '33%' }}
                animate={{ width: `${(step / 3) * 100}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>
            {draftSaved && (
              <p className="text-xs text-slate-400 mt-1.5">
                {language === 'hi' ? 'ड्राफ्ट इस डिवाइस पर सुरक्षित है।' : 'Draft saved on this device.'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Main Glass Wizard Card */}
      <div className="glass-panel rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* STEP 1: What happened? */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-semibold text-slate-200">
                    {language === 'hi' ? 'समस्या का विवरण दें' : 'Describe the Issue'}
                    <span className="text-cyan-400 ml-1">*</span>
                  </label>
                  <span className="text-xs text-slate-400">English / हिंदी / Hinglish</span>
                </div>

                <div className="relative">
                  <textarea
                    ref={textareaRef}
                    rows={4}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={t.textPlaceholder}
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/15 text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500 transition-all text-base leading-relaxed"
                  />
                  {text && (
                    <button
                      type="button"
                      onClick={() => setText('')}
                      className="absolute top-3 right-3 text-slate-400 hover:text-white"
                      title="Clear text"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Voice Recorder Section */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      {language === 'hi' ? 'बोलकर दर्ज करें' : 'Voice Input'}
                    </span>
                    <span className="text-[11px] text-cyan-300/80 hidden sm:inline">
                      {language === 'hi'
                        ? 'माइक दबाकर रखें और हिंदी या अंग्रेजी में बोलें'
                        : 'Press and hold the mic and speak in Hindi or English'}
                    </span>
                  </div>

                  {/* Speech Language Toggle */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-400 text-[11px]">{t.languageToggleLabel}</span>
                    <button
                      type="button"
                      onClick={() => setVoiceLang(voiceLang === 'hi-IN' ? 'en-IN' : 'hi-IN')}
                      className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-cyan-300 text-xs font-bold transition-colors"
                    >
                      {voiceLang === 'hi-IN' ? '🇮🇳 हिंदी / Hinglish' : '🇬🇧 English'}
                    </button>
                  </div>
                </div>

                {speechSupported ? (
                  <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
                    <button
                      type="button"
                      onMouseDown={startRecording}
                      onMouseUp={stopRecording}
                      onTouchStart={startRecording}
                      onTouchEnd={stopRecording}
                      className={`relative flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-semibold text-sm transition-all select-none w-full sm:w-auto ${
                        isRecording
                          ? 'bg-red-500 text-white animate-voice-ripple'
                          : 'bg-gradient-to-r from-cyan-500 to-violet-600 hover:opacity-95 text-white shadow-lg shadow-cyan-500/20'
                      }`}
                    >
                      {isRecording ? <MicOff className="w-5 h-5 animate-pulse" /> : <Mic className="w-5 h-5" />}
                      <span>{isRecording ? t.recording : t.holdToRecord}</span>
                    </button>

                    {/* Animated waveform visualizer during recording */}
                    {isRecording ? (
                      <div className="flex items-center gap-1 h-6">
                        {[40, 75, 100, 60, 90, 45, 80, 50, 95, 70].map((h, i) => (
                          <motion.span
                            key={i}
                            className="w-1 bg-red-400 rounded-full"
                            animate={{ height: [`${h * 0.2}%`, `${h}%`, `${h * 0.3}%`] }}
                            transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.05 }}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">
                        {language === 'hi'
                          ? 'माइक दबाकर रखें और अपनी समस्या बोलें'
                          : 'Press and hold the mic and speak in Hindi or English'}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
                      <span>{t.speechNotSupported}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => textareaRef.current?.focus()}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 font-semibold text-xs shrink-0"
                    >
                      <Keyboard className="w-4 h-4" />
                      <span>{language === 'hi' ? 'लिखकर दर्ज करें' : 'Type instead'}</span>
                    </button>
                  </div>
                )}

                {voiceError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-sm text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
                      <span>
                        {voiceError === 'permission'
                          ? language === 'hi'
                            ? 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग्स में माइक चालू करें या नीचे लिखकर शिकायत दर्ज करें।'
                            : 'Microphone permission was denied. Enable mic access in browser settings or type your complaint above.'
                          : voiceError === 'no-speech'
                          ? language === 'hi'
                            ? 'कोई आवाज़ नहीं सुनाई दी। दोबारा बोलने का प्रयास करें या लिखकर दर्ज करें।'
                            : 'No speech was detected. Please try again or type your complaint above.'
                          : voiceError === 'network'
                          ? language === 'hi'
                            ? 'वॉइस सेवा के लिए इंटरनेट कनेक्शन चाहिए। कृपया लिखकर शिकायत दर्ज करें।'
                            : 'Voice input needs a stable internet connection. Please type your complaint above.'
                          : language === 'hi'
                          ? 'वॉइस रिकॉर्डिंग शुरू नहीं हो सकी। कृपया नीचे लिखकर शिकायत दर्ज करें।'
                          : 'Could not start voice recording. Please type your complaint above.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceError(null);
                        textareaRef.current?.focus();
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 font-semibold text-xs shrink-0"
                    >
                      <Keyboard className="w-4 h-4" />
                      <span>{language === 'hi' ? 'लिखकर दर्ज करें' : 'Type instead'}</span>
                    </button>
                  </div>
                )}

                {voiceTranscript && (
                  <div className="p-2.5 rounded-lg bg-black/30 border border-white/5 text-xs text-slate-300">
                    <span className="font-semibold text-cyan-400">Captured transcript:</span> {voiceTranscript}
                  </div>
                )}
              </div>

              {/* Photo Upload Section */}
              <div>
                <label className="block text-sm font-semibold text-slate-200 mb-2">
                  {t.photoUploadTitle}
                </label>

                {!photoPreview ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-white/15 hover:border-cyan-500/50 rounded-xl p-6 text-center cursor-pointer transition-colors bg-white/[0.02] hover:bg-white/[0.05]"
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handlePhotoSelect}
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                    />
                    <Upload className="w-8 h-8 text-cyan-400 mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-medium text-slate-200">{t.photoUploadHint}</p>
                    <p className="text-xs text-slate-500 mt-1">Supports JPEG, PNG, WEBP (Camera or Gallery)</p>
                  </div>
                ) : (
                  <div className="relative rounded-xl overflow-hidden border border-white/20 max-w-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreview}
                      alt="Complaint attachment preview"
                      className="w-full h-48 object-cover"
                    />
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors"
                      title={t.removePhoto}
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 px-2 py-1 rounded bg-black/60 text-[10px] text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isUploadingPhoto ? 'Compressing...' : 'Compressed ≤ 1 MB'}</span>
                    </div>
                  </div>
                )}
              </div>

                {photoError && (
                  <p role="alert" className="mt-2 text-sm text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{photoError}</span>
                  </p>
                )}

                {/* Bottom Nav */}
              <div className="pt-4 flex justify-end">
                <button
                  type="button"
                  disabled={text.trim().length < 5}
                  onClick={() => setStep(2)}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-all shadow-md shadow-cyan-500/20"
                >
                  <span>{language === 'hi' ? 'आगे बढ़ें (स्थान और विवरण)' : 'Next: Location & Info'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 2: Where & who? */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Wing */}
                <div>
                  <label className="block text-sm font-semibold text-slate-200 mb-1.5">
                    {t.wingLabel} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {['A', 'B', 'C', 'D'].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWing(w)}
                        className={`py-2.5 rounded-xl font-bold text-sm border transition-all ${
                          wing === w
                            ? 'bg-cyan-500 text-white border-cyan-400 shadow-md shadow-cyan-500/30'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        Wing {w}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Flat Number */}
                <div>
                  <label className="block text-sm font-semibold text-slate-200 mb-1.5">
                    {t.flatLabel} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={flatNumber}
                      onChange={(e) => setFlatNumber(e.target.value)}
                      placeholder="e.g. 402 or B-402"
                      className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 text-sm font-medium"
                    />
                    {!flatNumber.trim() && (
                      <p className="text-[11px] text-cyan-400/90 mt-1.5 flex items-center gap-1">
                        <span>ℹ️</span>
                        <span>
                          {language === 'hi'
                            ? 'कृपया अपना फ्लैट नंबर दर्ज करें (उदा. 402 या B-402) ताकि मेंटेनेंस टीम आसानी से पहुंच सके।'
                            : 'Please enter your flat number (e.g. 402 or B-402) so the maintenance crew can find you.'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Common Area Selector */}
              <div>
                <label className="block text-sm font-semibold text-slate-200 mb-1.5">
                  {t.commonAreaLabel}
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Entrance Lobby',
                    'Elevator Shaft',
                    'Basement 1 Parking',
                    'Basement 2 Parking',
                    'Terrace',
                    'Society Garden',
                    'Security Gate 1',
                    'Security Gate 2',
                    'Clubhouse / Gym',
                    'Swimming Pool',
                    'Pump Room',
                    'Staircase Corridor',
                  ].map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() => setCommonArea(commonArea === area ? '' : area)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        commonArea === area
                          ? 'bg-violet-600 text-white border-violet-400'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resident Contact Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                <div>
                  <label className="block text-sm font-semibold text-slate-200 mb-1.5">
                    {t.nameLabel} <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={residentName}
                    onChange={(e) => setResidentName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-200 mb-1.5">
                    {t.phoneLabel}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.phonePlaceholder}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 text-sm font-medium"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    {language === 'hi'
                      ? 'निजी रहेगा। केवल स्थिति अपडेट के लिए प्रयोग किया जाएगा।'
                      : 'Never displayed publicly. Used strictly for status alerts.'}
                  </p>
                </div>
              </div>

              {/* Hidden Spam Honeypot */}
              <input
                type="text"
                name="society_check_website"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                style={{ display: 'none' }}
                tabIndex={-1}
                autoComplete="off"
              />

              {/* Navigation */}
              <div className="pt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{language === 'hi' ? 'पीछे' : 'Back'}</span>
                </button>

                <button
                  type="button"
                  disabled={!flatNumber.trim() || !residentName.trim()}
                  onClick={() => setStep(3)}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-all shadow-md shadow-cyan-500/20"
                >
                  <span>{language === 'hi' ? 'समीक्षा करें' : 'Next: Review & Submit'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 3: Review & Submit */}
          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* AI Triage Preview Card */}
              <div className="p-5 rounded-xl bg-gradient-to-br from-cyan-950/40 via-violet-950/20 to-slate-900 border border-cyan-500/30 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <span className="text-sm font-bold text-slate-100">{t.aiPreviewTitle}</span>
                  </div>
                  <span className="text-[11px] text-cyan-300 bg-cyan-500/20 px-2 py-0.5 rounded border border-cyan-500/30 font-semibold">
                    Realtime AI Analysis
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{t.aiPreviewDesc}</p>

                {(aiDetected?.isSafetyRisk || aiDetected?.urgency === 'critical') && (
                  <EmergencyBar variant="alerted" />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <span className="text-slate-400 block mb-1">{t.detectedCategory}:</span>
                    <span className="font-bold text-cyan-300 uppercase tracking-wider text-sm">
                      {selectedCategory}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-black/30 border border-white/5">
                    <span className="text-slate-400 block mb-1">{t.urgencyLevel}:</span>
                    {(() => {
                      const style = getUrgencyBadgeStyle(selectedUrgency);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold uppercase border ${style.bg} ${style.border}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                          {selectedUrgency}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {aiDetected?.translatedText && aiDetected.translatedText !== text && (
                  <div className="p-3 rounded-lg bg-black/40 border border-white/5 text-xs">
                    <span className="text-slate-400 block mb-1">English Translation for Committee:</span>
                    <span className="text-slate-200 italic font-medium">{aiDetected.translatedText}</span>
                  </div>
                )}
              </div>

              {/* AI Confidence & Category Confirmation */}
              {((aiDetected && aiDetected.confidence < 0.7) || selectedCategory === 'other' || !categoryConfirmed) && (
                <div className="p-4 rounded-xl bg-violet-950/40 border border-violet-500/30 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs text-slate-200">
                      We think this is <strong className="text-cyan-300 uppercase tracking-wide">{confirmedCategory}</strong>. Is that right?
                    </p>
                    <button
                      type="button"
                      onClick={() => setCategoryConfirmed(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        categoryConfirmed
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-sm'
                      }`}
                    >
                      {categoryConfirmed ? '✓ Confirmed' : '✓ Yes, that’s right'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-1 text-xs">
                    <span className="text-slate-400">Or change to:</span>
                    <select
                      value={confirmedCategory}
                      onChange={(e) => {
                        const cat = e.target.value as ComplaintCategory;
                        setConfirmedCategory(cat);
                        setSelectedCategory(cat);
                        setCategoryConfirmed(true);
                      }}
                      className="bg-black/60 border border-white/20 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    >
                      <option value="water">Water Supply (पानी)</option>
                      <option value="lift">Elevator / Lift (लिफ्ट)</option>
                      <option value="electrical">Electrical & Lighting (बिजली)</option>
                      <option value="parking">Parking & Vehicles (पार्किंग)</option>
                      <option value="cleaning">Housekeeping & Waste (सफाई)</option>
                      <option value="noise">Noise & Disturbance (शोर)</option>
                      <option value="security">Security & Access (सुरक्षा)</option>
                      <option value="other">General Maintenance (अन्य)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Duplicate Detection Prompt */}
              {duplicateCandidate && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Someone already reported this issue in Wing {wing}.</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-snug">
                    Would you like to add your report to the existing ticket (elevating priority) or file a separate complaint?
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setReportSeparately(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        !reportSeparately
                          ? 'bg-amber-500/20 text-amber-200 border-amber-500/40 ring-1 ring-amber-500/30'
                          : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      ✓ Add to existing ({duplicateCandidate})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportSeparately(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        reportSeparately
                          ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 ring-1 ring-cyan-500/30'
                          : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      Report separately
                    </button>
                  </div>
                </div>
              )}

              {/* Network Error & Offline Retry Banner */}
              {networkError && (
                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>No connection. Your draft is preserved. We&apos;ll retry automatically when back online.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold border border-amber-500/40 cursor-pointer text-xs shrink-0"
                  >
                    Retry Now
                  </button>
                </div>
              )}

              {/* Resident Summary Verification */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2 text-xs text-slate-300">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-slate-400">Location:</span>
                  <span className="font-semibold text-slate-200">
                    Wing {wing} — Flat {flatNumber} {commonArea ? `(${commonArea})` : ''}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-slate-400">Reporter:</span>
                  <span className="font-semibold text-slate-200">{residentName} {phone ? `(${phone})` : ''}</span>
                </div>
                <div className="pt-1">
                  <span className="text-slate-400 block mb-1">Complaint Content:</span>
                  <p className="text-slate-200 italic">&ldquo;{text}&rdquo;</p>
                </div>
                {photoPreview && (
                  <div className="pt-2 flex items-center gap-2 text-cyan-400">
                    <ImageIcon className="w-4 h-4" />
                    <span>Photo attached (compressed to &le; 1MB)</span>
                  </div>
                )}
              </div>

              {/* Submission CTA */}
              <div className="pt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{language === 'hi' ? 'पीछे' : 'Back'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmit}
                  className="flex items-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:opacity-90 disabled:opacity-50 text-white font-bold text-sm shadow-xl shadow-cyan-500/25 transition-all"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{t.submitting}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>{t.submitButton}</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 4: Success Screen */}
          {step === 4 && submittedId && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="text-center py-6 space-y-6"
            >
              {submittedEmergency && <EmergencyBar variant="alerted" />}

              <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 shadow-xl shadow-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h2 className="text-2xl font-extrabold text-slate-100">{t.complaintSubmitted}</h2>
                <p className="text-sm text-slate-300 mt-1">
                  {submissionMessage ||
                    (language === 'hi'
                      ? 'आपकी शिकायत पंजीकृत हो गई है और समिति को सूचित कर दिया गया है।'
                      : 'Your complaint has been triaged, SLA has been set, and assigned for committee review.')}
                </p>
              </div>

              {/* Complaint ID Badge */}
              <div className="p-6 rounded-2xl bg-black/40 border border-cyan-500/30 max-w-sm mx-auto space-y-2">
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  {t.yourComplaintId}
                </span>
                <div className="text-3xl font-mono font-extrabold text-cyan-300 tracking-wider">
                  {submittedId}
                </div>
                <button
                  type="button"
                  onClick={copyToClipboard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition-colors mt-2"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t.copied : t.copyId}</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Link
                  href={`/track?id=${submittedId}&flat=${flatNumber}`}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:opacity-90 text-white font-bold text-sm shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2"
                >
                  <span>{t.trackNow}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `SocietyPulse Complaint Registered!\nTicket ID: ${submittedId}\nTrack live status here: ${
                      typeof window !== 'undefined'
                        ? window.location.origin
                        : 'https://society-pulse-s1pi.vercel.app'
                    }/track?id=${submittedId}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  title="Share Complaint on WhatsApp"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Share on WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setVoiceTranscript('');
                    setPhotoFile(null);
                    setPhotoPreview(null);
                    setSubmittedId(null);
                    setSubmittedEmergency(false);
                    setCategoryOverride(null);
                    setCategoryConfirmed(false);
                    setDraftSaved(false);
                    setStep(1);
                  }}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold border border-white/10 transition-colors cursor-pointer"
                >
                  {t.submitAnother}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
    </MotionConfig>
  );
}
