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
  /** Hotel name that was matched, or null for a plain city search. */
  hotelName?: string | null;
  /** City the search was limited to, or null when it ran across India. */
  city?: string | null;
  /** Area or landmark searched around, e.g. "Gachibowli, Hyderabad"; null otherwise. */
  area?: string | null;
  /** State or district searched as a whole, e.g. "Goa"; null otherwise. */
  region?: string | null;
}

// ── booking ───────────────────────────────────────────────────────────────

export type HotelBookingStatus =
  | 'PRICE_CHECKED' | 'PAYMENT_PENDING' | 'PAID' | 'CONFIRMED'
  | 'FAILED' | 'REFUNDED' | 'CANCELLED' | 'EXPIRED';

export interface HotelBookingView {
  id: string;
  bookingRef: string;
  status: HotelBookingStatus;
  supplier: string;
  hotelId: string;
  hotelName: string | null;
  city: string | null;
  roomName: string | null;
  boardName: string | null;
  checkin: string;
  checkout: string;
  rooms: number;
  adults: number;
  children: number;
  refundable: boolean | null;
  cancelPenalties: HotelCancelPenalty[];
  pricePaise: number;
  payAtHotelPaise: number;
  currency: string;
  priceExpiresAt: string | null;
  priceChanged: boolean;
  cancellationChanged: boolean;
  boardChanged: boolean;
  hotelConfirmationCode: string | null;
  refundAmountPaise: number | null;
  failureReason: string | null;
  createdAt: string;
}

export interface HotelPrebookRequest {
  offerId: string;
  checkin: string;
  checkout: string;
  rooms: number;
  adults: number;
  hotelName?: string;
  city?: string;
}

export interface HotelGuestInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
}

export interface HotelPaymentOrderRequest {
  holder: HotelGuestInput;
  roomGuests?: HotelGuestInput[];
}

export interface HotelPaymentOrder {
  bookingId: string;
  bookingRef: string;
  razorpayOrderId: string;
  razorpayKeyId: string | null;
  amountPaise: number;
  currency: string;
  sandbox: boolean;
}

/** Online booking on the web. Off until a live test booking has been approved. */
export const HOTEL_BOOKING_ENABLED = process.env.NEXT_PUBLIC_HOTEL_BOOKING_ENABLED === 'true';

export const HOTEL_STATUS_LABEL: Record<HotelBookingStatus, string> = {
  PRICE_CHECKED: 'Awaiting payment',
  PAYMENT_PENDING: 'Awaiting payment',
  PAID: 'Confirming with hotel',
  CONFIRMED: 'Confirmed',
  FAILED: 'Not confirmed — refund pending',
  REFUNDED: 'Not confirmed — refunded',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

export function formatStayDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** Penalty schedule in plain words, e.g. "Free until 30 Dec, then ₹1,500". */
export function penaltyLines(b: { refundable: boolean | null; cancelPenalties: HotelCancelPenalty[] }): string[] {
  if (b.refundable === false) return ['Non-refundable: no refund if you cancel.'];
  const ps = (b.cancelPenalties || []).filter((p) => p.from);
  if (!ps.length) return ['Free cancellation before check-in (subject to the hotel policy).'];
  return ps.map((p) => {
    const d = new Date(String(p.from).replace(' ', 'T'));
    const when = isNaN(d.getTime()) ? String(p.from)
      : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return p.amountPaise > 0
      ? `From ${when}: cancellation charge ₹${Math.round(p.amountPaise / 100).toLocaleString('en-IN')}`
      : `From ${when}: free cancellation`;
  });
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
