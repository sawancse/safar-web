/**
 * Per-vendor cart for direct storefront bookings. Kept in localStorage so it
 * survives the login redirect between the storefront and checkout.
 * Only item ids + quantities are stored — prices are always re-read from the
 * server (and re-priced server-side at booking time).
 */
export type StorefrontCart = Record<string, number>; // itemId → qty (or sq ft / running ft, see price-unit.ts)

const key = (listingId: string) => `bk_sf_cart_${listingId}`;
export const MAX_QTY = 50;
// Storage cap: per-sq-ft lines hold an area, so they can go far above MAX_QTY.
// Pages clamp each line to its own unit's max (price-unit.ts); the server re-checks.
const MAX_STORED = 10_000;

export function readCart(listingId: string): StorefrontCart {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(localStorage.getItem(key(listingId)) || '{}');
    const out: StorefrontCart = {};
    Object.entries(raw).forEach(([id, q]) => {
      const n = Math.floor(Number(q));
      if (n > 0) out[id] = Math.min(n, MAX_STORED);
    });
    return out;
  } catch {
    return {};
  }
}

export function writeCart(listingId: string, cart: StorefrontCart) {
  if (typeof window === 'undefined') return;
  const clean: StorefrontCart = {};
  Object.entries(cart).forEach(([id, q]) => { if (q > 0) clean[id] = Math.min(q, MAX_STORED); });
  if (Object.keys(clean).length === 0) localStorage.removeItem(key(listingId));
  else localStorage.setItem(key(listingId), JSON.stringify(clean));
}

export function clearCart(listingId: string) {
  if (typeof window !== 'undefined') localStorage.removeItem(key(listingId));
}

/** Rental days, inclusive of both dates (min 1) — mirrors StorefrontPricing.rentalDays on the server. */
export function rentalDays(start?: string, end?: string): number {
  if (!start || !end) return 1;
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  if (isNaN(s) || isNaN(e) || e < s) return 1;
  return Math.round((e - s) / 86_400_000) + 1;
}

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
