'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';
import { HOTEL_STATUS_LABEL, formatStayDate, type HotelBookingView } from '@/lib/hotels';

const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: 'bg-green-50 text-green-700',
  CANCELLED: 'bg-gray-100 text-gray-600',
  EXPIRED: 'bg-gray-100 text-gray-500',
  REFUNDED: 'bg-red-50 text-red-700',
  FAILED: 'bg-red-50 text-red-700',
};

export default function MyHotelStaysPage() {
  const router = useRouter();
  const [items, setItems] = useState<HotelBookingView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem('access_token') || '';
    if (!t) {
      router.push('/auth?redirect=/hotels/bookings');
      return;
    }
    api.myHotelBookings(t)
      // Unpaid price checks that lapsed are noise; hide them.
      .then((r) => setItems(r.content.filter((b) => b.status !== 'EXPIRED' && b.status !== 'PRICE_CHECKED')))
      .catch((e) => setError(e?.message || 'Could not load your bookings'));
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">My hotel stays</h1>
          <Link href="/hotels" className="text-sm font-semibold text-orange-600">Book a hotel</Link>
        </div>
        {error && <p className="text-red-600">{error}</p>}
        {!items && !error && <p className="text-gray-500">Loading…</p>}
        {items && items.length === 0 && (
          <div className="bg-white rounded-2xl border p-8 text-center text-gray-500">
            No hotel bookings yet.
            <div><Link href="/hotels" className="inline-block mt-3 text-orange-600 font-semibold">Search hotels</Link></div>
          </div>
        )}
        <div className="space-y-3">
          {items?.map((b) => (
            <Link key={b.id} href={`/hotels/booking/${b.id}`} className="block bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:border-orange-200">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{b.hotelName || 'Hotel'}</p>
                  <p className="text-sm text-gray-500">{formatStayDate(b.checkin)} → {formatStayDate(b.checkout)}</p>
                  <p className="text-xs text-gray-400 mt-1">{b.bookingRef}{b.city ? ` · ${b.city}` : ''}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-semibold">{formatPaise(b.pricePaise)}</p>
                  <span className={`inline-block mt-1 text-xs rounded-full px-2 py-0.5 ${STATUS_STYLE[b.status] || 'bg-amber-50 text-amber-700'}`}>
                    {HOTEL_STATUS_LABEL[b.status]}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
