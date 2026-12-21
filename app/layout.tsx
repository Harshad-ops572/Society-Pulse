import type { Metadata } from 'next';
import { Inter, Noto_Sans_Devanagari } from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '@/components/LanguageContext';
import { ThemeProvider } from '@/components/ThemeProvider';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '600', '700'],
  variable: '--font-hindi',
  display: 'swap',
});

const siteUrl =
  process.env.NEXTAUTH_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://society-pulse-s1pi.vercel.app');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'SocietyPulse — Complaint Triage for Housing Societies',
    template: '%s | SocietyPulse',
  },
  description:
    'Turn messy housing-society WhatsApp complaints in English, Hindi, and Hinglish into a prioritised daily digest for your committee.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  openGraph: {
    type: 'website',
    siteName: 'SocietyPulse',
    title: 'SocietyPulse — Complaint Triage for Housing Societies',
    description:
      'Report society issues in English, Hindi, or Hinglish. Automated triage groups duplicates and prepares a prioritised daily digest for your committee.',
    url: '/',
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SocietyPulse — Complaint Triage for Housing Societies',
    description:
      'Report society issues in English, Hindi, or Hinglish. Automated triage groups duplicates and prepares a prioritised daily digest for your committee.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoSansDevanagari.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col bg-[#0B1020] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200">
        <ThemeProvider>
          <LanguageProvider>
            <div className="relative min-h-screen flex flex-col">
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
