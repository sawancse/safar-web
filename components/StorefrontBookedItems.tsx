/**
 * Items of a direct storefront booking, with the customer's per-item choices
 * (singer: genre, sound equipment, arrival time, song requests).
 * Reads booking.menuDescription written by services-service
 * StorefrontBookingService: { source: 'STOREFRONT', items: [{ label, qty, unitPaise,
 * addonPaise?, linePaise, choices? }] }.
 */

import { optionLabel, tentRows } from '@/lib/occasions';
import { isMeasured, perSuffix, qtyLabel, readPriceUnit } from '@/lib/price-unit';

export type StorefrontLine = {
  itemId?: string;
  label?: string;
  qty?: number;
  unitPaise?: number;
  units?: number;
  priceUnit?: string;          // SQFT / RFT / PIECE (missing = per job)
  addonPaise?: number;
  linePaise?: number;
  choices?: { genre?: string; sound?: string; soundPricePaise?: number; arrivalTime?: string; songRequests?: string };
};

export function storefrontLines(md: any): StorefrontLine[] {
  return md?.source === 'STOREFRONT' && Array.isArray(md.items) ? md.items : [];
}

const rupees = (p?: number) => `₹${((p ?? 0) / 100).toLocaleString('en-IN')}`;

export type StorefrontQuote = { listedPaise: number; quotedPaise: number; note?: string; at?: string };

/**
 * Request-first storefront booking info (vendor reviews + accepts before the customer pays).
 * Returns null for anything that isn't a REQUEST_FIRST storefront booking.
 */
export function storefrontRequestInfo(booking: any): { vendor: string; quote: StorefrontQuote | null } | null {
  let md: any;
  try { md = typeof booking?.menuDescription === 'string' ? JSON.parse(booking.menuDescription) : null; } catch { return null; }
  if (md?.source !== 'STOREFRONT' || md?.bookingMode !== 'REQUEST_FIRST') return null;
  const q = md.quote && typeof md.quote === 'object' ? md.quote : null;
  return {
    vendor: md.businessName || booking?.chefName || 'The vendor',
    quote: q ? { listedPaise: Number(q.listedPaise) || 0, quotedPaise: Number(q.quotedPaise) || 0, note: q.note || undefined, at: q.at } : null,
  };
}

/** "8:06 pm today" / "8:00 am tomorrow" / "8:00 am, 28 Dec" in Indian time; null once it has passed. */
export function replyByLabel(at?: string | null): string | null {
  const t = at ? new Date(at) : null;
  if (!t || isNaN(t.getTime()) || t.getTime() <= Date.now()) return null;
  const zone = { timeZone: 'Asia/Kolkata' } as const;
  const day = (d: Date) => d.toLocaleDateString('en-CA', zone);
  const time = t.toLocaleTimeString('en-IN', { ...zone, hour: 'numeric', minute: '2-digit' });
  if (day(t) === day(new Date())) return `${time} today`;
  if (day(t) === day(new Date(Date.now() + 86400000))) return `${time} tomorrow`;
  return `${time}, ${t.toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short' })}`;
}

/** What the customer is told while the vendor still has to confirm. */
export function ReplyDeadline({ at }: { at?: string | null }) {
  const by = replyByLabel(at);
  if (!by) return null;
  return (
    <p className="mt-1">
      ⏰ They have until <strong>{by}</strong> to confirm. If they don&apos;t, we cancel the request automatically and you pay nothing.
    </p>
  );
}

export function soundLabel(c: StorefrontLine['choices'], addonPaise?: number): string | null {
  switch (c?.sound) {
    case 'WITH': return `With sound equipment${addonPaise ? ` (+${rupees(addonPaise)})` : ''}`;
    case 'WITHOUT': return 'Without sound equipment — you arrange it';
    case 'INCLUDED': return 'Sound equipment included';
    default: return null;
  }
}

/** Short chips for booking cards: "🎵 Sufi", "🔊 With sound", "⏰ Arrive 18:30". */
export function storefrontChoiceTags(md: any): string[] {
  const tags: string[] = [];
  for (const l of storefrontLines(md)) {
    const c = l.choices;
    if (!c) continue;
    if (c.genre) tags.push(`🎵 ${c.genre}`);
    if (c.sound === 'WITH' || c.sound === 'INCLUDED') tags.push('🔊 With sound');
    if (c.sound === 'WITHOUT') tags.push('🔇 No sound equipment');
    if (c.arrivalTime) tags.push(`⏰ Arrive ${c.arrivalTime}`);
    if (c.songRequests) tags.push('🎶 Song requests');
  }
  return Array.from(new Set(tags));
}

export default function StorefrontBookedItems({ md, compact = false }: { md: any; compact?: boolean }) {
  const lines = storefrontLines(md);
  if (!lines.length) return null;
  // Occasion (any vendor) + tent house details (functions, dates, site, extra days).
  const details: [string, string | null][] = [
    ['Occasion', md?.occasion ? optionLabel(md.occasion) : null],
    ...tentRows(md),
  ];
  const shown = details.filter(([, v]) => v);
  return (
    <>
    {shown.length > 0 && (
      <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 ${compact ? 'text-xs mb-2' : 'text-sm bg-white border rounded-xl p-4 mb-3'}`}>
        {shown.map(([k, v]) => <div key={k} className="contents"><dt className="text-gray-500">{k}</dt><dd className="text-gray-900">{v}</dd></div>)}
      </dl>
    )}
    <ul className={compact ? 'space-y-2' : 'space-y-3'}>
      {lines.map((l, i) => {
        const c = l.choices;
        const sound = soundLabel(c, l.addonPaise);
        return (
          <li key={l.itemId ?? i} className={compact ? 'text-xs' : 'bg-white border rounded-xl p-4'}>
            <div className="flex justify-between gap-3">
              <span className={`font-semibold text-gray-900 ${compact ? '' : 'text-sm'}`}>
                {l.label || 'Item'}
                {(() => {
                  const u = readPriceUnit({ priceUnit: l.priceUnit });
                  if (isMeasured(u)) return <span className="text-gray-500 font-normal"> · {qtyLabel(l.qty ?? 1, u)} × {rupees(l.unitPaise)}{perSuffix(u)}</span>;
                  return (l.qty ?? 1) > 1 && <span className="text-gray-500 font-normal"> × {l.qty}</span>;
                })()}
              </span>
              {l.linePaise != null && <span className={`font-medium text-gray-800 ${compact ? '' : 'text-sm'}`}>{rupees(l.linePaise)}</span>}
            </div>
            {c && (
              <dl className={`mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 ${compact ? '' : 'text-sm'}`}>
                {c.genre && <><dt className="text-gray-500">Genre</dt><dd className="text-gray-900">{c.genre}</dd></>}
                {sound && <><dt className="text-gray-500">Sound</dt><dd className="text-gray-900">{sound}</dd></>}
                {c.arrivalTime && <><dt className="text-gray-500">Artist arrives</dt><dd className="text-gray-900 font-semibold">{c.arrivalTime}</dd></>}
                {c.songRequests && <><dt className="text-gray-500">Song requests</dt><dd className="text-gray-900 whitespace-pre-wrap">{c.songRequests}</dd></>}
              </dl>
            )}
          </li>
        );
      })}
    </ul>
    </>
  );
}
