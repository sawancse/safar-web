/**
 * Prices of the fixed-price pages as set by an admin: kind → item key → paise. The catalogs hold
 * the standard prices, used until these are loaded. The server prices the booking itself and
 * refuses one whose shown total differs, so an old price on screen can never be charged.
 */
export type FixedPrices = Record<string, Record<string, number>>;

export function livePrice(prices: FixedPrices, kind: string, key: string, standard: number): number {
  return prices[kind]?.[key] ?? standard;
}

/** The catalog items with their current price in `field`. */
export function priced<T extends { key: string }>(prices: FixedPrices, kind: string, items: T[], field: keyof T): T[] {
  return items.map(i => ({ ...i, [field]: livePrice(prices, kind, i.key, Number(i[field])) }));
}

/** Lowest current price, for "… onwards". */
export function lowest<T extends { key: string }>(prices: FixedPrices, kind: string, items: T[], field: keyof T): number {
  return Math.min(...priced(prices, kind, items, field).map(i => Number(i[field])));
}

/** For server components: at most 5 minutes old. */
export async function loadFixedPrices(): Promise<FixedPrices> {
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  try {
    const r = await fetch(`${base}/api/v1/services/fixed-prices`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(5000) });
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
}

/**
 * Extra for the customer's date on a service's price: weekend or muhurat day, only the higher one.
 * Same rule and rounding as ServicePriceList on the server.
 */
export function datePrice(prices: FixedPrices, type: string, isoDate: string, paise: number): { dateCharge: number; dateReason: string; dateRate: number } {
  const day = isoDate ? new Date(`${isoDate}T00:00:00Z`).getUTCDay() : -1;
  const weekend = day === 0 || day === 6 ? livePrice(prices, 'WEEKEND_PCT', type, 0) : 0;
  const muhurat = isoDate && livePrice(prices, 'MUHURAT_DATE', isoDate, 0) > 0 ? livePrice(prices, 'MUHURAT_PCT', type, 0) : 0;
  const dateRate = Math.max(weekend, muhurat);
  return {
    dateCharge: Math.round(paise * dateRate / 1_000_000) * 100,
    dateReason: dateRate === 0 ? '' : muhurat >= weekend ? 'Muhurat day' : 'Weekend',
    dateRate,
  };
}
