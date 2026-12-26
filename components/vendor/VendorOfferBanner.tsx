'use client';

import { useEffect, useState } from 'react';
import { api, type VendorOffer } from '@/lib/api';

const rs = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;

/**
 * First-booking offer, shown where people join as a vendor. The amounts and dates come from
 * admin (Vendor Rewards), and nothing shows when the offer is off or over.
 */
export default function VendorOfferBanner({ serviceType, className = '' }: { serviceType?: string; className?: string }) {
  const [offer, setOffer] = useState<VendorOffer | null>(null);

  useEffect(() => {
    api.getVendorOffer().then(o => setOffer(o ?? null)).catch(() => { /* the page works without it */ });
  }, []);

  if (!offer) return null;
  const big = offer.bigAmountPaise != null && offer.bigMinBookingPaise != null
    ? { amount: offer.bigAmountPaise, min: offer.bigMinBookingPaise } : null;
  const tent = serviceType === 'TENT_HOUSE' && big;

  return (
    <aside aria-label="Offer for new vendors" className={className}>
      <div className="rounded-2xl bg-green-700 text-white p-5 text-left">
        <p className="text-lg sm:text-xl font-bold">
          🎁 Join now and get {rs(tent ? tent.amount : offer.amountPaise)} extra on your first booking
        </p>
        <p className="mt-1 text-sm">
          {tent
            ? `For a tent booking of ${rs(tent.min)} or more. A smaller one, from ${rs(offer.minBookingPaise)}, gets ${rs(offer.amountPaise)}.`
            : `For a booking of ${rs(offer.minBookingPaise)} or more.${!serviceType && big ? ` Tent houses get ${rs(big.amount)} for a booking of ${rs(big.min)} or more.` : ''}`}
          {offer.validUntil && ` Finish the job by ${new Date(offer.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}.`}
        </p>
        <p className="mt-2 text-xs text-green-50">
          Once per person. The customer must pay on BhramanKaro and share the start OTP. We check the booking and add the
          reward {offer.holdDays} days after the job, paid with your next payout.{!serviceType && ' Not for cooks.'}
        </p>
      </div>
    </aside>
  );
}
