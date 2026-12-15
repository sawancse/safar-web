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
  { type: 'VENUE',             label: 'Wedding venue',     plural: 'venues',             emoji: '🏛️', landing: '/services/venues',      keywords: ['venue', 'banquet', 'hall', 'marriage hall', 'lawn'] },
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

/** "puja at home" → PANDIT. Exact label/keyword match only; anything else stays free text. */
export function categoryForText(text: string): ServiceCategory | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  return SERVICE_CATEGORIES.find(c =>
    c.label.toLowerCase() === t || c.plural.toLowerCase() === t || c.type.toLowerCase() === t ||
    c.keywords.some(k => k === t)) ?? null;
}

export function matchingCategories(text: string, limit = 6): ServiceCategory[] {
  const t = text.trim().toLowerCase();
  if (!t) return SERVICE_CATEGORIES.slice(0, limit);
  return SERVICE_CATEGORIES.filter(c =>
    c.label.toLowerCase().includes(t) || c.plural.toLowerCase().includes(t) ||
    c.keywords.some(k => k.includes(t) || t.includes(k))).slice(0, limit);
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

export function searchHref(p: { type?: string | null; q?: string | null } & SearchLocation): string {
  const qs = new URLSearchParams();
  if (p.type) qs.set('type', p.type);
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
