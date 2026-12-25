'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { itemPhotos } from '@/lib/item-extras';

/* "You may also like" at the bottom of a vendor storefront: other vendors and their items.
   Ranking: same service type first, then shared city, then rating. All public endpoints. */

type Vendor = {
  id: string;
  serviceType: string;
  businessName: string;
  vendorSlug: string;
  heroImageUrl?: string | null;
  tagline?: string | null;
  homeCity?: string | null;
  cities?: string[] | null;
  avgRating?: number | null;
  ratingCount?: number | null;
};

type SuggestedItem = {
  id: string;
  title: string;
  basePricePaise: number;
  heroPhotoUrl?: string | null;
  photos?: string[] | null;
  status?: string;
  vendor: Vendor;
};

const TYPE_LABEL: Record<string, string> = {
  CAKE_DESIGNER: 'Cake designer', SINGER: 'Singer', PANDIT: 'Pandit', DECORATOR: 'Decorator',
  STAFF_HIRE: 'Staff hire', COOK: 'Cook', APPLIANCE_RENTAL: 'Rentals', DRIVER_HIRE: 'Driver',
};
const TYPE_EMOJI: Record<string, string> = {
  CAKE_DESIGNER: '🎂', SINGER: '🎤', PANDIT: '🪔', DECORATOR: '🌸',
  STAFF_HIRE: '🧑‍🍳', COOK: '👨‍🍳', APPLIANCE_RENTAL: '🍳', DRIVER_HIRE: '🚗',
};

const MAX_VENDORS = 6;
const MAX_ITEMS = 8;
const ITEMS_PER_VENDOR = 2;

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();
const citySet = (v: Vendor) => new Set([v.homeCity, ...(v.cities ?? [])].map(norm).filter(Boolean));

function score(v: Vendor, current: Vendor, currentCities: Set<string>): number {
  let s = 0;
  if (v.serviceType === current.serviceType) s += 100;
  if (Array.from(citySet(v)).some(c => currentCities.has(c))) s += 50;
  if (v.ratingCount && v.avgRating) s += v.avgRating * 2;
  return s;
}

export default function StorefrontSuggestions({ current }: { current: Vendor }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [items, setItems] = useState<SuggestedItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const all: Vendor[] = await api.browseServiceListings({}).catch(() => []);
      if (cancelled || !Array.isArray(all)) return;
      const cities = citySet(current);
      const ranked = all
        .filter(v => v.id !== current.id && v.vendorSlug)
        .map(v => ({ v, s: score(v, current, cities) }))
        .sort((a, b) => b.s - a.s)
        .map(x => x.v);
      setVendors(ranked.slice(0, MAX_VENDORS));

      // Items from the best-ranked vendors that sell items (driver hire uses rate cards, not items).
      const sources = ranked.filter(v => v.serviceType !== 'DRIVER_HIRE').slice(0, MAX_VENDORS);
      const lists = await Promise.all(sources.map(v =>
        api.getServiceListingItems(v.id).then(list => ({ v, list: list || [] })).catch(() => ({ v, list: [] as any[] }))));
      if (cancelled) return;
      const picked: SuggestedItem[] = [];
      for (const { v, list } of lists) {
        const usable = list
          .filter((i: any) => (!i.status || i.status === 'ACTIVE') && itemPhotos(i).length > 0)
          .slice(0, ITEMS_PER_VENDOR);
        for (const i of usable) picked.push({ ...i, vendor: v });
        if (picked.length >= MAX_ITEMS) break;
      }
      setItems(picked.slice(0, MAX_ITEMS));
    })();
    return () => { cancelled = true; };
  }, [current.id]); // eslint-disable-line react-hooks/exhaustive-deps -- refreshed details of the same vendor need no reload

  if (vendors.length === 0 && items.length === 0) return null;

  return (
    <>
      {items.length > 0 && (
        <section className="mb-10">
          <h2 className="text-lg font-bold text-gray-900 mb-4">You may also like</h2>
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4 md:overflow-visible">
            {items.map(i => (
              <Link key={i.id} href={`/services/storefront/${i.vendor.vendorSlug}?item=${i.id}`}
                className="snap-start shrink-0 w-44 md:w-auto bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition">
                <div className="aspect-square bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={itemPhotos(i)[0]} alt={i.title} loading="lazy" className="w-full h-full object-cover"
                    onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-gray-900 line-clamp-2">{i.title}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5 truncate">by {i.vendor.businessName}</p>
                  <p className="text-sm font-bold text-gray-900 mt-1">
                    ₹{(i.basePricePaise / 100).toLocaleString('en-IN')}
                    {i.vendor.serviceType === 'APPLIANCE_RENTAL' && <span className="text-xs font-normal text-gray-500">/day</span>}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {vendors.length > 0 && (
        <section className="mb-12">
          <h2 className="text-lg font-bold text-gray-900 mb-4">
            {vendors[0].serviceType === current.serviceType ? 'Similar vendors' : 'More vendors on BhramanKaro'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {vendors.map(v => (
              <Link key={v.id} href={`/services/storefront/${v.vendorSlug}`}
                className="flex items-center gap-3 bg-white border border-gray-200 rounded-2xl p-3 hover:shadow-md hover:border-orange-300 transition">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center shrink-0">
                  {v.heroImageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={v.heroImageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                    : <span className="text-2xl">{TYPE_EMOJI[v.serviceType] ?? '•'}</span>}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{v.businessName.trim()}</p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {[TYPE_LABEL[v.serviceType] ?? v.serviceType, v.homeCity].filter(Boolean).join(' · ')}
                  </p>
                  {!!v.ratingCount && !!v.avgRating && (
                    <p className="text-[11px] text-amber-600 mt-0.5">★ {v.avgRating.toFixed(1)} ({v.ratingCount})</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
