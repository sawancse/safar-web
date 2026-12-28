// Catalog for Book-a-Singer flow. Unlike cake/decor/pandit the customer
// doesn't pick a specific singer upfront — they specify occasion, genre
// and equipment preference, and the platform books the first available
// singer that matches (hence the "Check Availability" CTA on the summary).
// The gallery on the landing is social proof, not a selector.

import { datePrice, livePrice, type FixedPrices } from '@/lib/fixed-prices';

export type SingerGenre =
  | 'BOLLYWOOD' | 'CLASSICAL' | 'WESTERN' | 'SUFI' | 'GHAZAL'
  | 'ROCK'      | 'JAZZ'      | 'INDIAN_FOLK' | 'KIRTAN_BHAJAN' | 'TAMIL_TELUGU';

export const OCCASIONS = [
  { key: 'SHADI_KA_GHAR', label: 'Shadi ka Ghar',    icon: '💍' },
  { key: 'SANGEET',       label: 'Sangeet',          icon: '🎶' },
  { key: 'MEHENDI',       label: 'Mehndi',           icon: '🌿' },
  { key: 'HALDI',         label: 'Haldi',            icon: '💛' },
  { key: 'WEDDING',       label: 'Wedding',          icon: '💍' },
  { key: 'RECEPTION',     label: 'Reception',        icon: '🥂' },
  { key: 'ENGAGEMENT',    label: 'Engagement',       icon: '💎' },
  { key: 'ANNIVERSARY',   label: 'Anniversary',      icon: '💝' },
  { key: 'BIRTHDAY',      label: 'Birthday',         icon: '🎂' },
  { key: 'COCKTAIL',      label: 'Cocktail Night',   icon: '🍹' },
  { key: 'CORPORATE',     label: 'Corporate',        icon: '💼' },
  { key: 'POOJA',         label: 'Pooja / Bhajan',   icon: '🪔' },
  { key: 'OTHER',         label: 'Other',            icon: '🎤' },
];

// Genre → base price (without sound equipment, 2-hour performance).
// Equipment surcharge is flat across genres — see `SOUND_EQUIPMENT_PAISE`.
export const GENRES: { key: SingerGenre; label: string; basePaise: number; tagline: string }[] = [
  { key: 'BOLLYWOOD',      label: 'Bollywood',          basePaise: 900000,  tagline: 'Retro hits, latest chartbusters' },
  { key: 'CLASSICAL',      label: 'Classical (Hindustani/Carnatic)', basePaise: 1200000, tagline: 'Sitar, tabla, vocal recitals' },
  { key: 'WESTERN',        label: 'Western',            basePaise: 1100000, tagline: 'Pop, acoustic, English covers' },
  { key: 'SUFI',           label: 'Sufi',               basePaise: 1100000, tagline: 'Qawwali, devotional' },
  { key: 'GHAZAL',         label: 'Ghazal',             basePaise: 1000000, tagline: 'Urdu poetry, soulful renditions' },
  { key: 'ROCK',           label: 'Rock / Band',        basePaise: 1500000, tagline: 'Full band with electric setup' },
  { key: 'JAZZ',           label: 'Jazz',               basePaise: 1300000, tagline: 'Smooth evening, lounge feel' },
  { key: 'INDIAN_FOLK',    label: 'Indian Folk',        basePaise: 900000,  tagline: 'Rajasthani, Maithili, folk medley' },
  { key: 'KIRTAN_BHAJAN',  label: 'Kirtan / Bhajan',    basePaise: 800000,  tagline: 'Devotional singing, puja-friendly' },
  { key: 'TAMIL_TELUGU',   label: 'Tamil / Telugu',     basePaise: 1000000, tagline: 'Carnatic + film songs' },
];

export const PREFERENCES = [
  { key: 'WITH_SOUND',    label: 'With Sound Equipment',    desc: 'Singer brings mic, speaker, amp, mixer' },
  { key: 'WITHOUT_SOUND', label: 'Without Sound Equipment', desc: 'You provide sound setup or it\'s not needed' },
];

export const SOUND_EQUIPMENT_PAISE = 200000;  // ₹2,000 surcharge
export const DEFAULT_PERFORMANCE_HOURS = 2;
export const OVERTIME_PER_MINUTE_PAISE = 1650; // ₹16.5/min

export const ARRIVAL_SLOTS = [
  '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
  '14:00', '15:00', '16:00', '17:00', '18:00', '19:00',
  '20:00', '21:00', '22:00', '23:00',
];

export function formatSlot(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'pm' : 'am';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hr12} ${period}` : `${hr12}:${String(m).padStart(2, '0')} ${period}`;
}

export function computePrice(genreKey: SingerGenre | '', preference: string | '', couponDiscountPaise = 0, prices: FixedPrices = {}, isoDate = '') {
  const genre = GENRES.find(g => g.key === genreKey);
  if (!genre) return null;
  const base = livePrice(prices, 'GENRE', genre.key, genre.basePaise);
  const equipment = preference === 'WITH_SOUND' ? livePrice(prices, 'FEE', 'sound_equipment', SOUND_EQUIPMENT_PAISE) : 0;
  const date = datePrice(prices, 'LIVE_MUSIC', isoDate, base + equipment);
  const service = base + equipment + date.dateCharge;
  const discount = couponDiscountPaise;
  const taxable = Math.max(0, service - discount);
  const gst = Math.round(taxable * 0.18);
  const total = taxable + gst;
  const advance = Math.round(total * 0.60);
  const balance = total - advance;
  return { ...date, base, equipment, service, discount, gst, total, advance, balance };
}
