/** Supaul and Triveniganj: the Hindi wedding page, its sharing kit and flyer. */
import type { PublicListing } from './service-seo';

export const SUPAUL_URL = 'https://bhramankaro.com/supaul';
/** Answered by the BhramanKaro team in the WhatsApp app. */
export const TEAM_PHONE = '7367034295';

/** Sections in the order a family plans a wedding. `id` is also the link (#tent) and the drawing's name. */
export const GROUPS: { id: string; types: string[]; title: string; line: string; need: string }[] = [
  { id: 'tent', types: ['TENT_HOUSE'], title: 'टेंट हाउस', line: 'पंडाल, कुर्सी और शादी का पूरा टेंट', need: 'TENT_HOUSE' },
  { id: 'hall', types: ['VENUE'], title: 'मैरिज हॉल', line: 'शादी और रिसेप्शन के लिए हॉल', need: 'VENUE' },
  { id: 'decor', types: ['DECORATOR'], title: 'सजावट', line: 'शादी, जन्मदिन और गृह प्रवेश की सजावट', need: 'DECORATOR' },
  { id: 'car', types: ['DRIVER_HIRE'], title: 'गाड़ी और ड्राइवर', line: 'बारात, विदाई और बाहर जाने के लिए', need: 'DRIVER_HIRE' },
  { id: 'puja', types: ['PANDIT'], title: 'पंडित जी', line: 'गृह प्रवेश और घर की पूजा', need: 'PANDIT' },
  { id: 'makeup', types: ['MAKEUP_ARTIST', 'MEHENDI'], title: 'मेकअप', line: 'शादी और पार्टी के लिए मेकअप', need: 'MAKEUP_ARTIST' },
  { id: 'more', types: ['APPLIANCE_RENTAL', 'STAFF_HIRE', 'CARPENTER', 'CAKE_DESIGNER', 'SINGER'], title: 'और भी मदद', line: 'गैस चूल्हा किराए पर, बढ़ई और दूसरे काम', need: 'OTHER' },
];

export type DriverRates = { cars?: { pricing?: string; perKmPaise?: number; dailyRentPaise?: number }[]; driverOnly?: { enabled?: boolean; hourlyBasePaise?: number; baseHours?: number } };
export type LocalListing = PublicListing & {
  driverRates?: DriverRates | null;
  venue?: { vegPlatePaise?: number; maxGuests?: number } | null;
};

const rs = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
const least = (v: (number | undefined)[]) => { const p = v.filter((x): x is number => !!x && x > 0); return p.length ? Math.min(...p) : null; };

/** The vendor's own lowest price, in words: "₹10/किमी से". Null = the vendor quotes a price. */
export function priceLabel(l: LocalListing, itemPrice: number | null): string | null {
  if (l.serviceType === 'DRIVER_HIRE') {
    const km = least((l.driverRates?.cars ?? []).filter(c => c.pricing === 'PER_KM').map(c => c.perKmPaise));
    if (km) return `${rs(km)}/किमी से`;
    const day = least((l.driverRates?.cars ?? []).map(c => c.dailyRentPaise));
    return day ? `${rs(day)}/दिन से` : null;
  }
  if (l.serviceType === 'VENUE') return l.venue?.vegPlatePaise ? `${rs(l.venue.vegPlatePaise)}/प्लेट से` : null;
  return itemPrice ? `${rs(itemPrice)} से` : null;
}

/** Letters and digits only, so the code survives links and QR codes: "Ram Mithai" → "ram-mithai". */
export const shareCode = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

/** A link whose requests show in admin as "<source> · <who>-<what>". */
export function trackedLink(source: string, who: string, what: string): string {
  const q = new URLSearchParams({ utm_source: source, utm_campaign: [shareCode(who), what].filter(Boolean).join('-') || 'share' });
  const hash = GROUPS.some(g => g.id === what) ? `#${what}` : '';
  return `${SUPAUL_URL}?${q}${hash}`;
}
