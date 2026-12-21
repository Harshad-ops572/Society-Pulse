import type { Metadata } from 'next';
import LandingClient from '@/components/landing/LandingClient';

export const metadata: Metadata = {
  title: 'SocietyPulse — Complaint Triage for Housing Societies',
  description:
    'Residents report housing-society issues in English, Hindi, or Hinglish. Automated triage groups duplicates and prepares a prioritised daily digest for your committee.',
  openGraph: {
    title: 'SocietyPulse — Complaint Triage for Housing Societies',
    description:
      'Turn messy WhatsApp society chats into a clear, prioritised daily digest. English, Hindi, and Hinglish supported.',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SocietyPulse — Complaint Triage for Housing Societies',
    description:
      'Turn messy WhatsApp society chats into a clear, prioritised daily digest. English, Hindi, and Hinglish supported.',
  },
};

export default function HomePage() {
  return <LandingClient />;
}
