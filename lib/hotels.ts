// Types + helpers for partner hotels (hotel-supply-service: LiteAPI now, TBO later).
// Prices are for the whole stay and all rooms, in paise, already including our margin.

export interface HotelCancelPenalty {
  from: string | null;
  amountPaise: number;
}

export interface HotelRoomOffer {
  offerId: string;
  roomName: string;
  boardName: string | null;
  refundable: boolean;
  pricePaise: number;
  payAtHotelPaise: number;
  cancelPenalties: HotelCancelPenalty[];
}

export interface HotelResult {
  supplier: string;
  hotelId: string;
  name: string | null;
  address: string | null;
  city: string | null;
  stars: number | null;
  rating: number | null;
  reviewCount: number | null;
  latitude: number | null;
  longitude: number | null;
  photoUrl: string | null;
  fromPricePaise: number;
  offers: HotelRoomOffer[];
}

export interface HotelSearchResponse {
  hotels: HotelResult[];
  count: number;
  nights: number;
  suppliers: string[];
  supplierErrors: string[];
}

/** Hotels show in the menu unless explicitly switched off. */
export const HOTELS_ENABLED = process.env.NEXT_PUBLIC_HOTELS_ENABLED !== 'false';

export const POPULAR_HOTEL_CITIES = ['Hyderabad', 'Bengaluru', 'Goa', 'Mumbai', 'New Delhi', 'Jaipur', 'Chennai', 'Udaipur'];

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

/** "Free cancellation until 30 Dec" when the first penalty has a date, else "Free cancellation". */
export function cancellationLabel(o: HotelRoomOffer): string {
  if (!o.refundable) return 'Non-refundable';
  const first = o.cancelPenalties?.find((p) => p.from && p.amountPaise > 0);
  if (!first?.from) return 'Free cancellation';
  const d = new Date(first.from.replace(' ', 'T'));
  if (isNaN(d.getTime())) return 'Free cancellation';
  return `Free cancellation until ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}
