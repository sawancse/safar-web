'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import PhoneInput from '@/components/PhoneInput';
import { api } from '@/lib/api';
import ReviewsSection from '@/components/reviews/ReviewsSection';
import EnquiryForm from '@/components/EnquiryForm';
import { isValidPhone } from '@/lib/phone';
import {
  OCCASIONS, SESSIONS, VENUE_AMENITIES, VENUE_TYPES, VenueInfo, VenuePricing, VenueSession,
  estimateVenue, rupees, sessionLabel,
} from '@/lib/venue';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const input = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
const KIND_LABEL: Record<string, string> = { INDOOR: 'Indoor hall', OUTDOOR: 'Lawn / outdoor', POOLSIDE: 'Poolside', TERRACE: 'Terrace' };

type Cal = Record<string, Record<string, string>>;

/** A session is open unless the calendar says BOOKED / BLACKOUT for it. */
const open = (cal: Cal, date: string, s: VenueSession) => {
  const st = cal[date]?.[s];
  return st !== 'BOOKED' && st !== 'BLACKOUT';
};

function VenueDetail() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? '');
  const search = useSearchParams();
  const router = useRouter();

  const [listing, setListing] = useState<any>(null);
  const [loadError, setLoadError] = useState('');
  const [reviews, setReviews] = useState<any[]>([]);
  const [photoIdx, setPhotoIdx] = useState<number | null>(null);
  const [menuTab, setMenuTab] = useState<'VEG' | 'NON_VEG'>(search.get('food') === 'NON_VEG' ? 'NON_VEG' : 'VEG');

  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => {
    const d = search.get('date');
    const base = d ? new Date(d + 'T00:00') : today;
    return { y: base.getFullYear(), m: base.getMonth() };
  });
  const [cal, setCal] = useState<Cal>({});

  // Request form
  const [date, setDate] = useState(search.get('date') ?? '');
  const [session, setSession] = useState<VenueSession | ''>('');
  const [guests, setGuests] = useState(search.get('guests') ?? '');
  const [packageId, setPackageId] = useState<string>('');
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [occasion, setOccasion] = useState('WEDDING');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const v: VenueInfo | undefined = listing?.venue;
  const p: VenuePricing | null = v?.pricing ?? null;
  const photos: string[] = useMemo(() => {
    const list = [...(v?.photos ?? [])];
    if (listing?.heroImageUrl && !list.includes(listing.heroImageUrl)) list.push(listing.heroImageUrl);
    return list;
  }, [v, listing]);

  useEffect(() => {
    api.getServiceListingBySlug(slug).then((l: any) => {
      if (l?.serviceType !== 'VENUE') { setLoadError('This listing isn\'t a venue.'); return; }
      setListing(l);
      const pr: VenuePricing | null = l.venue?.pricing ?? null;
      if (pr) {
        const want = search.get('food') === 'NON_VEG' ? 'NON_VEG' : 'VEG';
        const first = pr.packages.filter(x => x.type === want).sort((a, b) => a.perPlatePaise - b.perPlatePaise)[0] ?? pr.packages[0];
        setPackageId(first?.id ?? '');
        if (!pr.packages.some(x => x.type === want) && pr.packages.length) setMenuTab(pr.packages[0].type);
      }
      api.getServiceListingReviews(l.id).then(r => setReviews(r || [])).catch(() => {});
    }).catch(() => setLoadError('Venue not found.'));
    const token = localStorage.getItem('access_token');
    if (token) api.getMyProfile(token).then((pr: any) => {
      if (pr?.name) setName(x => x || pr.name);
      if (pr?.phone) setPhone(x => x || pr.phone);
      if (pr?.email) setEmail(x => x || pr.email);
    }).catch(() => {});
    /* eslint-disable-next-line */
  }, [slug]);

  // Calendar for the month on screen.
  useEffect(() => {
    if (!listing) return;
    const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
    api.getVenueCalendar(listing.id, iso(cursor.y, cursor.m, 1), iso(cursor.y, cursor.m, days))
      .then(rows => setCal(prev => {
        const next = { ...prev };
        (rows || []).forEach(r => { next[r.date] = r.sessions; });
        return next;
      }))
      .catch(() => {});
  }, [listing, cursor]);

  const leadDays = Math.max(1, Math.ceil((listing?.defaultLeadTimeHours ?? 0) / 24));
  const minDate = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + leadDays);
    return iso(d.getFullYear(), d.getMonth(), d.getDate());
  }, [leadDays]);

  const sessions: VenueSession[] = p?.sessions ?? [];
  // Pick the first open session when the date changes (or keep the current one if it's open).
  useEffect(() => {
    if (!date || !sessions.length) return;
    if (session && sessions.includes(session) && open(cal, date, session)) return;
    const first = sessions.find(s => open(cal, date, s));
    setSession(first ?? '');
    /* eslint-disable-next-line */
  }, [date, cal, p]);

  const guestNum = Math.round(Number(guests) || 0);
  const est = useMemo(() => {
    if (!p || !session || guestNum < 1) return null;
    if (guestNum > p.maxGuests) return null;
    return estimateVenue(p, session, guestNum, packageId || null, extraIds);
  }, [p, session, guestNum, packageId, extraIds]);

  const guestError = p && guestNum > p.maxGuests ? `This venue holds at most ${p.maxGuests.toLocaleString('en-IN')} guests` : '';
  const dateError = date && date < minDate ? `The earliest date this venue takes is ${minDate}` : '';
  const sessionTaken = !!date && !!session && !open(cal, date, session);
  const ready = !!p && !!date && !dateError && !!session && !sessionTaken && guestNum >= 1 && !guestError
    && (!!packageId || p.cateringOptional) && !!name.trim() && isValidPhone(phone);

  async function send() {
    const token = localStorage.getItem('access_token') || '';
    if (!token) {
      const qs = new URLSearchParams({ ...(date ? { date } : {}), ...(guests ? { guests } : {}) }).toString();
      router.push(`/auth?redirect=${encodeURIComponent(`/services/venues/${slug}${qs ? `?${qs}` : ''}`)}`);
      return;
    }
    setSending(true); setError('');
    try {
      const created = await api.bookVenue(listing.id, {
        date, session: session as string, guests: guestNum, packageId: packageId || null, extraIds, occasion,
        customerName: name.trim(), customerPhone: phone, customerEmail: email.trim() || undefined, notes: notes.trim() || undefined,
      }, token);
      router.push(`/cooks/my-bookings/${created.id}`);
    } catch (e: any) {
      setError(e?.message || 'Could not send the request');
      setSending(false);
    }
  }

  if (loadError) return <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-600">{loadError} <Link href="/services/venues" className="text-rose-600 underline">All venues</Link></div>;
  if (!listing) return <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;

  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const firstWeekday = new Date(cursor.y, cursor.m, 1).getDay();
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const atFirstMonth = cursor.y === today.getFullYear() && cursor.m === today.getMonth();
  const menu = (p?.packages ?? []).filter(x => x.type === menuTab).sort((a, b) => a.perPlatePaise - b.perPlatePaise);
  const policies: [string, boolean | undefined][] = [
    ['Outside catering', v?.outsideCateringAllowed],
    ['Outside decorators', v?.outsideDecorAllowed],
    ['Alcohol', v?.alcoholAllowed],
    ['DJ / music', v?.djAllowed],
    ['Events past 10 pm', v?.lateNightAllowed],
  ];

  return (
    <div className="min-h-screen bg-white pb-24 lg:pb-10">
      <div className="bg-gray-50 border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 text-xs text-gray-500 flex items-center gap-1.5">
          <Link href="/services" className="hover:text-rose-600">Services</Link><span>›</span>
          <Link href={`/services/venues${listing.homeCity ? `?city=${encodeURIComponent(listing.homeCity)}` : ''}`} className="hover:text-rose-600">Wedding venues</Link><span>›</span>
          <span className="text-gray-900 font-medium truncate">{listing.businessName}</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-5">
        {/* Title */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">{listing.businessName}</h1>
            <p className="text-sm text-gray-600 mt-1">
              {v?.venueType && <span className="font-medium">{VENUE_TYPES[v.venueType] ?? v.venueType}</span>}
              {v?.venueType && ' · '}
              {[v?.locality, listing.homeCity].filter(Boolean).join(', ')}
              {listing.avgRating != null && (listing.ratingCount ?? 0) > 0 && (
                <span className="ml-2 text-xs font-semibold bg-green-600 text-white rounded px-1.5 py-0.5">★ {Number(listing.avgRating).toFixed(1)} · {listing.ratingCount}</span>
              )}
            </p>
            {listing.tagline && <p className="text-sm text-gray-500 mt-1">{listing.tagline}</p>}
          </div>
        </div>

        {/* Gallery */}
        {photos.length > 0 ? (
          <div className="grid grid-cols-4 grid-rows-2 gap-2 h-64 sm:h-96 rounded-2xl overflow-hidden mb-8">
            {photos.slice(0, 5).map((u, i) => (
              <button key={u} type="button" onClick={() => setPhotoIdx(i)}
                className={`relative overflow-hidden bg-gray-100 ${i === 0 ? 'col-span-4 sm:col-span-2 row-span-2' : 'hidden sm:block'}`}>
                <img src={u} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />
                {i === 4 && photos.length > 5 && (
                  <span className="absolute inset-0 bg-black/50 text-white font-semibold flex items-center justify-center">+{photos.length - 5} photos</span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="h-48 rounded-2xl bg-gradient-to-br from-rose-100 to-amber-100 flex items-center justify-center text-6xl mb-8">🏛️</div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-10">
          <div className="min-w-0">
            {/* Quick facts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              {[
                ['🟢 Veg from', v?.vegPlatePaise ? `${rupees(v.vegPlatePaise)} / plate` : '—'],
                ['🔴 Non-veg from', v?.nonvegPlatePaise ? `${rupees(v.nonvegPlatePaise)} / plate` : '—'],
                ['👥 Guests', p ? `${p.minGuests.toLocaleString('en-IN')} – ${p.maxGuests.toLocaleString('en-IN')}` : '—'],
                ['🕑 Sessions', sessions.map(sessionLabel).join(', ') || '—'],
              ].map(([k, val]) => (
                <div key={k} className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[11px] text-gray-500">{k}</p>
                  <p className="text-sm font-semibold text-gray-900 mt-0.5">{val}</p>
                </div>
              ))}
            </div>

            {listing.aboutMd && (
              <section className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-2">About the venue</h2>
                <p className="text-sm text-gray-700 whitespace-pre-line">{listing.aboutMd}</p>
              </section>
            )}

            {/* Menus */}
            {p && p.packages.length > 0 && (
              <section className="mb-8">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-semibold text-gray-900">Menus &amp; per-plate prices</h2>
                  <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-sm">
                    {(['VEG', 'NON_VEG'] as const).map(f => (
                      <button key={f} type="button" onClick={() => setMenuTab(f)}
                        className={`px-3 py-1.5 font-medium ${menuTab === f ? (f === 'VEG' ? 'bg-green-600 text-white' : 'bg-red-600 text-white') : 'bg-white text-gray-700'}`}>
                        {f === 'VEG' ? 'Veg' : 'Non-veg'}
                      </button>
                    ))}
                  </div>
                </div>
                {menu.length === 0 ? (
                  <p className="text-sm text-gray-500">No {menuTab === 'VEG' ? 'veg' : 'non-veg'} packages.</p>
                ) : (
                  <div className="space-y-3">
                    {menu.map(x => (
                      <div key={x.id} className={`border rounded-xl p-4 flex gap-4 items-start ${packageId === x.id ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200'}`}>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900">{x.name}</p>
                          {x.includes && <p className="text-sm text-gray-600 mt-1">{x.includes}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-gray-900">{rupees(x.perPlatePaise)}</p>
                          <p className="text-[11px] text-gray-500">per plate</p>
                          <button type="button" onClick={() => setPackageId(x.id)}
                            className="mt-1 text-xs font-semibold text-rose-600 hover:underline">{packageId === x.id ? 'Selected' : 'Choose'}</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs text-gray-500 mt-2">
                  Billed for at least {p.minGuests.toLocaleString('en-IN')} plates.
                  {sessions.some(s => (p.rentalPaise?.[s] ?? 0) > 0) && ' Venue rental: ' + sessions.filter(s => (p.rentalPaise?.[s] ?? 0) > 0).map(s => `${sessionLabel(s)} ${rupees(p.rentalPaise[s])}`).join(', ') + '.'}
                </p>
              </section>
            )}

            {/* Extras */}
            {(p?.extras?.length ?? 0) > 0 && (
              <section className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Tent, decoration &amp; extras</h2>
                <div className="border border-gray-200 rounded-xl divide-y">
                  {p!.extras!.map(x => (
                    <div key={x.id} className="flex justify-between gap-4 p-4">
                      <div>
                        <p className="font-semibold text-gray-900">{x.name}</p>
                        {x.includes && <p className="text-sm text-gray-600 mt-0.5">{x.includes}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-gray-900">{rupees(x.pricePaise)}</p>
                        <p className="text-[11px] text-gray-500">per event</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Availability */}
            <section className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Check dates</h2>
              <div className="border border-gray-200 rounded-2xl p-4 max-w-md">
                <div className="flex items-center justify-between mb-3">
                  <button type="button" disabled={atFirstMonth}
                    onClick={() => setCursor(c => c.m === 0 ? { y: c.y - 1, m: 11 } : { y: c.y, m: c.m - 1 })}
                    className="px-3 py-1 rounded-lg border border-gray-200 text-sm disabled:opacity-30">←</button>
                  <span className="font-semibold text-gray-900 text-sm">{monthLabel}</span>
                  <button type="button" onClick={() => setCursor(c => c.m === 11 ? { y: c.y + 1, m: 0 } : { y: c.y, m: c.m + 1 })}
                    className="px-3 py-1 rounded-lg border border-gray-200 text-sm">→</button>
                </div>
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {WEEKDAYS.map(w => <div key={w} className="text-center text-[10px] font-semibold text-gray-400">{w}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array(firstWeekday).fill(null).map((_, i) => <div key={`b${i}`} />)}
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => {
                    const dIso = iso(cursor.y, cursor.m, d);
                    const tooSoon = dIso < minDate;
                    const free = sessions.filter(s => open(cal, dIso, s));
                    const full = sessions.length > 0 && free.length === 0;
                    const partly = !full && free.length < sessions.length;
                    const selected = date === dIso;
                    return (
                      <button key={dIso} type="button" disabled={tooSoon || full} onClick={() => setDate(dIso)}
                        title={full ? 'Booked' : partly ? `Open: ${free.map(sessionLabel).join(', ')}` : 'Open'}
                        className={`aspect-square rounded-lg text-xs font-medium flex flex-col items-center justify-center border transition
                          ${tooSoon ? 'text-gray-300 border-transparent' : full ? 'bg-gray-100 text-gray-400 line-through border-gray-100'
                            : selected ? 'bg-rose-600 text-white border-rose-600' : 'border-gray-200 hover:border-rose-400'}`}>
                        {d}
                        {!tooSoon && !full && (
                          <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${selected ? 'bg-white' : partly ? 'bg-amber-400' : 'bg-green-500'}`} />
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-3 mt-3 text-[11px] text-gray-500">
                  <span><span className="inline-block w-2 h-2 rounded-full bg-green-500 mr-1" />Open</span>
                  <span><span className="inline-block w-2 h-2 rounded-full bg-amber-400 mr-1" />Some sessions booked</span>
                  <span><span className="inline-block w-3 h-2 rounded bg-gray-200 mr-1" />Booked</span>
                </div>
              </div>
            </section>

            {/* Spaces */}
            {p && p.spaces.length > 0 && (
              <section className="mb-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-3">Spaces</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {p.spaces.map(s => (
                    <div key={s.name} className="border border-gray-200 rounded-xl p-4">
                      <p className="font-semibold text-gray-900">{s.name}</p>
                      <p className="text-xs text-gray-500">{KIND_LABEL[s.kind] ?? s.kind}</p>
                      <p className="text-sm text-gray-700 mt-2">
                        {s.seated > 0 && <>💺 {s.seated.toLocaleString('en-IN')} seated</>}
                        {s.seated > 0 && s.floating > 0 && ' · '}
                        {s.floating > 0 && <>🧍 {s.floating.toLocaleString('en-IN')} floating</>}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Policies + amenities */}
            <section className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-3">Venue policies</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {policies.filter(([, val]) => val != null).map(([k, val]) => (
                  <div key={k} className="flex justify-between border-b border-gray-100 py-1.5">
                    <span className="text-gray-600">{k}</span>
                    <span className={`font-medium ${val ? 'text-green-700' : 'text-gray-500'}`}>{val ? 'Allowed' : 'Not allowed'}</span>
                  </div>
                ))}
                {v?.roomsCount ? <div className="flex justify-between border-b border-gray-100 py-1.5"><span className="text-gray-600">Guest rooms</span><span className="font-medium">{v.roomsCount}</span></div> : null}
                {v?.parkingCapacity ? <div className="flex justify-between border-b border-gray-100 py-1.5"><span className="text-gray-600">Parking</span><span className="font-medium">{v.parkingCapacity} cars</span></div> : null}
              </div>
              {(v?.amenities?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  {v!.amenities!.map(a => <span key={a} className="text-xs bg-gray-100 text-gray-700 rounded-full px-3 py-1">{VENUE_AMENITIES[a] ?? a}</span>)}
                </div>
              )}
              {p?.notes && <p className="text-sm text-gray-600 mt-4 bg-amber-50 border border-amber-100 rounded-xl p-3 whitespace-pre-line">{p.notes}</p>}
              {v?.address && <p className="text-sm text-gray-600 mt-4">📍 {v.address}</p>}
            </section>

            <EnquiryForm key={listing.id} need="VENUE" city={listing.homeCity} listingId={listing.id} vendorName={listing.businessName} />
            <ReviewsSection reviews={reviews} avgRating={listing.avgRating} ratingCount={listing.ratingCount} businessName={listing.businessName} />
          </div>

          {/* Request card */}
          <aside id="request" className="lg:sticky lg:top-4 self-start">
            <div className="border border-gray-200 rounded-2xl shadow-sm p-5">
              {!p ? (
                <p className="text-sm text-gray-600">{listing.businessName} hasn&apos;t published prices yet. Check back soon.</p>
              ) : (
                <>
                  <h2 className="font-semibold text-gray-900">Request a date</h2>
                  <p className="text-xs text-gray-500 mb-3">Free to ask. The venue confirms the date and final quote, then you pay the advance to lock it.</p>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block col-span-2">
                      <span className="text-xs font-medium text-gray-600">Event date</span>
                      <input type="date" value={date} min={minDate} onChange={e => {
                        setDate(e.target.value);
                        if (e.target.value) { const d = new Date(e.target.value + 'T00:00'); setCursor({ y: d.getFullYear(), m: d.getMonth() }); }
                      }} className={input} />
                    </label>
                  </div>
                  {dateError && <p className="text-xs text-red-600 mt-1">{dateError}</p>}

                  <div className="mt-3">
                    <span className="text-xs font-medium text-gray-600">Session</span>
                    <div className="mt-1 grid grid-cols-3 gap-2">
                      {SESSIONS.filter(s => sessions.includes(s.key)).map(s => {
                        const taken = !!date && !open(cal, date, s.key);
                        return (
                          <button key={s.key} type="button" disabled={taken} onClick={() => setSession(s.key)}
                            className={`rounded-lg border px-2 py-2 text-xs font-medium text-center transition
                              ${taken ? 'bg-gray-50 text-gray-300 line-through border-gray-100'
                                : session === s.key ? 'border-rose-500 bg-rose-50 text-rose-700' : 'border-gray-200 text-gray-700 hover:border-gray-300'}`}>
                            {s.label}
                            {(p.rentalPaise?.[s.key] ?? 0) > 0 && <span className="block text-[10px] text-gray-400 font-normal">+{rupees(p.rentalPaise[s.key])}</span>}
                          </button>
                        );
                      })}
                    </div>
                    {date && sessions.length > 0 && sessions.every(s => !open(cal, date, s)) && (
                      <p className="text-xs text-red-600 mt-1">This date is fully booked. Pick another date.</p>
                    )}
                  </div>

                  <label className="block mt-3">
                    <span className="text-xs font-medium text-gray-600">Guests</span>
                    <input value={guests} inputMode="numeric" placeholder={`${p.minGuests} – ${p.maxGuests}`}
                      onChange={e => setGuests(e.target.value.replace(/[^0-9]/g, ''))} className={input} />
                  </label>
                  {guestError && <p className="text-xs text-red-600 mt-1">{guestError}</p>}

                  <label className="block mt-3">
                    <span className="text-xs font-medium text-gray-600">Menu</span>
                    <select value={packageId} onChange={e => setPackageId(e.target.value)} className={input}>
                      {p.packages.length > 0 && <>
                        {p.packages.filter(x => x.type === 'VEG').length > 0 && (
                          <optgroup label="Veg">
                            {p.packages.filter(x => x.type === 'VEG').map(x => <option key={x.id} value={x.id}>{x.name} · {rupees(x.perPlatePaise)}/plate</option>)}
                          </optgroup>
                        )}
                        {p.packages.filter(x => x.type === 'NON_VEG').length > 0 && (
                          <optgroup label="Non-veg">
                            {p.packages.filter(x => x.type === 'NON_VEG').map(x => <option key={x.id} value={x.id}>{x.name} · {rupees(x.perPlatePaise)}/plate</option>)}
                          </optgroup>
                        )}
                      </>}
                      {p.cateringOptional && <option value="">Venue only (my own caterer)</option>}
                    </select>
                  </label>

                  {(p.extras?.length ?? 0) > 0 && (
                    <fieldset className="mt-3">
                      <legend className="text-xs font-medium text-gray-600">Tent, decoration &amp; extras (optional)</legend>
                      <div className="mt-1 space-y-1.5">
                        {p.extras!.map(x => (
                          <label key={x.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer ${extraIds.includes(x.id) ? 'border-rose-500 bg-rose-50' : 'border-gray-200'}`}>
                            <input type="checkbox" checked={extraIds.includes(x.id)}
                              onChange={e => setExtraIds(ids => e.target.checked ? [...ids, x.id] : ids.filter(i => i !== x.id))} />
                            <span className="flex-1">{x.name}</span>
                            <span className="font-medium">+{rupees(x.pricePaise)}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <label className="block mt-3">
                    <span className="text-xs font-medium text-gray-600">Occasion</span>
                    <select value={occasion} onChange={e => setOccasion(e.target.value)} className={input}>
                      {OCCASIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                    </select>
                  </label>

                  {est && (
                    <div className="mt-4 bg-gray-50 rounded-xl p-3 text-sm space-y-1">
                      {est.pkg && (
                        <div className="flex justify-between">
                          <span className="text-gray-600">{est.billable.toLocaleString('en-IN')} plates × {rupees(est.pkg.perPlatePaise)}</span>
                          <span>{rupees(est.food)}</span>
                        </div>
                      )}
                      {est.pkg && est.billable > guestNum && (
                        <p className="text-[11px] text-amber-700">Minimum guarantee: billed for {p.minGuests} plates</p>
                      )}
                      {est.rental > 0 && (
                        <div className="flex justify-between"><span className="text-gray-600">Venue rental ({sessionLabel(session)})</span><span>{rupees(est.rental)}</span></div>
                      )}
                      {est.extras.map(x => (
                        <div key={x.id} className="flex justify-between"><span className="text-gray-600">{x.name}</span><span>{rupees(x.pricePaise)}</span></div>
                      ))}
                      <div className="flex justify-between font-bold border-t pt-1.5"><span>Estimate</span><span>{rupees(est.total)}</span></div>
                      <p className="text-[11px] text-gray-500">Taxes and extras as per the venue&apos;s terms. The venue may revise the quote when it confirms.</p>
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" className="w-full border rounded-lg px-3 py-2 text-sm" />
                    <PhoneInput value={phone} onChange={setPhone} />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email (optional)" className="w-full border rounded-lg px-3 py-2 text-sm" />
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={1000}
                      placeholder="Anything the venue should know (timings, decor, rooms needed…)" className="w-full border rounded-lg px-3 py-2 text-sm" />
                  </div>

                  {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
                  <button type="button" onClick={send} disabled={!ready || sending}
                    className="mt-4 w-full rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold py-3 text-sm">
                    {sending ? 'Sending…' : 'Send request to the venue'}
                  </button>
                  <p className="text-[11px] text-gray-400 mt-2 text-center">No payment now. The venue replies within 24 hours.</p>
                </>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile CTA */}
      {p && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t p-3 flex items-center gap-3 z-20">
          <div className="text-xs text-gray-600 mr-auto">
            {v?.vegPlatePaise ? <>Veg from <span className="font-semibold text-gray-900">{rupees(v.vegPlatePaise)}</span>/plate</> : null}
          </div>
          <a href="#request" className="rounded-xl bg-rose-600 text-white font-semibold text-sm px-5 py-2.5">Check availability</a>
        </div>
      )}

      {/* Lightbox */}
      {photoIdx !== null && photos[photoIdx] && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center" onClick={() => setPhotoIdx(null)}>
          <button type="button" className="absolute top-4 right-4 text-white text-2xl" onClick={() => setPhotoIdx(null)}>✕</button>
          <button type="button" className="absolute left-3 text-white text-3xl px-3" onClick={e => { e.stopPropagation(); setPhotoIdx(i => (i! - 1 + photos.length) % photos.length); }}>‹</button>
          <img src={photos[photoIdx]} alt="" className="max-h-[85vh] max-w-[90vw] object-contain" onClick={e => e.stopPropagation()} />
          <button type="button" className="absolute right-3 text-white text-3xl px-3" onClick={e => { e.stopPropagation(); setPhotoIdx(i => (i! + 1) % photos.length); }}>›</button>
          <span className="absolute bottom-4 text-white/70 text-sm">{photoIdx + 1} / {photos.length}</span>
        </div>
      )}
    </div>
  );
}

export default function VenuePage() {
  return (
    <Suspense fallback={<div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>}>
      <VenueDetail />
    </Suspense>
  );
}
