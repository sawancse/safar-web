'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { HOTELS_ENABLED, POPULAR_HOTEL_CITIES, addDays, isoDate, type HotelResult } from '@/lib/hotels';

/**
 * "Partner hotels" strip for /search?type=HOTEL: live hotel rates from our hotel suppliers
 * (LiteAPI, later TBO) shown next to our own listed hotels. Each card opens the full
 * /hotels results for the same city and dates, where rooms can be compared and booked.
 */
export default function PartnerHotels({ city, checkIn, checkOut, adults }: {
  city: string;
  checkIn?: string;
  checkOut?: string;
  adults: number;
}) {
  const [hotels, setHotels] = useState<HotelResult[] | null>(null);
  const [count, setCount] = useState(0);
  const [nights, setNights] = useState(1);
  const [failed, setFailed] = useState(false);

  const today = isoDate(new Date());
  const ci = checkIn && /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && checkIn >= today ? checkIn : addDays(today, 1);
  const co = checkOut && /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && checkOut > ci ? checkOut : addDays(ci, 1);
  const people = Math.min(Math.max(1, adults || 2), 12);
  const rooms = Math.ceil(people / 3);

  useEffect(() => {
    if (!HOTELS_ENABLED || !city.trim()) return;
    let live = true;
    setHotels(null);
    setFailed(false);
    api.searchHotels({ city: city.trim(), checkin: ci, checkout: co, rooms: String(rooms), adults: String(people) })
      .then((r) => {
        if (!live) return;
        const top = [...r.hotels]
          .filter((h) => h.photoUrl && h.fromPricePaise > 0)
          .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.fromPricePaise - b.fromPricePaise)
          .slice(0, 6);
        setHotels(top);
        setCount(r.count);
        setNights(r.nights || 1);
      })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [city, ci, co, rooms, people]);

  if (!HOTELS_ENABLED || failed) return null;
  if (!city.trim()) {
    // No city chosen yet: offer the popular hotel cities.
    return (
      <section className="mb-8 rounded-xl border border-orange-100 bg-orange-50/60 p-4">
        <p className="text-sm font-semibold text-gray-900">Looking for a hotel? Pick a city to see live rates from our partner hotels</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {POPULAR_HOTEL_CITIES.map((c) => (
            <Link key={c} href={`/search?type=HOTEL&city=${encodeURIComponent(c)}`}
              className="rounded-full border border-orange-200 bg-white px-3 py-1 text-sm text-gray-700 hover:border-orange-400 hover:text-orange-700">
              {c}
            </Link>
          ))}
        </div>
      </section>
    );
  }
  if (hotels && hotels.length === 0) return null;

  const qs = new URLSearchParams({ city: city.trim(), checkin: ci, checkout: co, rooms: String(rooms), adults: String(people) });
  const allLink = `/hotels?${qs.toString()}`;

  return (
    <section className="mb-8">
      <div className="flex items-end justify-between mb-3 gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">More hotels in {city.trim()}</h2>
          <p className="text-xs text-gray-500">
            Live rates from our partner hotels · {formatShort(ci)} – {formatShort(co)} · {people} guest{people > 1 ? 's' : ''}
          </p>
        </div>
        {hotels && count > 0 && (
          <Link href={allLink} className="text-sm font-semibold text-orange-600 hover:underline whitespace-nowrap">
            See all {count} hotels →
          </Link>
        )}
      </div>

      {!hotels ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="shrink-0 w-60 rounded-xl bg-gray-100 h-56 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
          {hotels.map((h) => (
            <Link
              key={`${h.supplier}:${h.hotelId}`}
              href={allLink}
              className="snap-start shrink-0 w-60 rounded-xl border border-gray-200 bg-white overflow-hidden hover:shadow-md transition-shadow"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={h.photoUrl!} alt={h.name ?? 'Hotel'} className="w-full h-32 object-cover" loading="lazy" />
              <div className="p-3">
                <p className="text-sm font-semibold text-gray-900 line-clamp-1">{h.name}</p>
                <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
                  {h.stars ? `${'★'.repeat(Math.round(h.stars))} · ` : ''}
                  {h.rating ? `${h.rating.toFixed(1)}/10` : h.address ?? ''}
                </p>
                <p className="mt-2 text-sm">
                  <span className="font-bold text-gray-900">₹{Math.round(h.fromPricePaise / 100).toLocaleString('en-IN')}</span>
                  <span className="text-xs text-gray-500"> for {nights} night{nights > 1 ? 's' : ''}</span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function formatShort(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
