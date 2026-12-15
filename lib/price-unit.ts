// What a storefront item's price is "per" — mirrors PriceUnit.java (services-service).
// Stored in the item's options JSON as `options.priceUnit`. Carpenters and interior
// designers mostly price by area or length (wardrobe ₹250 / sq ft, kitchen counter
// ₹1,800 / running ft): the customer enters an approximate size, the estimate is
// rate × size, and the vendor measures at the site visit before the final quote.
import { isSiteVisitType } from './site-visit';

export type PriceUnit = 'JOB' | 'PIECE' | 'SQFT' | 'RFT';

export const PRICE_UNITS: { value: PriceUnit; label: string; hint: string }[] = [
  { value: 'SQFT',  label: 'per sq ft',      hint: 'Wardrobes, kitchens, panelling, false ceiling' },
  { value: 'RFT',   label: 'per running ft', hint: 'Kitchen counters, skirting, shelves, railings' },
  { value: 'PIECE', label: 'per piece',      hint: 'Doors, beds, tables, fittings' },
  { value: 'JOB',   label: 'per job (fixed)', hint: 'Repairs, assembly, a fixed package' },
];

const MAX: Record<PriceUnit, number> = { JOB: 50, PIECE: 50, SQFT: 10_000, RFT: 2_000 };
const SHORT: Record<PriceUnit, string> = { JOB: '', PIECE: 'piece', SQFT: 'sq ft', RFT: 'running ft' };

/** A starting size when the customer adds a measured item (they change it). */
export const DEFAULT_SIZE: Record<PriceUnit, number> = { JOB: 1, PIECE: 1, SQFT: 50, RFT: 10 };

/** Largest size / count a cart line may hold. Also the cart's storage cap. */
export const MAX_LINE_QTY = MAX.SQFT;

export function readPriceUnit(options?: Record<string, any> | null): PriceUnit {
  const raw = String(options?.priceUnit ?? '').toUpperCase();
  return (['JOB', 'PIECE', 'SQFT', 'RFT'] as const).includes(raw as PriceUnit) ? (raw as PriceUnit) : 'JOB';
}

/** The unit that applies when booking: sq ft / running ft only for carpenters and interior designers. */
export function priceUnitFor(options: Record<string, any> | null | undefined, serviceType?: string | null): PriceUnit {
  const u = readPriceUnit(options);
  return isMeasured(u) && !isSiteVisitType(serviceType) ? 'JOB' : u;
}

export const isMeasured = (u: PriceUnit) => u === 'SQFT' || u === 'RFT';
export const maxQty = (u: PriceUnit) => MAX[u];

/** " / sq ft", " / running ft", " / piece" or "" — goes right after the price. */
export const perSuffix = (u: PriceUnit) => (SHORT[u] ? ` / ${SHORT[u]}` : '');

/** "120 sq ft", "3 pieces", "×2" — how much of an item a booking line is for. */
export function qtyLabel(qty: number, u: PriceUnit): string {
  if (isMeasured(u)) return `${qty.toLocaleString('en-IN')} ${SHORT[u]}`;
  if (u === 'PIECE') return `${qty} piece${qty === 1 ? '' : 's'}`;
  return `×${qty}`;
}
