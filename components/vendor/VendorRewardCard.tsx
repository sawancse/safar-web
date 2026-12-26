'use client';

import { useEffect, useState } from 'react';
import { api, type VendorWallet } from '@/lib/api';

const rs = (p: number) => `${p < 0 ? '−' : ''}₹${Math.abs(p / 100).toLocaleString('en-IN')}`;
const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

function entryText(e: VendorWallet['entries'][number]): string {
  if (e.kind === 'REVERSAL') return e.status === 'PAID' ? 'Taken from your payout' : 'Will be taken from your next payout';
  switch (e.status) {
    case 'PENDING': return `On the way, in your wallet on ${day(e.availableAt)}`;
    case 'HELD': return 'Our team is checking this reward';
    case 'AVAILABLE': return 'In your wallet. We will pay it with your next payout';
    case 'PAID': return `Paid${e.paidAt ? ` on ${day(e.paidAt)}` : ''}${e.payoutRef ? ` (${e.payoutRef})` : ''}`;
    default: return 'Not approved';
  }
}

/** Vendor wallet: the first-booking offer with its steps, then the reward and its status. */
export default function VendorRewardCard() {
  const [w, setW] = useState<VendorWallet | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) api.getMyVendorWallet(token).then(setW).catch(() => { /* the dashboard works without it */ });
  }, []);

  if (!w || (w.offerAmountPaise == null && w.entries.length === 0)) return null;
  const steps = [
    { label: 'Listing approved', done: w.approved },
    { label: 'Booking accepted', done: w.accepted },
    { label: 'Job done', done: false },
    { label: 'Reward added', done: false },
  ];

  return (
    <section aria-label="Your wallet" className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4">
      {w.offerAmountPaise != null && (
        <>
          <p className="text-sm font-semibold text-green-900">🎁 Earn {rs(w.offerAmountPaise)} extra on your first booking</p>
          <p className="text-xs text-green-800 mt-1">
            For a booking of {rs(w.minBookingPaise)} or more, paid on BhramanKaro and started with the customer&apos;s OTP.
            {w.bigAmountPaise != null && w.bigMinBookingPaise != null
              && ` Get ${rs(w.bigAmountPaise)} instead if it is a tent booking of ${rs(w.bigMinBookingPaise)} or more.`}
            {' '}It comes {w.holdDays} days after the job, with your next payout.
            {w.validUntil && <strong className="block mt-1">Finish the job by {day(w.validUntil)}.</strong>}
          </p>
          <ol className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {steps.map((s, i) => (
              <li key={s.label} className={`rounded-lg px-2 py-1.5 text-xs font-medium ${s.done ? 'bg-green-600 text-white' : 'bg-white text-gray-600 border border-green-200'}`}>
                {s.done ? '✓' : `${i + 1}.`} {s.label}
              </li>
            ))}
          </ol>
        </>
      )}
      {w.entries.length > 0 && (
        <div className={w.offerAmountPaise != null ? 'mt-4 pt-3 border-t border-green-200' : ''}>
          <p className="text-sm font-semibold text-green-900">👛 Wallet: {rs(w.balancePaise)}</p>
          <ul className="mt-2 space-y-2">
            {w.entries.map((e, i) => (
              <li key={i} className="flex items-start justify-between gap-3 text-xs text-green-900">
                <span>
                  {e.kind === 'REVERSAL' ? 'Reward taken back' : 'First booking reward'}{e.bookingRef && ` · ${e.bookingRef}`}
                  <span className="block text-green-800">{entryText(e)}{e.note && `: ${e.note}`}</span>
                </span>
                <span className="font-semibold shrink-0">{rs(e.amountPaise)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
