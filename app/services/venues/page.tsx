'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { VENUE_TYPES, VenueInfo, rupees } from '@/lib/venue';

const CITIES = ['Hyderabad', 'Bengaluru', 'Mumbai', 'Delhi', 'Pune', 'Chennai', 'Kolkata', 'Jaipur'];
const BUDGETS = [
  { value: '', label: 'Any budget' },
  { value: '800', label: 'Up to ₹800 / plate' },
  { value: '1200', label: 'Up to ₹1,200 / plate' },
  { value: '1800', label: 'Up to ₹1,800 / plate' },
  { value: '2500', label: 'Up to ₹2,500 / plate' },
];
const GUEST_OPTIONS = [
  { value: '', label: 'Any size' },
  { value: '100', label: '100+ guests' },
  { value: '250', label: '250+ guests' },
  { value: '500', label: '500+ guests' },
  { value: '1000', label: '1,000+ guests' },
];

type Listing = {
  id: string; vendorSlug: string; businessName: string; tagline?: string; heroImageUrl?: string;
  homeCity?: string; avgRating?: number; ratingCount?: number; venue?: VenueInfo;
};

const select = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';

function cover(l: Listing) {
  return l.venue?.photos?.[0] || l.heroImageUrl || '';
}

function VenuesBrowse() {
  const search = useSearchParams();
  const router = useRouter();
  const [city, setCity] = useState(search.get('city') ?? '');
  const [date, setDate] = useState(search.get('date') ?? '');
  const [guests, setGuests] = useState(search.get('guests') ?? '');
  const [food, setFood] = useState<'VEG' | 'NON_VEG'>((search.get('food') as any) === 'NON_VEG' ? 'NON_VEG' : 'VEG');
  const [budget, setBudget] = useState(search.get('budget') ?? '');
  const [type, setType] = useState(search.get('type') ?? '');
  const [sort, setSort] = useState(search.get('sort') ?? 'popular');
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState('');

  // Keep the URL shareable.
  useEffect(() => {
    const qs = new URLSearchParams();
    if (city) qs.set('city', city);
    if (date) qs.set('date', date);
    if (guests) qs.set('guests', guests);
    if (food !== 'VEG') qs.set('food', food);
    if (budget) qs.set('budget', budget);
    if (type) qs.set('type', type);
    if (sort !== 'popular') qs.set('sort', sort);
    router.replace(`/services/venues${qs.toString() ? `?${qs}` : ''}`, { scroll: false });
  }, [city, date, guests, food, budget, type, sort, router]);

  useEffect(() => {
    setListings(null); setError('');
    api.browseServiceListings({ serviceType: 'VENUE', city: city || undefined, availableOn: date || undefined })
      .then(r => setListings((r || []) as Listing[]))
      .catch(e => { setError(e?.message || 'Could not load venues'); setListings([]); });
  }, [city, date]);

  const plate = (l: Listing) => (food === 'VEG' ? l.venue?.vegPlatePaise : l.venue?.nonvegPlatePaise) ?? null;

  const shown = useMemo(() => {
    let out = (listings ?? []).filter(l => l.venue?.pricing);   // only venues that published prices
    const g = Number(guests) || 0;
    if (g) out = out.filter(l => (l.venue?.maxGuests ?? 0) >= g);
    if (type) out = out.filter(l => l.venue?.venueType === type);
    const b = Number(budget) || 0;
    if (b) out = out.filter(l => { const p = plate(l); return p != null && p <= b * 100; });
    const byPrice = (l: Listing) => plate(l) ?? Number.MAX_SAFE_INTEGER;
    out = [...out].sort((a, b2) =>
      sort === 'price' ? byPrice(a) - byPrice(b2)
        : sort === 'capacity' ? (b2.venue?.maxGuests ?? 0) - (a.venue?.maxGuests ?? 0)
          : ((b2.avgRating ?? 0) * Math.log2(2 + (b2.ratingCount ?? 0))) - ((a.avgRating ?? 0) * Math.log2(2 + (a.ratingCount ?? 0))));
    return out;
    /* eslint-disable-next-line */
  }, [listings, guests, type, budget, food, sort]);

  const today = new Date(Date.now() + 864e5).toISOString().split('T')[0];
  const detailQs = new URLSearchParams({ ...(date ? { date } : {}), ...(guests ? { guests } : {}), ...(food === 'NON_VEG' ? { food } : {}) }).toString();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 text-xs text-gray-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-orange-500">Home</Link><span>›</span>
          <Link href="/services" className="hover:text-orange-500">Services</Link><span>›</span>
          <span className="text-gray-900 font-medium">Wedding venues</span>
        </div>
      </div>

      {/* Hero + search */}
      <section className="bg-gradient-to-br from-rose-100 via-amber-50 to-orange-50">
        <div className="max-w-6xl mx-auto px-4 pt-10 pb-8">
          <p className="text-xs font-semibold tracking-[0.25em] text-rose-600 uppercase mb-2">Banquet halls · Lawns · Resorts</p>
          <h1 className="text-3xl sm:text-5xl font-bold text-gray-900 tracking-tight">Wedding venues</h1>
          <p className="mt-3 text-gray-700 max-w-2xl">
            Compare per-plate menus, check dates by lunch or dinner, and send a request. The venue confirms your date and final quote before you pay the advance.
          </p>

          <div className="mt-6 bg-white rounded-2xl shadow-sm border border-gray-200 p-3 grid grid-cols-2 md:grid-cols-[1.3fr_1fr_1fr_auto] gap-2">
            <label className="block col-span-2 md:col-span-1">
              <span className="text-[11px] font-semibold text-gray-500 uppercase">City</span>
              <input list="venue-cities" value={city} onChange={e => setCity(e.target.value)} placeholder="Any city"
                className="w-full border-0 p-0 text-sm font-medium focus:ring-0" />
              <datalist id="venue-cities">{CITIES.map(c => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-gray-500 uppercase">Event date</span>
              <input type="date" value={date} min={today} onChange={e => setDate(e.target.value)} className="w-full border-0 p-0 text-sm font-medium focus:ring-0" />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-gray-500 uppercase">Guests</span>
              <select value={guests} onChange={e => setGuests(e.target.value)} className="w-full border-0 p-0 text-sm font-medium focus:ring-0">
                {GUEST_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            {date && (
              <button type="button" onClick={() => setDate('')} className="text-xs text-gray-500 hover:text-gray-800 self-center">Clear date</button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {CITIES.map(c => (
              <button key={c} type="button" onClick={() => setCity(city === c ? '' : c)}
                className={`rounded-full px-3 py-1 text-xs font-medium border ${city === c ? 'bg-gray-900 text-white border-gray-900' : 'bg-white/80 text-gray-700 border-gray-200 hover:border-gray-300'}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-sm">
            {(['VEG', 'NON_VEG'] as const).map(f => (
              <button key={f} type="button" onClick={() => setFood(f)}
                className={`px-3 py-2 font-medium ${food === f ? (f === 'VEG' ? 'bg-green-600 text-white' : 'bg-red-600 text-white') : 'bg-white text-gray-700'}`}>
                {f === 'VEG' ? 'Veg' : 'Non-veg'}
              </button>
            ))}
          </div>
          <select value={budget} onChange={e => setBudget(e.target.value)} className={select}>
            {BUDGETS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
          </select>
          <select value={type} onChange={e => setType(e.target.value)} className={select}>
            <option value="">All venue types</option>
            {Object.entries(VENUE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)} className={`${select} ml-auto`}>
            <option value="popular">Most popular</option>
            <option value="price">Price per plate: low to high</option>
            <option value="capacity">Largest first</option>
          </select>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {listings === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map(i => <div key={i} className="h-80 rounded-2xl bg-gray-200 animate-pulse" />)}
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-4">
              {shown.length} venue{shown.length === 1 ? '' : 's'}{city ? ` in ${city}` : ''}{date ? ` free on ${new Date(date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
            </p>
            {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
            {shown.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center">
                <p className="text-4xl mb-2">🏛️</p>
                <p className="font-semibold text-gray-900">No venues match yet</p>
                <p className="text-sm text-gray-500 mt-1">Try another city or date, or widen the budget.</p>
                <Link href="/become-a-partner" className="inline-block mt-4 text-sm text-orange-600 hover:underline">Own a venue? List it on BhramanKaro →</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {shown.map(l => {
                  const v = l.venue!;
                  const img = cover(l);
                  return (
                    <Link key={l.id} href={`/services/venues/${l.vendorSlug}${detailQs ? `?${detailQs}` : ''}`}
                      className="group bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-xl transition-shadow">
                      <div className="aspect-[4/3] bg-gradient-to-br from-rose-100 to-amber-100 relative overflow-hidden">
                        {img
                          ? <img src={img} alt={l.businessName} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                          : <span className="absolute inset-0 flex items-center justify-center text-5xl opacity-50">🏛️</span>}
                        {v.venueType && (
                          <span className="absolute top-3 left-3 bg-white/90 text-gray-800 text-[11px] font-semibold rounded-full px-2.5 py-1">
                            {VENUE_TYPES[v.venueType] ?? v.venueType}
                          </span>
                        )}
                        {(v.photos?.length ?? 0) > 1 && (
                          <span className="absolute bottom-3 right-3 bg-black/60 text-white text-[11px] rounded-full px-2 py-0.5">📷 {v.photos!.length}</span>
                        )}
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-semibold text-gray-900 leading-snug">{l.businessName}</h2>
                          {l.avgRating != null && (l.ratingCount ?? 0) > 0 && (
                            <span className="shrink-0 text-xs font-semibold bg-green-600 text-white rounded px-1.5 py-0.5">★ {Number(l.avgRating).toFixed(1)}</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">{[v.locality, l.homeCity].filter(Boolean).join(', ')}</p>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <p className="text-[11px] text-gray-500">🟢 Veg</p>
                            <p className="font-semibold text-gray-900">{v.vegPlatePaise ? `${rupees(v.vegPlatePaise)}` : '—'}<span className="text-xs font-normal text-gray-500">{v.vegPlatePaise ? ' / plate' : ''}</span></p>
                          </div>
                          <div>
                            <p className="text-[11px] text-gray-500">🔴 Non-veg</p>
                            <p className="font-semibold text-gray-900">{v.nonvegPlatePaise ? `${rupees(v.nonvegPlatePaise)}` : '—'}<span className="text-xs font-normal text-gray-500">{v.nonvegPlatePaise ? ' / plate' : ''}</span></p>
                          </div>
                        </div>
                        <div className="mt-3 pt-3 border-t flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
                          {v.maxGuests ? <span>👥 Up to {v.maxGuests.toLocaleString('en-IN')}</span> : null}
                          {v.roomsCount ? <span>🛏 {v.roomsCount} rooms</span> : null}
                          {v.parkingCapacity ? <span>🚗 {v.parkingCapacity} cars</span> : null}
                          {v.pricing?.cateringOptional ? <span>Outside catering OK</span> : null}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function VenuesPage() {
  return (
    <Suspense fallback={<div className="max-w-6xl mx-auto px-4 py-16 text-sm text-gray-500">Loading…</div>}>
      <VenuesBrowse />
    </Suspense>
  );
}
