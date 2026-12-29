'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';
import EnquiryForm from '@/components/EnquiryForm';
import {
  HOTEL_BOOKING_ENABLED,
  POPULAR_HOTEL_CITIES,
  addDays,
  cancellationLabel,
  isoDate,
  type HotelResult,
  type HotelRoomOffer,
  type HotelSearchResponse,
} from '@/lib/hotels';

type SortKey = 'price' | 'rating' | 'stars';

function HotelsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  // Tester link: /hotels?beta=1 shows the Book button before it's switched on for everyone.
  const canBook = HOTEL_BOOKING_ENABLED || sp.get('beta') === '1';

  const today = isoDate(new Date());
  const defaultIn = addDays(today, 7);

  const [city, setCity] = useState(sp.get('city') || '');
  const [hotelName, setHotelName] = useState(sp.get('hotel') || '');
  const [checkin, setCheckin] = useState(sp.get('checkin') || defaultIn);
  const [checkout, setCheckout] = useState(sp.get('checkout') || addDays(sp.get('checkin') || defaultIn, 2));
  const [rooms, setRooms] = useState(Number(sp.get('rooms') || 1));
  const [adults, setAdults] = useState(Number(sp.get('adults') || 2));

  const [data, setData] = useState<HotelSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('price');
  const [minStars, setMinStars] = useState(0);
  const [refundableOnly, setRefundableOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const [bookError, setBookError] = useState<string | null>(null);
  /** Room the customer wants to ask about; its enquiry form opens under that hotel. */
  const [asked, setAsked] = useState<{ key: string; offer: HotelRoomOffer } | null>(null);

  useEffect(() => {
    if (asked) document.getElementById('enquiry')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [asked]);

  /** Lock the rate with the supplier, then go to checkout. Needs login. */
  async function book(h: HotelResult, offerId: string) {
    const token = localStorage.getItem('access_token') || '';
    if (!token) {
      router.push('/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    setBooking(offerId);
    setBookError(null);
    try {
      const v = await api.prebookHotel({
        offerId,
        checkin: sp.get('checkin') || checkin,
        checkout: sp.get('checkout') || checkout,
        rooms: Number(sp.get('rooms') || rooms),
        adults: Number(sp.get('adults') || adults),
        hotelName: h.name || undefined,
        city: h.city || sp.get('city') || undefined,
      }, token);
      const changed = [v.priceChanged && 'price', v.cancellationChanged && 'cancellation', v.boardChanged && 'board']
        .filter(Boolean).join(',');
      router.push(`/hotels/booking/${v.id}${changed ? `?changed=${changed}` : ''}`);
    } catch (e: any) {
      setBookError(e?.message || 'This room is no longer available. Please pick another.');
      setBooking(null);
    }
  }

  const runSearch = useCallback(async (q: { city: string; hotel: string; checkin: string; checkout: string; rooms: number; adults: number }) => {
    if (!q.city.trim() && !q.hotel.trim()) return;
    setLoading(true);
    setError(null);
    setData(null);
    setOpen(null);
    setAsked(null);
    try {
      const res = await api.searchHotels({
        city: q.city.trim(),
        hotelName: q.hotel.trim(),
        checkin: q.checkin,
        checkout: q.checkout,
        rooms: String(q.rooms),
        adults: String(q.adults),
      });
      setData(res);
    } catch (e: any) {
      const msg = String(e?.message || '');
      setError(msg.includes('not available') ? 'Hotel search is not available right now. Please try again later.'
        : msg || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Run the search whenever the URL query changes (shareable links, back button).
  const urlKey = sp.toString();
  useEffect(() => {
    const c = sp.get('city') || '';
    const h = sp.get('hotel') || '';
    setCity(c);
    setHotelName(h);
    if (!c && !h) return;
    const ci = sp.get('checkin') || defaultIn;
    runSearch({
      city: c,
      hotel: h,
      checkin: ci,
      checkout: sp.get('checkout') || addDays(ci, 2),
      rooms: Number(sp.get('rooms') || 1),
      adults: Number(sp.get('adults') || 2),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlKey]);

  /** cityOverride alone = a popular-city chip (drops any hotel name); with hotelOverride = the results-bar name filter. */
  function submit(e?: React.FormEvent, cityOverride?: string, hotelOverride?: string) {
    e?.preventDefault();
    const c = (cityOverride ?? city).trim();
    const h = (hotelOverride ?? (cityOverride !== undefined ? '' : hotelName)).trim();
    if (!c && !h) return;
    let co = checkout;
    if (co <= checkin) {
      co = addDays(checkin, 1);
      setCheckout(co);
    }
    const adultsOk = Math.max(adults, rooms);
    if (adultsOk !== adults) setAdults(adultsOk);
    const qs = new URLSearchParams({ checkin, checkout: co, rooms: String(rooms), adults: String(adultsOk) });
    if (c) qs.set('city', c);
    if (h) qs.set('hotel', h);
    if (sp.get('beta') === '1') qs.set('beta', '1');
    router.push(`/hotels?${qs.toString()}`);
  }

  const hotels = useMemo(() => {
    let list: HotelResult[] = data?.hotels ?? [];
    if (minStars > 0) list = list.filter((h) => (h.stars ?? 0) >= minStars);
    if (refundableOnly) {
      list = list
        .map((h) => {
          const offers = h.offers.filter((o) => o.refundable);
          return offers.length ? { ...h, offers, fromPricePaise: offers[0].pricePaise } : null;
        })
        .filter(Boolean) as HotelResult[];
    }
    const sorted = [...list];
    if (sort === 'price') sorted.sort((a, b) => a.fromPricePaise - b.fromPricePaise);
    if (sort === 'rating') sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    if (sort === 'stars') sorted.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || a.fromPricePaise - b.fromPricePaise);
    return sorted;
  }, [data, sort, minStars, refundableOnly]);

  const nights = data?.nights ?? 0;
  const searchedRooms = Number(sp.get('rooms') || 1);
  const searchedAdults = Number(sp.get('adults') || 2);
  const stayFrom = sp.get('checkin') || defaultIn;
  const stayTo = sp.get('checkout') || addDays(stayFrom, 2);
  const stay = `${stayFrom} to ${stayTo}, ${searchedRooms} room${searchedRooms === 1 ? '' : 's'}, ${searchedAdults} adult${searchedAdults === 1 ? '' : 's'}`;
  const searched = !!(sp.get('city') || sp.get('hotel'));
  const askedShown = !!asked && open === asked.key && hotels.some((h) => `${h.supplier}:${h.hotelId}` === asked.key);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Search bar */}
      <section className="bg-gradient-to-br from-orange-500 to-rose-500 text-white">
        <div className="max-w-6xl mx-auto px-4 py-8 md:py-10">
          <h1 className="text-2xl md:text-3xl font-bold">Hotels across India</h1>
          <p className="text-white/90 mt-1 text-sm md:text-base">Compare rooms and prices in hundreds of cities.</p>

          <form onSubmit={submit} className="mt-5 bg-white rounded-2xl p-3 md:p-4 shadow-lg grid grid-cols-2 md:grid-cols-12 gap-3 text-gray-800">
            <label className="col-span-2 md:col-span-4">
              <span className="block text-xs font-semibold text-gray-500 mb-1">City, area or hotel</span>
              <input
                value={city}
                onChange={(e) => { setCity(e.target.value); setHotelName(''); }}
                placeholder="e.g. Hyderabad, Gachibowli or Taj Krishna"
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-orange-400"
                required
              />
            </label>
            <label className="md:col-span-2">
              <span className="block text-xs font-semibold text-gray-500 mb-1">Check-in</span>
              <input
                type="date"
                value={checkin}
                min={today}
                onChange={(e) => {
                  setCheckin(e.target.value);
                  if (checkout <= e.target.value) setCheckout(addDays(e.target.value, 1));
                }}
                className="w-full border rounded-lg px-3 py-2"
                required
              />
            </label>
            <label className="md:col-span-2">
              <span className="block text-xs font-semibold text-gray-500 mb-1">Check-out</span>
              <input
                type="date"
                value={checkout}
                min={addDays(checkin, 1)}
                max={addDays(checkin, 30)}
                onChange={(e) => setCheckout(e.target.value)}
                className="w-full border rounded-lg px-3 py-2"
                required
              />
            </label>
            <label className="md:col-span-1">
              <span className="block text-xs font-semibold text-gray-500 mb-1">Rooms</span>
              <select value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full border rounded-lg px-2 py-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="md:col-span-1">
              <span className="block text-xs font-semibold text-gray-500 mb-1">Adults</span>
              <select value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="w-full border rounded-lg px-2 py-2">
                {Array.from({ length: rooms * 6 }, (_, i) => i + 1).filter((n) => n >= rooms).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="col-span-2 md:col-span-2 self-end bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold rounded-lg px-4 py-2.5"
            >
              {loading ? 'Searching…' : 'Search hotels'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2 mt-4">
            {POPULAR_HOTEL_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => submit(undefined, c)}
                className="text-xs md:text-sm bg-white/15 hover:bg-white/25 border border-white/30 rounded-full px-3 py-1"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {!sp.get('city') && !sp.get('hotel') && !loading && (
          <p className="text-gray-500 text-center py-16">Type a city, an area or a hotel name, pick your dates and see available rooms.</p>
        )}

        {loading && (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">Finding the best rooms for you…</p>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-4 flex gap-4 animate-pulse">
                <div className="w-32 h-24 md:w-56 md:h-40 bg-gray-200 rounded-xl" />
                <div className="flex-1 space-y-3 py-2">
                  <div className="h-4 bg-gray-200 rounded w-2/3" />
                  <div className="h-3 bg-gray-200 rounded w-1/3" />
                  <div className="h-3 bg-gray-200 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4">{error}</div>}
        {bookError && (
          <div className="sticky top-2 z-20 bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 mb-4 flex justify-between gap-3">
            <span>{bookError}</span>
            <button type="button" onClick={() => setBookError(null)} className="text-red-500 font-semibold">✕</button>
          </div>
        )}

        {data && !loading && (
          <>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <p className="text-sm text-gray-700 font-medium mr-auto">
                {hotels.length} hotel{hotels.length === 1 ? '' : 's'}
                {data.hotelName ? <> matching “{data.hotelName}”</> : null}
                {data.region ? <> across {data.region}</>
                  : data.area ? <> near {data.area}</>
                  : data.city ? <> in {data.city}</>
                  : data.hotelName ? <> across India</> : null}
                {' '}· {nights} night{nights === 1 ? '' : 's'}
              </p>
              {data.city && (
                <form
                  onSubmit={(e) => { e.preventDefault(); submit(undefined, data.city!, hotelName); }}
                  className="flex items-center gap-1 bg-white border rounded-lg pl-2 pr-1 py-1"
                >
                  <input
                    value={hotelName}
                    onChange={(e) => setHotelName(e.target.value)}
                    placeholder={`Hotel name in ${data.city}`}
                    className="text-sm w-40 md:w-48 focus:outline-none"
                    aria-label="Search by hotel name"
                  />
                  {sp.get('hotel') && (
                    <button type="button" onClick={() => submit(undefined, data.city!, '')} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Clear hotel name">✕</button>
                  )}
                  <button type="submit" className="text-sm font-semibold text-orange-600 hover:text-orange-700 px-2">Find</button>
                </form>
              )}
              <select value={minStars} onChange={(e) => setMinStars(Number(e.target.value))} className="border rounded-lg px-2 py-1.5 text-sm bg-white">
                <option value={0}>Any stars</option>
                <option value={3}>3★ and up</option>
                <option value={4}>4★ and up</option>
                <option value={5}>5★</option>
              </select>
              <label className="flex items-center gap-2 text-sm bg-white border rounded-lg px-2 py-1.5">
                <input type="checkbox" checked={refundableOnly} onChange={(e) => setRefundableOnly(e.target.checked)} />
                Free cancellation
              </label>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="border rounded-lg px-2 py-1.5 text-sm bg-white">
                <option value="price">Lowest price</option>
                <option value="rating">Guest rating</option>
                <option value="stars">Star rating</option>
              </select>
            </div>

            {hotels.length === 0 && (
              <p className="text-gray-500 text-center py-12">No hotels match. Try other dates, fewer filters or a nearby city.</p>
            )}

            <div className="space-y-4">
              {hotels.map((h) => {
                const key = `${h.supplier}:${h.hotelId}`;
                const best = h.offers[0];
                const isOpen = open === key;
                return (
                  <div key={key} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="flex flex-col sm:flex-row">
                      <div className="sm:w-64 h-44 sm:h-auto bg-gray-100 flex-shrink-0">
                        {h.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={h.photoUrl} alt={h.name || 'Hotel'} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-4xl">🏨</div>
                        )}
                      </div>
                      <div className="flex-1 p-4 flex flex-col sm:flex-row gap-4">
                        <div className="flex-1 min-w-0">
                          <h2 className="font-semibold text-gray-900 text-lg leading-snug">{h.name || 'Hotel'}</h2>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-sm">
                            {h.stars ? <span className="text-amber-500">{'★'.repeat(Math.round(h.stars))}</span> : null}
                            {h.rating ? (
                              <span className="bg-green-600 text-white text-xs font-semibold rounded px-1.5 py-0.5">
                                {h.rating.toFixed(1)}
                              </span>
                            ) : null}
                            {h.reviewCount ? <span className="text-gray-500 text-xs">{h.reviewCount.toLocaleString('en-IN')} reviews</span> : null}
                          </div>
                          {h.address && <p className="text-sm text-gray-500 mt-1 line-clamp-1">{h.address}</p>}
                          <p className="text-sm text-gray-700 mt-3">{best.roomName}</p>
                          <div className="flex flex-wrap gap-2 mt-1 text-xs">
                            {best.boardName && <span className="bg-gray-100 rounded-full px-2 py-0.5">{best.boardName}</span>}
                            <span className={`rounded-full px-2 py-0.5 ${best.refundable ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                              {cancellationLabel(best)}
                            </span>
                          </div>
                        </div>
                        <div className="sm:text-right sm:w-44 flex sm:flex-col justify-between sm:justify-start items-end gap-1">
                          <div>
                            <p className="text-xs text-gray-500">{nights} night{nights === 1 ? '' : 's'}, {searchedRooms} room{searchedRooms === 1 ? '' : 's'}</p>
                            <p className="text-2xl font-bold text-gray-900">{formatPaise(h.fromPricePaise)}</p>
                            {nights > 1 && <p className="text-xs text-gray-500">{formatPaise(h.fromPricePaise / nights)} / night</p>}
                            {best.payAtHotelPaise > 0 && (
                              <p className="text-xs text-gray-500">+ {formatPaise(best.payAtHotelPaise)} taxes at hotel</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setOpen(isOpen ? null : key)}
                            className="text-sm font-semibold text-orange-600 hover:text-orange-700 mt-2"
                          >
                            {isOpen ? 'Hide rooms' : `See ${h.offers.length} room option${h.offers.length === 1 ? '' : 's'}`}
                          </button>
                        </div>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t bg-gray-50 divide-y">
                        {h.offers.map((o) => (
                          <div key={o.offerId} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
                            <div className="flex-1">
                              <p className="text-sm font-medium text-gray-800">{o.roomName}</p>
                              <p className="text-xs text-gray-500">
                                {o.boardName || 'Room only'} · {cancellationLabel(o)}
                                {o.payAtHotelPaise > 0 ? ` · + ${formatPaise(o.payAtHotelPaise)} at hotel` : ''}
                              </p>
                            </div>
                            <p className="font-semibold text-gray-900">{formatPaise(o.pricePaise)}</p>
                            {canBook ? (
                              <button
                                type="button"
                                disabled={!!booking}
                                onClick={() => book(h, o.offerId)}
                                className="bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-sm font-semibold rounded-lg px-4 py-2 min-w-[96px]"
                              >
                                {booking === o.offerId ? 'Checking…' : 'Book'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAsked({ key, offer: o })}
                                className="border border-[#003B95] text-[#003B95] bg-white hover:bg-blue-50 text-sm font-semibold rounded-lg px-4 py-2"
                              >
                                Ask for this room
                              </button>
                            )}
                          </div>
                        ))}
                        {askedShown && asked?.key === key && (
                          <div className="p-4" key={asked.offer.offerId}>
                            <EnquiryForm
                              need="STAY"
                              city={h.city || sp.get('city') || ''}
                              date={stayFrom}
                              title={`Ask about ${h.name || 'this hotel'}`}
                              intro={`${asked.offer.roomName}, ${stay}. Price seen: ${formatPaise(asked.offer.pricePaise)}. Our team will call you to check the room and price.`}
                              note={`Hotel: ${h.name || h.hotelId}. ${asked.offer.roomName}. ${stay}. Price seen: Rs ${Math.round(asked.offer.pricePaise / 100)}`}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-gray-400 mt-6">
              Prices are for the whole stay and include taxes unless shown as payable at the hotel. Prices can change until booked.
            </p>
          </>
        )}

        {!loading && !askedShown && (
          <div className="mt-8">
            <EnquiryForm
              key={urlKey}
              need="STAY"
              city={sp.get('city') || ''}
              date={searched ? stayFrom : ''}
              title="Need help with a hotel? Send an enquiry"
              intro="Tell us the city, dates and budget. Our team will call you with options. Asking is free."
              note={searched ? `Hotel search: ${sp.get('hotel') || sp.get('city')}, ${stay}` : 'Hotel'}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function HotelsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <HotelsInner />
    </Suspense>
  );
}
