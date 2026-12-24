'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { isSiteVisitType } from '@/lib/site-visit';
import { isMeasured, maxQty, perSuffix, qtyLabel, readPriceUnit, type PriceUnit } from '@/lib/price-unit';

const MAX_MULTIPLE = 5;                      // mirrors SiteVisitRules.DEFAULT_QUOTE_MULTIPLE (other types)
const MAX_SITE_VISIT_PAISE = 25_00_000 * 100; // mirrors SiteVisitRules.MAX_QUOTE_PAISE (₹25 lakh)

const rupees = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;

function typeOf(menuDescription?: string): string | undefined {
  try { return menuDescription ? JSON.parse(menuDescription)?.type : undefined; } catch { return undefined; }
}

type BookedLine = { itemId?: string; label?: string; qty?: number; unitPaise?: number; linePaise?: number; priceUnit?: string };

function linesOf(menuDescription?: string): BookedLine[] {
  try {
    const items = menuDescription ? JSON.parse(menuDescription)?.items : null;
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

function isoToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Vendor reviews a booking request (REQUEST_FIRST storefront): keep the listed price or
 * revise it, add a note, accept. The customer then gets a link to pay the 10% advance.
 * Carpenters / interior designers quote after a site visit: listed prices are "from"
 * prices, so there's no 5× cap, and they can set when the work starts.
 */
export default function AcceptRequestModal({ booking, onClose, onAccepted }: {
  booking: { id: string; bookingRef?: string; totalAmountPaise?: number; customerName?: string; eventDate?: string;
             menuDescription?: string; eventType?: string; specialRequests?: string };
  onClose: () => void;
  onAccepted: (totalPaise: number) => void;
}) {
  const listed = booking.totalAmountPaise ?? 0;
  const siteVisit = isSiteVisitType(typeOf(booking.menuDescription) ?? booking.eventType);
  const unpriced = listed <= 0;   // quote-only request: the vendor sets the first price
  const [rupeesInput, setRupeesInput] = useState(unpriced ? '' : String(Math.round(listed / 100)));
  const [note, setNote] = useState('');
  const [startDate, setStartDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Per-sq-ft / per-running-ft lines: the vendor enters what they measured; the quote = Σ rate × size.
  const lines = linesOf(booking.menuDescription);
  const measuredLines = siteVisit
    ? lines.map((l, i) => ({ l, i, u: readPriceUnit({ priceUnit: l.priceUnit }) as PriceUnit })).filter(x => isMeasured(x.u))
    : [];
  const [measured, setMeasured] = useState<Record<number, string>>(
    () => Object.fromEntries(measuredLines.map(x => [x.i, String(x.l.qty ?? '')])));

  function applyMeasurements() {
    let sum = 0;
    const parts: string[] = [];
    lines.forEach((l, i) => {
      const u = readPriceUnit({ priceUnit: l.priceUnit });
      if (isMeasured(u)) {
        const size = Math.min(maxQty(u), Math.max(0, Math.floor(Number(measured[i]) || 0)));
        const line = (l.unitPaise ?? 0) * size;
        sum += line;
        if (size > 0) parts.push(`${l.label}: ${qtyLabel(size, u)} × ${rupees(l.unitPaise ?? 0)}${perSuffix(u)} = ${rupees(line)}`);
      } else {
        sum += l.linePaise ?? 0;
      }
    });
    setRupeesInput(String(Math.round(sum / 100)));
    if (parts.length && !note.trim()) setNote(parts.join('\n').slice(0, 500));
  }

  const totalPaise = Math.round((Number(rupeesInput) || 0) * 100);
  const changed = totalPaise !== listed;
  const advance = Math.round(totalPaise * 0.1);   // 10%, mirrors StorefrontPricing.ADVANCE_PCT

  async function accept() {
    setError(null);
    if (!(totalPaise >= 100)) { setError('Enter a total of at least ₹1'); return; }
    if (siteVisit || unpriced) {
      if (totalPaise > MAX_SITE_VISIT_PAISE) { setError('Quotes above ₹25 lakh can\'t be paid online. Contact BhramanKaro support'); return; }
    } else if (listed > 0 && totalPaise > listed * MAX_MULTIPLE) {
      setError(`The quote can be at most ${MAX_MULTIPLE}× the listed price`); return;
    }
    if (changed && !note.trim()) {
      setError(siteVisit ? 'Say what the quote covers: sizes, material, finish' : unpriced ? 'Say what the price covers' : 'Tell the customer why the price changed'); return;
    }
    const token = localStorage.getItem('access_token');
    if (!token) return;
    setSaving(true);
    try {
      await api.acceptVendorBooking(booking.id, token, {
        totalPaise: changed ? totalPaise : undefined,
        note: note.trim() || undefined,
        startDate: siteVisit && startDate ? startDate : undefined,
      });
      onAccepted(totalPaise);
    } catch (e: any) {
      setError(e?.message || 'Could not accept the request');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => !saving && onClose()}>
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-gray-900">{siteVisit || unpriced ? 'Send your quote' : 'Accept booking request'}</h3>
        <p className="text-xs text-gray-500 mt-0.5">
          {booking.bookingRef}{booking.customerName ? ` · ${booking.customerName}` : ''}{booking.eventDate ? ` · ${booking.eventDate}` : ''}
        </p>

        {unpriced && booking.specialRequests && (
          <p className="mt-4 max-h-40 overflow-y-auto rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800 whitespace-pre-line">{booking.specialRequests}</p>
        )}
        {!unpriced && (
          <div className="mt-4 rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm flex justify-between">
            <span className="text-gray-600">{siteVisit ? 'At your starting prices' : 'At your listed prices'}</span>
            <span className="font-semibold">{rupees(listed)}</span>
          </div>
        )}

        {measuredLines.length > 0 && (
          <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2">
            <p className="text-sm font-medium text-gray-800">What you measured</p>
            <p className="text-[11px] text-gray-500 mb-2">The customer&apos;s sizes were a guess. Enter the real ones and tap Work it out.</p>
            <div className="space-y-1.5">
              {measuredLines.map(({ l, i, u }) => (
                <label key={i} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate text-gray-800">{l.label} <span className="text-gray-500">({rupees(l.unitPaise ?? 0)}{perSuffix(u)})</span></span>
                  <input inputMode="numeric" value={measured[i] ?? ''} aria-label={`Measured size for ${l.label}`}
                    onChange={e => setMeasured(m => ({ ...m, [i]: e.target.value.replace(/[^\d]/g, '').slice(0, 5) }))}
                    className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-sm bg-white" />
                  <span className="text-xs text-gray-600 w-16">{qtyLabel(1, u).replace(/^[\d,]+ /, '')}</span>
                </label>
              ))}
            </div>
            <button type="button" onClick={applyMeasurements}
              className="mt-2 text-sm font-semibold text-orange-700 hover:text-orange-800">Work it out →</button>
          </div>
        )}

        <label className="block mt-4">
          <span className="text-sm font-medium text-gray-700">Your quote (total, ₹)</span>
          <input inputMode="numeric" value={rupeesInput}
            onChange={e => setRupeesInput(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-lg font-semibold" />
          <span className="text-[11px] text-gray-500">
            {siteVisit ? 'The full price for the job you measured, including material and labour.'
                       : unpriced ? 'The full price for what the customer asked for, including travel and materials.'
                       : 'Keep it as is, or change it for travel, extra hours, a bigger setup, etc.'}
          </span>
        </label>

        <label className="block mt-3">
          <span className="text-sm font-medium text-gray-700">{siteVisit || unpriced ? 'What the quote covers' : 'Note to the customer'} {changed ? '*' : '(optional)'}</span>
          <textarea rows={siteVisit ? 3 : 2} maxLength={500} value={note} onChange={e => setNote(e.target.value)}
            placeholder={siteVisit ? 'e.g. 2 sliding wardrobes, 7 × 6 ft, 18 mm HDHMR, Merino laminate, soft-close channels. Fitting included.'
              : unpriced ? 'e.g. The full service for about 3 hours, with materials and travel included.'
              : changed ? 'e.g. Includes travel to Lonavala and 2 extra hours' : 'e.g. Looking forward to it! We arrive 1 hour early to set up.'}
            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" />
        </label>

        {siteVisit && (
          <label className="block mt-3">
            <span className="text-sm font-medium text-gray-700">Work starts on (optional)</span>
            <input type="date" min={isoToday()} value={startDate} onChange={e => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" />
          </label>
        )}

        <div className="mt-3 text-xs text-gray-600 space-y-0.5">
          <p>Customer pays now (10% advance): <strong>{rupees(advance)}</strong></p>
          <p>Balance later: {rupees(Math.max(0, totalPaise - advance))}</p>
          <p className="text-gray-500">The customer gets a payment link by email, SMS and in the app. The booking is confirmed once they pay.</p>
        </div>

        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} disabled={saving}
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            Cancel
          </button>
          <button onClick={accept} disabled={saving}
            className="flex-1 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50">
            {saving ? 'Sending…' : siteVisit || unpriced ? `Send quote of ${rupees(totalPaise)}` : changed ? `Accept at ${rupees(totalPaise)}` : 'Accept & send payment link'}
          </button>
        </div>
      </div>
    </div>
  );
}
