// Shared metadata for the location-first services search (/services/search).
// Backend: GET /api/v1/services/listings/search (services-service ServiceSearchService).

export type ServiceCategory = {
  type: string;          // ServiceListingType
  label: string;         // singular, shown on chips ("Cake designer")
  plural: string;        // "cake designers"
  emoji: string;
  landing: string;       // category landing page
  keywords: string[];    // what people type ("birthday cake", "puja") → this type
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { type: 'CAKE_DESIGNER',     label: 'Cake designer',     plural: 'cake designers',     emoji: '🎂', landing: '/services/cake',        keywords: ['cake', 'bakery', 'baker', 'birthday cake', 'wedding cake'] },
  { type: 'DECORATOR',         label: 'Decorator',         plural: 'decorators',         emoji: '🌸', landing: '/services/decor',       keywords: ['decor', 'decoration', 'balloon', 'flower', 'stage'] },
  { type: 'PANDIT',            label: 'Pandit',            plural: 'pandits',            emoji: '🪔', landing: '/services/pandit',      keywords: ['pandit', 'puja', 'pooja', 'priest', 'havan', 'griha pravesh'] },
  { type: 'SINGER',            label: 'Live singer',       plural: 'singers & performers', emoji: '🎤', landing: '/services/live-music', keywords: ['singer', 'music', 'band', 'live music', 'performer', 'ghazal', 'bhajan'] },
  { type: 'MAKEUP_ARTIST',     label: 'Makeup artist',     plural: 'makeup artists',     emoji: '💄', landing: '/services/makeup',      keywords: ['makeup', 'bridal makeup', 'mua', 'hair'] },
  { type: 'MEHENDI',           label: 'Mehndi artist',     plural: 'mehndi artists',     emoji: '🌿', landing: '/services/mehndi',      keywords: ['mehndi', 'mehendi', 'henna'] },
  { type: 'VENUE',             label: 'Wedding venue',     plural: 'venues',             emoji: '🏛️', landing: '/services/venues',      keywords: ['venue', 'venues', 'wedding venue', 'marriage venue', 'event venue', 'party venue'] },
  { type: 'TENT_HOUSE',        label: 'Tent house',        plural: 'tent houses',        emoji: '⛺', landing: '/services/tent-house',  keywords: ['tent', 'shamiana', 'pandal'] },
  { type: 'STAFF_HIRE',        label: 'Event staff',       plural: 'event staff',        emoji: '🧑‍🍳', landing: '/services/staff-hire', keywords: ['staff', 'waiter', 'server', 'bartender', 'helper'] },
  { type: 'APPLIANCE_RENTAL',  label: 'Appliance rental',  plural: 'appliance rentals',  emoji: '🍳', landing: '/services/appliances',  keywords: ['appliance', 'rental', 'grill', 'dispenser', 'chafing'] },
  { type: 'DRIVER_HIRE',       label: 'Driver',            plural: 'drivers',            emoji: '🚗', landing: '/services/driver-hire', keywords: ['driver', 'chauffeur', 'car with driver'] },
  { type: 'CARPENTER',         label: 'Carpenter',         plural: 'carpenters',         emoji: '🪚', landing: '/services/carpenter',   keywords: ['carpenter', 'wardrobe', 'furniture', 'modular kitchen', 'woodwork'] },
  { type: 'INTERIOR_DESIGNER', label: 'Interior designer', plural: 'interior designers', emoji: '🛋️', landing: '/services/interiors',   keywords: ['interior', 'designer', 'home design', 'interiors'] },
  { type: 'COOK',              label: 'Cook',              plural: 'cooks',              emoji: '👨‍🍳', landing: '/cooks',             keywords: ['cook', 'chef', 'catering', 'caterer'] },
];

export const CATEGORY_BY_TYPE: Record<string, ServiceCategory> =
  Object.fromEntries(SERVICE_CATEGORIES.map(c => [c.type, c]));

/**
 * Sub-categories inside a type ("kind"): today the venue types. The backend reads the same
 * phrases from free text too (ServiceSearchService.KIND_PHRASES), so typed text and picked
 * suggestions land on the same results.
 */
export type ServiceSubCategory = { type: string; kind: string; label: string; plural: string; keywords: string[] };

export const SERVICE_SUBCATEGORIES: ServiceSubCategory[] = [
  { type: 'VENUE', kind: 'BANQUET_HALL',      label: 'Banquet hall',      plural: 'banquet halls',      keywords: ['banquet', 'banquet hall', 'marriage hall', 'function hall', 'party hall', 'shaadi hall', 'wedding hall', 'community hall', 'reception hall', 'hall'] },
  { type: 'VENUE', kind: 'LAWN',              label: 'Lawn / garden',     plural: 'lawns & gardens',    keywords: ['lawn', 'marriage lawn', 'wedding lawn', 'garden', 'marriage garden', 'wedding garden'] },
  { type: 'VENUE', kind: 'RESORT',            label: 'Resort',            plural: 'resorts',            keywords: ['resort', 'wedding resort'] },
  { type: 'VENUE', kind: 'HOTEL',             label: 'Hotel',             plural: 'hotel venues',       keywords: ['hotel venue', 'hotel banquet', '5 star hotel'] },
  { type: 'VENUE', kind: 'FARMHOUSE',         label: 'Farmhouse',         plural: 'farmhouses',         keywords: ['farmhouse', 'farm house'] },
  { type: 'VENUE', kind: 'KALYANA_MANDAPAM',  label: 'Kalyana mandapam',  plural: 'kalyana mandapams',  keywords: ['kalyana mandapam', 'mandapam', 'mantapa', 'choultry'] },
  { type: 'VENUE', kind: 'HERITAGE',          label: 'Heritage / palace', plural: 'heritage venues',    keywords: ['heritage', 'haveli', 'palace venue'] },
  { type: 'VENUE', kind: 'ROOFTOP',           label: 'Rooftop',           plural: 'rooftop venues',     keywords: ['rooftop', 'terrace venue'] },
  { type: 'VENUE', kind: 'CONVENTION_CENTRE', label: 'Convention centre', plural: 'convention centres', keywords: ['convention centre', 'convention center', 'convention hall', 'auditorium'] },
];

export function subCategory(type?: string | null, kind?: string | null): ServiceSubCategory | null {
  if (!kind) return null;
  return SERVICE_SUBCATEGORIES.find(s => s.kind === kind && (!type || s.type === type)) ?? null;
}

/** What the "What" box resolves to: a type, optionally a sub-category. */
export type WhatPick = { type: string; kind?: string | null; label: string; emoji: string; hint?: string };

function norm(t: string) {
  return t.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/(es|s)$/, '');
}

/** "puja" → PANDIT, "banquet halls" → VENUE / BANQUET_HALL. Exact matches only; anything else stays free text. */
export function whatForText(text: string): WhatPick | null {
  const raw = text.trim().toLowerCase();
  const t = norm(text);
  if (!t) return null;
  const sub = SERVICE_SUBCATEGORIES.find(s =>
    [s.label, s.plural, ...s.keywords].some(k => { const n = k.toLowerCase(); return n === raw || norm(n) === t; }));
  if (sub) return pickFor(sub);
  const c = SERVICE_CATEGORIES.find(c =>
    [c.label, c.plural, c.type, ...c.keywords].some(k => { const n = k.toLowerCase(); return n === raw || norm(n) === t; }));
  return c ? { type: c.type, label: c.label, emoji: c.emoji } : null;
}

function pickFor(s: ServiceSubCategory): WhatPick {
  const parent = CATEGORY_BY_TYPE[s.type];
  return { type: s.type, kind: s.kind, label: s.label, emoji: parent?.emoji ?? '🏷️', hint: parent ? `in ${parent.plural}` : undefined };
}

/** Suggestions for the "What" box: matching sub-categories first ("banq" → Banquet hall), then types. */
export function matchingWhat(text: string, limit = 8): WhatPick[] {
  const t = text.trim().toLowerCase();
  const cats = (t
    ? SERVICE_CATEGORIES.filter(c =>
        c.label.toLowerCase().includes(t) || c.plural.toLowerCase().includes(t) ||
        c.keywords.some(k => k.includes(t) || t.includes(k)))
    : SERVICE_CATEGORIES
  ).map(c => ({ type: c.type, label: c.label, emoji: c.emoji } as WhatPick));
  if (!t) return cats.slice(0, limit);
  const subs = SERVICE_SUBCATEGORIES
    .filter(s => t.length >= 3 && (s.label.toLowerCase().includes(t) ||
      s.keywords.some(k => k.startsWith(t) || (t.length >= 4 && k.includes(t)) || t.includes(k))))
    .map(pickFor);
  // A venue word also offers "all venues".
  const withParent = subs.length && !cats.some(c => c.type === subs[0].type)
    ? [...subs, ...SERVICE_CATEGORIES.filter(c => c.type === subs[0].type).map(c => ({ type: c.type, label: `All ${c.plural}`, emoji: c.emoji } as WhatPick))]
    : subs;
  return [...withParent, ...cats].slice(0, limit);
}

export const POPULAR_CITIES = ['Bangalore', 'Hyderabad', 'Mumbai', 'Delhi', 'Pune', 'Chennai', 'Kolkata', 'Lucknow', 'Patna', 'Jaipur'];

export type SearchLocation = { where?: string; lat?: number; lng?: number; label?: string };

const LOC_KEY = 'svc-search-loc';

/** Last location the visitor searched with (this browser only; a convenience, may be empty). */
export function loadSavedLocation(): SearchLocation | null {
  try {
    const raw = localStorage.getItem(LOC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveLocation(loc: SearchLocation | null) {
  try {
    if (loc && (loc.where || loc.lat != null)) localStorage.setItem(LOC_KEY, JSON.stringify(loc));
    else localStorage.removeItem(LOC_KEY);
  } catch { /* private mode */ }
}

export function searchHref(p: { type?: string | null; kind?: string | null; q?: string | null } & SearchLocation): string {
  const qs = new URLSearchParams();
  if (p.type) qs.set('type', p.type);
  if (p.type && p.kind) qs.set('kind', p.kind);
  if (p.q) qs.set('q', p.q);
  if (p.lat != null && p.lng != null) {
    qs.set('lat', p.lat.toFixed(5));
    qs.set('lng', p.lng.toFixed(5));
    if (p.label) qs.set('near', p.label);
  } else if (p.where) {
    qs.set('where', p.where);
  }
  const s = qs.toString();
  return `/services/search${s ? `?${s}` : ''}`;
}

/** Browser GPS (one shot). Rejects with a friendly message. */
export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Location isn’t available in this browser. Type your city or pincode instead.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      e => reject(new Error(e.code === 1
        ? 'Location permission was denied. Type your city or pincode instead.'
        : 'Couldn’t get your location. Type your city or pincode instead.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}

export function formatFromPrice(paise?: number | null, unit?: string | null): string | null {
  if (!paise || paise <= 0) return null;
  const r = paise / 100;
  const amt = r >= 100000 ? `₹${(r / 100000).toFixed(r >= 1000000 ? 0 : 1)}L` : `₹${Math.round(r).toLocaleString('en-IN')}`;
  const per = unit === 'SQFT' ? ' / sq ft' : unit === 'RFT' ? ' / running ft' : unit === 'PIECE' ? ' / piece' : '';
  return amt + per;
}
