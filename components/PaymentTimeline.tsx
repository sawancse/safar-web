'use client';

import { useEffect, useState } from 'react';
import { api, type PaymentStep } from '@/lib/api';
import { openInvoice } from '@/lib/invoice';
import { formatPaiseExact } from '@/lib/utils';

const when = (at: string) => new Date(at).toLocaleString('en-IN',
  { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

function title(s: PaymentStep): string {
  switch (s.kind) {
    case 'ADVANCE': {
      const what = s.depositPaise > 0 ? 'Advance and deposit' : 'Advance';
      return s.state === 'PAID' ? `${what} paid` : `${what} to pay`;
    }
    case 'BALANCE': return s.state === 'PAID' ? 'Balance paid' : s.state === 'DUE' ? 'Balance to pay' : 'Balance, paid later';
    case 'CANCELLED': return 'Booking cancelled';
    case 'ADVANCE_REFUND':
    case 'BALANCE_REFUND': {
      const what = s.kind === 'ADVANCE_REFUND' ? 'Advance' : 'Balance';
      return s.state === 'DONE' ? `${what} refunded` : s.state === 'STARTED' ? `${what} refund started`
        : s.state === 'DELAYED' ? `${what} refund delayed` : `${what}: no refund recorded`;
    }
    case 'DEPOSIT_KEPT': return 'Kept from the deposit for damage';
    default: return s.state === 'LATER' ? 'Deposit, returned after the rental' : s.state === 'ON_HOLD' ? 'Deposit on hold: damage reported'
      : s.state === 'DONE' ? 'Deposit refunded' : s.state === 'STARTED' ? 'Deposit refund started' : 'Deposit refund delayed';
  }
}

function detail(s: PaymentStep): string {
  const parts: string[] = [];
  if (s.at) parts.push(s.state === 'DELAYED' ? `Last tried ${when(s.at)}` : when(s.at));
  if (s.method && s.state !== 'NONE') parts.push(s.method === 'CASH' ? 'Cash' : 'Online');
  if (s.kind === 'ADVANCE' && s.depositPaise > 0) {
    parts.push(`${formatPaiseExact(s.amountPaise - s.depositPaise)} advance + ${formatPaiseExact(s.depositPaise)} refundable deposit`);
  }
  if (s.state === 'NONE') parts.push(s.method === 'CASH' ? 'If money is due back, our team returns it' : 'Think this is wrong? Contact our support');
  if (s.state === 'DONE' && s.kind.endsWith('_REFUND')) parts.push('Banks can take 5-7 working days to show it');
  if (s.state === 'DELAYED') parts.push('Our team will sort it out');
  return parts.join(' · ');
}

/** Payment tab: every payment and refund of the booking with its date, and the bill. */
export default function PaymentTimeline({ booking, kind }: { booking: any; kind: 'chef' | 'event' }) {
  const [steps, setSteps] = useState<PaymentStep[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api.getPaymentTimeline(booking.id, kind)
      .then(s => { if (live) setSteps(s ?? []); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [booking.id, kind, booking.status, booking.balancePaidAt, booking.depositStatus]);

  async function bill() {
    setOpening(true);
    try {
      openInvoice(kind === 'chef' ? await api.getBookingInvoice(booking.id) : await api.getEventInvoice(booking.id));
    } catch (e: any) {
      alert(e.message || 'Could not open the bill');
    } finally { setOpening(false); }
  }

  if (failed) return <p className="max-w-md mx-auto text-sm text-gray-600 text-center pb-4">Could not load the payment timeline. Please reload the page.</p>;
  if (!steps?.length) return null;
  const canBill = steps[0].state === 'PAID' && ['CONFIRMED', 'ADVANCE_PAID', 'IN_PROGRESS', 'COMPLETED'].includes(booking.status);

  return (
    <section className="max-w-md mx-auto pb-4" aria-labelledby="pay-timeline">
      <h3 id="pay-timeline" className="text-sm font-bold text-gray-900 mb-3">Payment timeline</h3>
      <ol>
        {steps.map((s, i) => {
          const dot = s.kind === 'CANCELLED' || s.state === 'NONE' ? 'bg-gray-500' : s.state === 'PAID' || s.state === 'DONE' ? 'bg-green-600' : s.state === 'LATER' ? 'bg-gray-300' : 'bg-orange-500';
          const text = detail(s);
          return (
            <li key={`${s.kind}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 bottom-0 w-0.5 bg-gray-200" />}
              <span aria-hidden className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full ${dot}`} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium text-gray-900">{title(s)}</span>
                  <span className="font-semibold text-gray-900 whitespace-nowrap">{s.amountPaise > 0 && formatPaiseExact(s.amountPaise)}</span>
                </div>
                {text && <p className="text-xs text-gray-600 mt-0.5">{text}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {canBill && (
        <button onClick={bill} disabled={opening}
          className="w-full mt-5 border border-gray-300 text-gray-800 text-sm font-semibold py-2.5 rounded-xl hover:bg-gray-50 disabled:opacity-50">
          {opening ? 'Opening…' : 'View bill'}
        </button>
      )}
    </section>
  );
}
