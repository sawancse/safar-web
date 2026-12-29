import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Logo from '@/components/Logo';
import CookCartButton from '@/components/CookCartButton';
import LeadCapturePopup from '@/components/LeadCapturePopup';
import AssistantChat from '@/components/AssistantChat';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import ServiceEnquiry from '@/components/ServiceEnquiry';
import { I18nProvider } from '@/lib/i18n';

export const metadata: Metadata = {
  metadataBase: new URL('https://bhramankaro.com'),
  title: {
    default: 'BhramanKaro — Stays, PGs and Event Services in India',
    template: '%s | BhramanKaro',
  },
  description:
    'Book PGs, hotels, villas and homestays, plus drivers, pandits, decorators, mehndi and makeup artists. Pay online by UPI or card.',
  keywords: [
    'property rental india', 'homestay india', 'PG accommodation', 'airbnb alternative india',
    'hotel booking india', 'villa rental', 'co-living india', 'safar', 'ysafar',
    'budget stays india', 'furnished rooms', 'short term rental',
  ],
  authors: [{ name: 'BhramanKaro India Pvt. Ltd.' }],
  creator: 'BhramanKaro',
  publisher: 'BhramanKaro India Pvt. Ltd.',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://bhramankaro.com',
    siteName: 'BhramanKaro',
    title: 'BhramanKaro — Stays, PGs and Event Services in India',
    description: 'Book PGs, hotels, villas and homestays, plus drivers, pandits, decorators, mehndi and makeup artists. Pay online by UPI or card.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'BhramanKaro — stays and event services in India',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BhramanKaro — Stays, PGs and Event Services in India',
    description: 'Book PGs, hotels, villas and homestays, plus drivers, pandits, decorators, mehndi and makeup artists. Pay online by UPI or card.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: 'https://bhramankaro.com',
  },
  verification: {
    google: 'ihAn2Blazat810vtBxw4DjN5n1qjSJxh6epX5jryCv8',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="theme-color" content="#003B95" />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-screen bg-white text-gray-900 antialiased">
        <GoogleAnalytics />
        <I18nProvider>
          <Navbar />
          <main>{children}</main>
          <ServiceEnquiry />
          <CookCartButton />
          <LeadCapturePopup />
          <AssistantChat />
          <footer className="bg-[#F5F5F5] border-t mt-16">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-6">
              {/* Footer columns */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-8 text-sm">
                {/* Support */}
                <div>
                  <h4 className="font-bold text-gray-900 mb-3">Support</h4>
                  <ul className="space-y-2 text-gray-600">
                    <li><a href="/dashboard/bookings" className="hover:text-[#003B95] transition">Manage your trips</a></li>
                    <li><a href="mailto:support@bhramankaro.com" className="hover:text-[#003B95] transition">Contact Customer Service</a></li>
                    <li><a href="/safety" className="hover:text-[#003B95] transition">Safety Resource Center</a></li>
                    <li><a href="/help" className="hover:text-[#003B95] transition">Help Center</a></li>
                    <li><a href="/enquiry" className="hover:text-[#003B95] transition">Send an Enquiry</a></li>
                  </ul>
                </div>
                {/* Discover */}
                <div>
                  <h4 className="font-bold text-gray-900 mb-3">Discover</h4>
                  <ul className="space-y-2 text-gray-600">
                    <li><a href="/nomad" className="hover:text-[#003B95] transition">Nomad Prime Loyalty</a></li>
                    <li><a href="/search" className="hover:text-[#003B95] transition">Seasonal & holiday deals</a></li>
                    <li><a href="/experiences" className="hover:text-[#003B95] transition">Experiences</a></li>
                    <li><a href="/cooks" className="hover:text-[#003B95] transition">Cooks & Chefs</a></li>
                    <li><a href="/buy" className="hover:text-[#003B95] transition">Buy Property</a></li>
                    <li><a href="/projects" className="hover:text-[#003B95] transition">New Projects</a></li>
                  </ul>
                </div>
                {/* Terms and settings */}
                <div>
                  <h4 className="font-bold text-gray-900 mb-3">Terms & Settings</h4>
                  <ul className="space-y-2 text-gray-600">
                    <li><a href="/privacy" className="hover:text-[#003B95] transition">Privacy Notice</a></li>
                    <li><a href="/terms" className="hover:text-[#003B95] transition">Terms of Service</a></li>
                    <li><a href="/accessibility" className="hover:text-[#003B95] transition">Accessibility</a></li>
                    <li><a href="/grievance" className="hover:text-[#003B95] transition">Grievance Officer</a></li>
                  </ul>
                </div>
                {/* Partners */}
                <div>
                  <h4 className="font-bold text-gray-900 mb-3">Partners</h4>
                  <ul className="space-y-2 text-gray-600">
                    <li><a href="/host" className="hover:text-[#003B95] transition">List your property</a></li>
                    <li><a href="/host" className="hover:text-[#003B95] transition">Host dashboard</a></li>
                    <li><a href="/broker" className="hover:text-[#003B95] transition">Become a broker</a></li>
                    <li><a href="/whatsapp?src=footer" className="hover:text-[#003B95] transition">WhatsApp updates for owners</a></li>
                    <li><a href="/services" className="hover:text-[#003B95] transition">Value-added Services</a></li>
                    <li><a href="/aashray" className="hover:text-[#003B95] transition">Aashray (NGO stays)</a></li>
                  </ul>
                </div>
                {/* About */}
                <div>
                  <h4 className="font-bold text-gray-900 mb-3">About</h4>
                  <ul className="space-y-2 text-gray-600">
                    <li><a href="/about" className="hover:text-[#003B95] transition">About BhramanKaro</a></li>
                    <li><a href="/how-we-work" className="hover:text-[#003B95] transition">How We Work</a></li>
                    <li><a href="/sustainability" className="hover:text-[#003B95] transition">Sustainability</a></li>
                    <li><a href="/careers" className="hover:text-[#003B95] transition">Careers</a></li>
                    <li><a href="/press" className="hover:text-[#003B95] transition">Press Center</a></li>
                  </ul>
                </div>
              </div>

              {/* Bottom bar */}
              <div className="mt-10 pt-6 border-t border-gray-200">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Logo size={28} className="text-lg" textClassName="text-[#003B95]" />
                    <span className="text-xs text-gray-400">|</span>
                    <span className="text-xs text-gray-500">Stays and event services</span>
                  </div>
                  <div className="flex items-center gap-4 text-gray-400">
                    <span className="text-xs px-2 py-1 border border-gray-300 rounded font-medium text-gray-600">INR &#8377;</span>
                  </div>
                </div>
                <p className="text-xs text-gray-400 text-center mt-4">
                  BhramanKaro is a marketplace for stays and event services in India.
                </p>
                <p className="text-xs text-gray-400 text-center mt-1">
                  &copy; {new Date().getFullYear()} BhramanKaro India Pvt. Ltd. All rights reserved.
                </p>
              </div>
            </div>
          </footer>
        </I18nProvider>
      </body>
    </html>
  );
}
