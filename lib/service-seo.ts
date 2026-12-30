/**
 * Server-side helpers for search-engine friendly service pages: storefronts
 * (/services/storefront/[slug]) and city pages (/services/in/[city]/[type]).
 * Only used from server components / route handlers.
 */

import { citySlug } from './city-slug';
import { tentCity } from './tents';

export const SITE = 'https://bhramankaro.com';

const API = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

/** Vendor type → wording and the city-page path segment. */
export const SERVICE_TYPES: Record<string, { label: string; plural: string; path: string; occasions: string }> = {
  SINGER:            { label: 'Live singer & band', plural: 'Live singers & bands', path: 'singers', occasions: 'weddings, sangeet, parties and corporate events' },
  PANDIT:            { label: 'Pandit ji', plural: 'Pandits', path: 'pandits', occasions: 'pujas, weddings, griha pravesh and havans' },
  DECORATOR:         { label: 'Event decorator', plural: 'Event decorators', path: 'decorators', occasions: 'weddings, birthdays, haldi, mehndi and parties' },
  CAKE_DESIGNER:     { label: 'Cake designer', plural: 'Cake designers', path: 'cake-designers', occasions: 'birthdays, weddings and anniversaries' },
  MEHENDI:           { label: 'Mehndi artist', plural: 'Mehndi artists', path: 'mehndi-artists', occasions: 'weddings, Karva Chauth, Teej and festivals' },
  MAKEUP_ARTIST:     { label: 'Makeup artist', plural: 'Makeup artists', path: 'makeup-artists', occasions: 'bridal, party and engagement makeup' },
  TENT_HOUSE:        { label: 'Tent house', plural: 'Tent houses', path: 'tent-house', occasions: 'weddings, functions and community events' },
  STAFF_HIRE:        { label: 'Event staff', plural: 'Event staff', path: 'event-staff', occasions: 'weddings, parties and functions' },
  APPLIANCE_RENTAL:  { label: 'Appliance rental', plural: 'Appliance rentals', path: 'appliance-rental', occasions: 'events, guests and short stays' },
  DRIVER_HIRE:       { label: 'Driver on hire', plural: 'Drivers on hire', path: 'drivers', occasions: 'outstation trips, city errands and events' },
  CARPENTER:         { label: 'Carpenter', plural: 'Carpenters', path: 'carpenters', occasions: 'furniture, wardrobes and home repairs' },
  INTERIOR_DESIGNER: { label: 'Interior designer', plural: 'Interior designers', path: 'interior-designers', occasions: 'homes, offices and renovations' },
  VENUE:             { label: 'Event venue', plural: 'Banquet halls & venues', path: 'venues', occasions: 'weddings, receptions and parties' },
};

export function typeByPath(path: string): string | null {
  const p = path.toLowerCase();
  return Object.keys(SERVICE_TYPES).find(t => SERVICE_TYPES[t].path === p) ?? null;
}

export { citySlug };

export function cityName(slugOrName: string): string {
  return decodeURIComponent(slugOrName).replace(/-/g, ' ').trim()
    .replace(/\s+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function storefrontUrl(l: { serviceType?: string; vendorSlug: string }): string {
  return l.serviceType === 'VENUE' ? `/services/venues/${l.vendorSlug}` : `/services/storefront/${l.vendorSlug}`;
}

export function cityPageUrl(type: string, city: string): string | null {
  const t = SERVICE_TYPES[type];
  const c = citySlug(city);
  const tent = type === 'TENT_HOUSE' && tentCity(c);
  if (tent) return `/tent/${tent.slug}`;
  return t && c ? `/services/in/${c}/${t.path}` : null;
}

/** Every city a vendor serves: home city first, then the rest, without duplicates (case-insensitive). */
export function vendorCities(l: { homeCity?: string | null; cities?: string[] | null }): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of [l.homeCity, ...(l.cities ?? [])]) {
    if (!c || !c.trim()) continue;
    const k = citySlug(c);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(cityName(c));
  }
  return out;
}

export const inr = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;

export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
}

/** True when `text` only repeats the name (e.g. tagline "MausiquiTheBand" for "Mausiqui The Band"). */
export function sameAsName(text: string | null | undefined, name: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
  return !text || !n(text) || n(text) === n(name);
}

/** A JSON-LD <script> body that can't break out of the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export class NotFoundError extends Error {}

/** GET from the API. Throws NotFoundError on 404, Error on anything else (so pages don't 404 when the API is down). */
export async function apiGet<T>(path: string, revalidate = 300): Promise<T> {
  const res = await fetch(`${API}${path}`, { next: { revalidate } });
  // The services API answers 400 "not found" for unknown slugs / ids.
  if (res.status === 404 || res.status === 400) throw new NotFoundError(path);
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

export type PublicListing = {
  cook?: { chefProfileId?: string | null } | null;   // COOK only: the page customers book on
  id: string;
  serviceType: string;
  businessName: string;
  vendorSlug: string;
  heroImageUrl?: string | null;
  tagline?: string | null;
  aboutMd?: string | null;
  status: string;
  homeCity?: string | null;
  homePincode?: string | null;
  cities?: string[] | null;
  avgRating?: number | null;
  ratingCount?: number | null;
  completedBookingsCount?: number | null;
  outstationCapable?: boolean | null;
  updatedAt?: string | null;
  createdAt?: string | null;
};

export type PublicItem = {
  id: string;
  title: string;
  descriptionMd?: string | null;
  basePricePaise: number;
  heroPhotoUrl?: string | null;
  photos?: string[] | null;
  status?: string | null;
};

/** All verified vendors (any type), or [] if the API can't be reached. */
export async function verifiedListings(revalidate = 3600): Promise<PublicListing[]> {
  try {
    return await apiGet<PublicListing[]>('/api/v1/services/listings', revalidate);
  } catch {
    return [];
  }
}

/** Lowest package price, or null. */
export function fromPrice(items: PublicItem[]): number | null {
  const prices = items.map(i => i.basePricePaise).filter(p => typeof p === 'number' && p > 0);
  return prices.length ? Math.min(...prices) : null;
}
