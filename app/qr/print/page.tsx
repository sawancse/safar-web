'use client';

// Printable "Scan to book" QR stand (A5), like the PhonePe / Paytm QR at a shop counter.
//   /qr/print?kind=s&key=<vendor slug>   service vendor or venue
//   /qr/print?kind=l&key=<listing id>    hotel, home stay or PG
// The QR opens bhramankaro.com/q/{kind}/{key}, which counts the scan and opens the booking page.
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { api } from '@/lib/api';
import { CATEGORY_BY_TYPE } from '@/lib/service-search';

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bhramankaro.com').replace(/\/$/, '');

const STAY_LABEL: Record<string, string> = {
  HOTEL: 'Hotel', HOME: 'Home stay', ROOM: 'Room', VILLA: 'Villa', APARTMENT: 'Apartment', PG: 'PG / co-living',
  COLIVING: 'Co-living', HOSTEL: 'Hostel', HOMESTAY: 'Homestay', RESORT: 'Resort', FARMSTAY: 'Farm stay',
  GUESTHOUSE: 'Guest house', BUDGET_HOTEL: 'Budget hotel', COMMERCIAL: 'Commercial space',
};

type Info = { name: string; line: string; emoji: string; rating: number | null; reviews: number; cta: string };

export default function QrPrintPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-100" />}>
      <QrPrint />
    </Suspense>
  );
}

function QrPrint() {
  const sp = useSearchParams();
  const kind = (sp.get('kind') || '').toLowerCase() === 'l' ? 'l' : 's';
  const key = sp.get('key') || '';
  const url = `${SITE}/q/${kind}/${key}`;

  const [info, setInfo] = useState<Info | null>(null);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!key) { setError('This QR link is missing its listing. Open it from your dashboard.'); return; }
    QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#0f172a', light: '#ffffff' } })
      .then(setSvg).catch(() => setError('Could not draw the QR code.'));
    const load = kind === 's'
      ? api.getServiceListingBySlug(key).then((l: any) => {
          const cat = CATEGORY_BY_TYPE[l?.serviceType];
          const venue = l?.serviceType === 'VENUE';
          return {
            name: l?.businessName ?? key,
            line: [cat?.label ?? 'Service partner', l?.homeCity].filter(Boolean).join(' · '),
            emoji: cat?.emoji ?? '⭐',
            rating: l?.avgRating != null ? Number(l.avgRating) : null,
            reviews: l?.ratingCount ?? 0,
            cta: venue ? 'Check dates & book this venue' : 'See prices & book online',
          } as Info;
        })
      : api.getListing(key).then((l: any) => ({
          name: l?.title ?? 'Our property',
          line: [STAY_LABEL[l?.type] ?? 'Stay', l?.city].filter(Boolean).join(' · '),
          emoji: l?.type === 'HOTEL' ? '🏨' : l?.type === 'PG' ? '🏠' : '🛏️',
          rating: l?.avgRating != null ? Number(l.avgRating) : null,
          reviews: l?.reviewCount ?? 0,
          cta: 'Check availability & book',
        } as Info));
    load.then(setInfo).catch(() => setError('We couldn’t load this listing. Is it live?'));
  }, [kind, key, url]);

  async function downloadPng() {
    const data = await QRCode.toDataURL(url, { width: 1200, margin: 2, errorCorrectionLevel: 'M' });
    const a = document.createElement('a');
    a.href = data;
    a.download = `bhramankaro-qr-${key}.png`;
    a.click();
  }

  function shareWhatsApp() {
    const text = `Book ${info?.name ?? 'with us'} online on BhramanKaro: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-8 print:py-0">
      <style>{`@media print { @page { size: A5 portrait; margin: 0; } nav, header, footer { display: none !important; } }`}</style>

      {/* Toolbar (not printed) */}
      <div className="print:hidden max-w-xl mx-auto px-4 mb-5">
        <h1 className="text-xl font-bold text-slate-900">Your “Scan to book” QR</h1>
        <p className="text-sm text-slate-600 mt-1">
          Print it and keep it at your shop counter, gate or reception, like a UPI QR. Customers scan it to see your prices and book you online.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => window.print()} disabled={!svg || !info}
            className="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold rounded-full px-5 py-2.5 text-sm">
            🖨️ Print / Save as PDF
          </button>
          <button onClick={downloadPng} disabled={!key}
            className="bg-white border border-slate-300 hover:border-slate-500 rounded-full px-4 py-2.5 text-sm font-semibold text-slate-800">
            ⬇️ Download QR (PNG)
          </button>
          <button onClick={shareWhatsApp} disabled={!key}
            className="bg-white border border-slate-300 hover:border-slate-500 rounded-full px-4 py-2.5 text-sm font-semibold text-slate-800">
            💬 Share on WhatsApp
          </button>
          <button onClick={copyLink} disabled={!key}
            className="bg-white border border-slate-300 hover:border-slate-500 rounded-full px-4 py-2.5 text-sm font-semibold text-slate-800">
            {copied ? '✓ Copied' : '🔗 Copy link'}
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-2">Tip: print on A5 or A4 card, laminate it, and stick it where customers wait.</p>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      </div>

      {/* The stand: A5 = 148 × 210 mm */}
      <div className="mx-auto bg-white shadow-xl print:shadow-none overflow-hidden flex flex-col"
        style={{ width: '148mm', height: '210mm' }}>
        <div className="bg-orange-500 text-white px-8 pt-7 pb-6 text-center">
          <p className="text-[13px] font-bold tracking-[0.25em] uppercase opacity-90">BhramanKaro</p>
          <p className="text-[26px] font-extrabold leading-tight mt-1">Scan to book</p>
          <p className="text-[13px] opacity-90 mt-0.5">{info?.cta ?? 'See prices & book online'}</p>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center px-8">
          <div className="rounded-3xl border-4 border-slate-900 p-4 bg-white" style={{ width: '82mm', height: '82mm' }}>
            {svg
              ? <div className="w-full h-full [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: svg }} />
              : <div className="w-full h-full bg-slate-100 animate-pulse rounded-xl" />}
          </div>
          <p className="mt-3 text-[11px] text-slate-500 tracking-wide">{url.replace(/^https?:\/\//, '')}</p>

          <div className="mt-6 text-center">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{info?.emoji} {info?.line}</p>
            <p className="text-[24px] font-extrabold text-slate-900 leading-tight mt-1 line-clamp-2">{info?.name ?? ' '}</p>
            {info && info.reviews > 0 && info.rating != null && (
              <p className="mt-1.5 text-[15px] text-slate-800">
                <span className="text-amber-500">{'★'.repeat(Math.round(info.rating))}{'☆'.repeat(5 - Math.round(info.rating))}</span>
                <span className="font-bold ml-1.5">{info.rating.toFixed(1)}</span>
                <span className="text-slate-500"> · {info.reviews} review{info.reviews === 1 ? '' : 's'}</span>
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 px-8 py-4 grid grid-cols-3 text-center text-[11px] text-slate-600">
          <span>✅ Verified partner</span>
          <span>🔒 Secure payment</span>
          <span>⭐ Real reviews</span>
        </div>
        <div className="bg-slate-900 text-white text-center text-[11px] py-2 tracking-wide">
          Open your phone camera · point at the code · tap the link
        </div>
      </div>
    </div>
  );
}
