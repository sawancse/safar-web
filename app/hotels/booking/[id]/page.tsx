'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';
import { isValidPhone, sanitizePhone } from '@/lib/phone';
import {
  HOTEL_STATUS_LABEL,
  isoDate,
  formatStayDate,
  penaltyLines,
  type HotelBookingView,
  type HotelGuestInput,
} from '@/lib/hotels';

function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment page. Check your connection and retry.'));
    document.body.appendChild(s);
  });
}

function nightsBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function useCountdown(iso: string | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!iso) return;
    const end = new Date(iso).getTime();
    const tick = () => setLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [iso]);
  return left;
}

const EMPTY: HotelGuestInput = { firstName: '', lastName: '' };

function BookingInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const changed = (sp.get('changed') || '').split(',').filter(Boolean);

  const [token, setToken] = useState('');
  const [b, setB] = useState<HotelBookingView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [holder, setHolder] = useState<HotelGuestInput & { email: string; phone: string }>({ firstName: '', lastName: '', email: '', phone: '' });
  const [roomGuests, setRoomGuests] = useState<HotelGuestInput[]>([]);
  const [agree, setAgree] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async (t: string) => {
    try {
      let v = await api.getHotelBooking(id, t);
      // Paying by UPI on a phone switches to the UPI app; coming back often reloads this page and
      // Razorpay's success callback is lost. Ask the server to check Razorpay for the payment.
      if (v.status === 'PAYMENT_PENDING' || v.status === 'EXPIRED') {
        try { v = await api.checkHotelPayment(id, t); } catch { /* keep v; the server also checks every 5 min */ }
      }
      setB(v);
      setRoomGuests((prev) => prev.length ? prev : Array.from({ length: Math.max(0, v.rooms - 1) }, () => ({ ...EMPTY })));
    } catch (e: any) {
      setLoadError(e?.message || 'Booking not found');
    }
  }, [id]);

  useEffect(() => {
    const t = localStorage.getItem('access_token') || '';
    if (!t) {
      router.push('/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    setToken(t);
    load(t);
  }, [load, router]);

  const left = useCountdown(b && (b.status === 'PRICE_CHECKED' || b.status === 'PAYMENT_PENDING') ? b.priceExpiresAt : null);
  const lockExpired = left === 0;

  // Back from the UPI app without a reload: check again when the tab becomes visible.
  useEffect(() => {
    if (!token || (b?.status !== 'PAYMENT_PENDING' && b?.status !== 'EXPIRED')) return;
    const onVisible = () => { if (document.visibilityState === 'visible') load(token); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [b?.status, token, load]);

  // While the hotel is confirming (PAID), poll until it settles.
  const [paidSince, setPaidSince] = useState<number | null>(null);
  useEffect(() => {
    if (!token || b?.status !== 'PAID') { setPaidSince(null); return; }
    setPaidSince((s) => s ?? Date.now());
    const t = setInterval(() => load(token), 5000);
    return () => clearInterval(t);
  }, [b?.status, token, load]);
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (paidSince === null) return;
    const t = setInterval(() => forceTick((n) => n + 1), 10000);
    return () => clearInterval(t);
  }, [paidSince]);
  const slowConfirm = paidSince !== null && Date.now() - paidSince > 90_000;

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!b) return;
    setPayError(null);
    if (!holder.firstName.trim() || !holder.lastName.trim()) return setPayError('Enter the guest’s first and last name as on their ID.');
    if (!/^\S+@\S+\.\S+$/.test(holder.email.trim())) return setPayError('Enter a valid email for the booking voucher.');
    if (!isValidPhone(holder.phone)) return setPayError('Enter a valid 10-digit mobile number.');
    for (let i = 0; i < roomGuests.length; i++) {
      const g = roomGuests[i];
      if ((g.firstName.trim() && !g.lastName.trim()) || (!g.firstName.trim() && g.lastName.trim())) {
        return setPayError(`Enter both first and last name for room ${i + 2}, or leave both empty.`);
      }
    }
    if (!agree) return setPayError('Please accept the cancellation policy to continue.');

    const phone = '+91' + sanitizePhone(holder.phone).slice(-10);
    const mainGuest = { firstName: holder.firstName.trim(), lastName: holder.lastName.trim(), email: holder.email.trim(), phone };
    setPaying(true);
    try {
      const order = await api.createHotelPaymentOrder(b.id, {
        holder: mainGuest,
        roomGuests: [
          mainGuest,
          ...roomGuests.map((g) => (g.firstName.trim() ? { firstName: g.firstName.trim(), lastName: g.lastName.trim() } : mainGuest)),
        ],
      }, token);

      if (order.sandbox) {
        // Dev only: the server refuses this unless HOTEL_PAYMENT_SANDBOX_CONFIRM=true and Razorpay is unset.
        setB(await api.confirmHotelPayment(b.id, {}, token));
        return;
      }

      await loadRazorpay();
      const confirmed = await new Promise<HotelBookingView>((resolve, reject) => {
        const rzp = new (window as any).Razorpay({
          key: order.razorpayKeyId,
          amount: order.amountPaise,
          currency: order.currency || 'INR',
          name: 'BhramanKaro',
          description: `${b.hotelName || 'Hotel'} · ${order.bookingRef}`,
          order_id: order.razorpayOrderId,
          prefill: { name: `${mainGuest.firstName} ${mainGuest.lastName}`, email: mainGuest.email, contact: phone },
          theme: { color: '#f97316' },
          handler: async (r: any) => {
            // Show "confirming" while the hotel books (can take ~20 s).
            setB((prev) => (prev ? { ...prev, status: 'PAID' } : prev));
            try {
              resolve(await api.confirmHotelPayment(b.id, {
                razorpayOrderId: r.razorpay_order_id,
                razorpayPaymentId: r.razorpay_payment_id,
                razorpaySignature: r.razorpay_signature,
              }, token));
            } catch {
              // The tab-visible payment check may have handled this payment already.
              try {
                const now = await api.getHotelBooking(b.id, token);
                if (now.status !== 'PAYMENT_PENDING' && now.status !== 'PRICE_CHECKED' && now.status !== 'EXPIRED') {
                  resolve(now);
                  return;
                }
              } catch { /* fall through */ }
              reject(new Error(`Payment received but we could not confirm it yet. Don’t pay again: check this page in a minute or contact support with booking ${order.bookingRef}.`));
            }
          },
          modal: { ondismiss: () => reject(new Error('Payment cancelled. Your price is held until the timer runs out.')) },
        });
        rzp.on('payment.failed', (r: any) => setPayError(r?.error?.description || 'Payment failed. Please try another method.'));
        rzp.open();
      });
      setB(confirmed);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setPayError(err?.message || 'Payment could not be started. Please try again.');
      load(token);
    } finally {
      setPaying(false);
    }
  }

  async function cancel() {
    if (!b) return;
    const lines = penaltyLines(b).join('\n');
    if (!window.confirm(`Cancel this booking?\n\n${lines}\n\nAny refund goes back to your original payment method in 5–7 working days.`)) return;
    setCancelling(true);
    try {
      setB(await api.cancelHotelBooking(b.id, token));
    } catch (e: any) {
      alert(e?.message || 'Could not cancel. Please contact support.');
    } finally {
      setCancelling(false);
    }
  }

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-gray-700">{loadError}</p>
        <Link href="/hotels" className="inline-block mt-4 text-orange-600 font-semibold">Search hotels</Link>
      </div>
    );
  }
  if (!b) return <div className="max-w-4xl mx-auto px-4 py-16 text-gray-500">Loading…</div>;

  const nights = nightsBetween(b.checkin, b.checkout);
  const awaitingPayment = b.status === 'PRICE_CHECKED' || b.status === 'PAYMENT_PENDING';
  const canCancel = b.status === 'CONFIRMED' && b.checkin >= isoDate(new Date());   // local (IST) date, not UTC

  const summary = (
    <aside className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 lg:w-80 h-fit lg:sticky lg:top-4">
      <p className="text-xs text-gray-500">Booking {b.bookingRef}</p>
      <h2 className="font-semibold text-gray-900 text-lg mt-1">{b.hotelName || 'Hotel'}</h2>
      {b.city && <p className="text-sm text-gray-500">{b.city}</p>}
      <div className="mt-4 space-y-1 text-sm text-gray-700">
        <p><span className="text-gray-500">Check-in:</span> {formatStayDate(b.checkin)}</p>
        <p><span className="text-gray-500">Check-out:</span> {formatStayDate(b.checkout)}</p>
        <p>{nights} night{nights === 1 ? '' : 's'} · {b.rooms} room{b.rooms === 1 ? '' : 's'} · {b.adults} adult{b.adults === 1 ? '' : 's'}{b.children ? ` · ${b.children} child${b.children === 1 ? '' : 'ren'}` : ''}</p>
        {b.roomName && <p className="pt-2 font-medium">{b.roomName}</p>}
        {b.boardName && <p className="text-gray-500">{b.boardName}</p>}
      </div>
      <div className="border-t mt-4 pt-4 flex justify-between items-baseline">
        <span className="text-sm text-gray-600">Total (incl. taxes)</span>
        <span className="text-2xl font-bold">{formatPaise(b.pricePaise)}</span>
      </div>
      {b.payAtHotelPaise > 0 && (
        <p className="text-xs text-gray-500 mt-1">Plus {formatPaise(b.payAtHotelPaise)} payable at the hotel (local taxes/fees).</p>
      )}
      <div className="border-t mt-4 pt-3">
        <p className="text-xs font-semibold text-gray-600 mb-1">Cancellation policy</p>
        {penaltyLines(b).map((l) => <p key={l} className="text-xs text-gray-500">{l}</p>)}
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-orange-500 to-rose-500 text-white">
        <div className="max-w-5xl mx-auto px-4 py-6">
          <Link href="/hotels/bookings" className="text-white/80 text-sm hover:text-white">← My hotel stays</Link>
          <h1 className="text-2xl font-bold mt-1">
            {awaitingPayment ? 'Complete your booking' : HOTEL_STATUS_LABEL[b.status]}
          </h1>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col-reverse lg:flex-row gap-6">
        <div className="flex-1 space-y-4">
          {/* ── awaiting payment ── */}
          {awaitingPayment && !lockExpired && (
            <>
              {changed.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-sm">
                  The hotel updated this room since your search ({changed.join(', ')}). Please check the price and policy before paying.
                </div>
              )}
              {left !== null && (
                <div className="bg-white border rounded-xl px-4 py-3 text-sm text-gray-700">
                  Price held for <span className="font-semibold tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
                </div>
              )}
              <form onSubmit={pay} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
                <h3 className="font-semibold text-gray-900">Main guest</h3>
                <p className="text-xs text-gray-500 -mt-3">Name as on the ID shown at check-in.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input className="border rounded-lg px-3 py-2" placeholder="First name" value={holder.firstName} onChange={(e) => setHolder({ ...holder, firstName: e.target.value })} />
                  <input className="border rounded-lg px-3 py-2" placeholder="Last name" value={holder.lastName} onChange={(e) => setHolder({ ...holder, lastName: e.target.value })} />
                  <input className="border rounded-lg px-3 py-2" type="email" placeholder="Email (voucher is sent here)" value={holder.email} onChange={(e) => setHolder({ ...holder, email: e.target.value })} />
                  <input className="border rounded-lg px-3 py-2" inputMode="tel" placeholder="Mobile number" value={holder.phone} onChange={(e) => setHolder({ ...holder, phone: e.target.value })} />
                </div>

                {roomGuests.map((g, i) => (
                  <div key={i}>
                    <h4 className="text-sm font-medium text-gray-800 mb-2">Room {i + 2} guest <span className="text-gray-400 font-normal">(optional)</span></h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input className="border rounded-lg px-3 py-2" placeholder="First name" value={g.firstName}
                        onChange={(e) => setRoomGuests(roomGuests.map((x, j) => (j === i ? { ...x, firstName: e.target.value } : x)))} />
                      <input className="border rounded-lg px-3 py-2" placeholder="Last name" value={g.lastName}
                        onChange={(e) => setRoomGuests(roomGuests.map((x, j) => (j === i ? { ...x, lastName: e.target.value } : x)))} />
                    </div>
                  </div>
                ))}

                <label className="flex items-start gap-2 text-sm text-gray-700">
                  <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  <span>I have read the cancellation policy, and the guest will carry a valid photo ID to check in.</span>
                </label>

                {payError && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{payError}</div>}

                <button type="submit" disabled={paying} className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold rounded-xl py-3">
                  {paying ? 'Processing…' : `Pay ${formatPaise(b.pricePaise)}`}
                </button>
              </form>
            </>
          )}

          {(b.status === 'EXPIRED' || (awaitingPayment && lockExpired)) && (
            <div className="bg-white rounded-2xl border p-6 text-center">
              <p className="text-gray-800 font-medium">The price hold for this room has ended.</p>
              <p className="text-sm text-gray-500 mt-1">Prices change often, so please check the latest price.</p>
              <Link href={`/hotels?city=${encodeURIComponent(b.city || '')}&checkin=${b.checkin}&checkout=${b.checkout}&rooms=${b.rooms}&adults=${b.adults}`}
                className="inline-block mt-4 bg-orange-500 text-white font-semibold rounded-xl px-5 py-2.5">
                Search again
              </Link>
            </div>
          )}

          {b.status === 'PAID' && (
            <div className="bg-white rounded-2xl border p-6 text-center">
              <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-500 rounded-full animate-spin mx-auto" />
              <p className="text-gray-800 font-medium mt-4">Payment received. Confirming with the hotel…</p>
              <p className="text-sm text-gray-500 mt-1">
                {slowConfirm
                  ? `This is taking longer than usual. Your payment is safe and our team is checking with the hotel; you’ll get an email. Please don’t pay again. Reference ${b.bookingRef}.`
                  : 'This usually takes under a minute. Please don’t pay again.'}
              </p>
            </div>
          )}

          {b.status === 'CONFIRMED' && (
            <div className="bg-white rounded-2xl border border-green-200 p-6">
              <p className="text-green-700 font-semibold text-lg">🎉 Your stay is confirmed</p>
              <div className="mt-3 text-sm text-gray-700 space-y-1">
                <p>Booking reference: <span className="font-semibold">{b.bookingRef}</span></p>
                {b.hotelConfirmationCode && <p>Hotel confirmation: <span className="font-semibold">{b.hotelConfirmationCode}</span></p>}
                <p className="text-gray-500 pt-2">Show this booking reference and a photo ID at check-in.</p>
              </div>
              {canCancel && (
                <button type="button" onClick={cancel} disabled={cancelling}
                  className="mt-5 text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg px-4 py-2 disabled:opacity-60">
                  {cancelling ? 'Cancelling…' : 'Cancel booking'}
                </button>
              )}
            </div>
          )}

          {(b.status === 'FAILED' || b.status === 'REFUNDED') && (
            <div className="bg-white rounded-2xl border border-red-200 p-6">
              <p className="text-red-700 font-semibold">The hotel could not confirm this booking.</p>
              <p className="text-sm text-gray-600 mt-2">
                {b.status === 'REFUNDED'
                  ? `We have refunded ${formatPaise(b.refundAmountPaise ?? b.pricePaise)} to your original payment method. It can take 5–7 working days to show.`
                  : 'Your full refund is being processed. Our team has been alerted.'}
              </p>
              <Link href="/hotels" className="inline-block mt-4 text-orange-600 font-semibold">Find another hotel</Link>
            </div>
          )}

          {b.status === 'CANCELLED' && (
            <div className="bg-white rounded-2xl border p-6">
              <p className="text-gray-800 font-semibold">This booking is cancelled.</p>
              <p className="text-sm text-gray-600 mt-2">
                {b.refundAmountPaise && b.refundAmountPaise > 0
                  ? `Refund of ${formatPaise(b.refundAmountPaise)} goes back to your original payment method in 5–7 working days.`
                  : b.refundAmountPaise === 0 ? 'No refund applies under the cancellation policy.' : 'Your refund is being processed.'}
              </p>
            </div>
          )}
        </div>
        {summary}
      </div>
    </div>
  );
}

export default function HotelBookingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <BookingInner />
    </Suspense>
  );
}
