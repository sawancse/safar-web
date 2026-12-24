'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { readCart, writeCart, clearCart, rentalDays, rupees, MAX_QTY, type StorefrontCart } from '@/lib/storefront-cart';
import MapLocationPicker from '@/components/MapLocationPicker';
import { BOOKING_OCCASIONS, TENT_FUNCTIONS, SITE_TYPES, GROUND_TYPES, POWER_OPTIONS } from '@/lib/occasions';
import {
  MAX_SONG_REQUESTS_CHARS, bookingConfig, choicesAddonPaise, choicesProblem,
  type BookingChoices, type BookingConfig,
} from '@/lib/item-extras';
import { isSiteVisitType, PROPERTY_TYPES, WORK_CHIPS } from '@/lib/site-visit';
import { isMeasured, maxQty, perSuffix, priceUnitFor, qtyLabel } from '@/lib/price-unit';
import SizeInput from '@/components/SizeInput';

type Listing = {
  id: string; businessName: string; vendorSlug: string; serviceType: string; status: string;
  homeCity?: string; defaultLeadTimeHours?: number; cancellationPolicy?: string;
  bookingMode?: 'PAY_ADVANCE' | 'REQUEST_FIRST';
  tentHouse?: { includedDays?: number | null; extraDayRupees?: number | null } | null;
};
type Item = {
  id: string; title: string; heroPhotoUrl?: string; basePricePaise: number; leadTimeHours?: number; status: string; depositPaise?: number | null;
  options?: Record<string, any>;
};
type Coverage = { status: 'SERVED' | 'ON_REQUEST' | 'NOT_SERVED' | 'NEED_LOCATION'; served: boolean; message: string };

const LOC_KEY = 'bk_customer_location';

function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Customer's choices for one item (singer: genre, sound, arrival time, song requests). */
function ItemChoicesCard({ item, cfg, value, eventTime, onChange }: {
  item: Item; cfg: BookingConfig; value: BookingChoices; eventTime: string;
  onChange: (patch: Partial<BookingChoices>) => void;
}) {
  const input = 'mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm';
  return (
    <section className="bg-white border border-orange-200 rounded-2xl p-5 space-y-4">
      <h2 className="font-semibold text-gray-900">🎤 {item.title} — your choices</h2>

      {cfg.genres.length > 0 && (
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Select genre *</span>
          <select value={value.genre ?? ''} onChange={e => onChange({ genre: e.target.value || undefined })} className={`${input} bg-white`}>
            <option value="">Choose a genre…</option>
            {cfg.genres.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      )}

      {cfg.soundMode === 'CHOICE' && (
        <div>
          <span className="text-sm font-medium text-gray-700">Sound equipment *</span>
          <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([
              { v: 'WITH', label: 'With sound equipment', sub: cfg.soundWithPricePaise > 0 ? `+ ${rupees(cfg.soundWithPricePaise)}` : 'No extra charge' },
              { v: 'WITHOUT', label: 'Without sound equipment', sub: 'I will arrange the sound system' },
            ] as const).map(o => (
              <label key={o.v} className={`cursor-pointer rounded-xl border px-3 py-2.5 ${value.sound === o.v ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-100' : 'border-gray-300 hover:border-orange-300'}`}>
                <input type="radio" name={`sound-${item.id}`} className="sr-only" checked={value.sound === o.v} onChange={() => onChange({ sound: o.v })} />
                <span className="block text-sm font-semibold text-gray-900">{o.label}</span>
                <span className="block text-xs text-gray-500">{o.sub}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {cfg.soundMode === 'INCLUDED' && <p className="text-sm text-green-700">✓ Sound equipment is included</p>}
      {cfg.soundMode === 'NONE' && <p className="text-sm text-gray-600">ℹ The artist doesn&apos;t bring a sound system — please arrange one at the venue.</p>}

      {cfg.arrivalTime && (
        <label className="block max-w-xs">
          <span className="text-sm font-medium text-gray-700">Arrival time *</span>
          <input type="time" value={value.arrivalTime ?? ''} onChange={e => onChange({ arrivalTime: e.target.value || undefined })} className={input} />
          <span className="text-xs text-gray-500">When should the artist reach the venue? {eventTime && `Event starts at ${eventTime}.`}</span>
        </label>
      )}

      {cfg.songRequests && (
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Song requests</span>
          <textarea rows={3} maxLength={MAX_SONG_REQUESTS_CHARS} value={value.songRequests ?? ''}
            onChange={e => onChange({ songRequests: e.target.value })} className={input}
            placeholder={'Kun Faya Kun\nTum Hi Ho\nFirst dance: Perfect (Ed Sheeran)'} />
          <span className="text-xs text-gray-500">Optional — one per line. The artist will try to include them.</span>
        </label>
      )}
    </section>
  );
}

export default function StorefrontBookPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = String(params?.slug ?? '');

  const [listing, setListing] = useState<Listing | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [itemsLoaded, setItemsLoaded] = useState(false);
  const [cart, setCart] = useState<StorefrontCart>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [eventTime, setEventTime] = useState('09:00');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [occasion, setOccasion] = useState('');
  // Tent house only
  const [functions, setFunctions] = useState<string[]>([]);
  const [siteType, setSiteType] = useState('');
  const [groundType, setGroundType] = useState('');
  const [power, setPower] = useState('');
  const [areaSqft, setAreaSqft] = useState('');
  const [guests, setGuests] = useState('');
  // Carpenter / interior designer only: about the job (site visit → quote)
  const [propertyType, setPropertyType] = useState('');
  const [bhk, setBhk] = useState('');
  const [workTypes, setWorkTypes] = useState<string[]>([]);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  // Per-item booking choices (singer: genre, sound, arrival time, song requests)
  const [choices, setChoices] = useState<Record<string, BookingChoices>>({});
  const setChoice = (itemId: string, patch: Partial<BookingChoices>) =>
    setChoices(prev => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } }));
  // Map pin (search / GPS / drag). Address text stays editable for flat no. etc.
  const [pin, setPin] = useState<{ lat: number; lng: number }>({ lat: 0, lng: 0 });
  const [addressFromMap, setAddressFromMap] = useState(false);

  function onMapPick(loc: { lat: number; lng: number; address?: string; city?: string; pincode?: string }) {
    setPin({ lat: loc.lat, lng: loc.lng });
    const pc = (loc.pincode || '').replace(/\D/g, '');
    if (/^[1-9][0-9]{5}$/.test(pc)) setPincode(pc);
    if (loc.city) setCity(loc.city);
    // Fill the address only if the customer hasn't typed their own (or it came from an earlier pick).
    if (loc.address && (addressFromMap || !address.trim())) {
      setAddress(loc.address);
      setAddressFromMap(true);
    }
  }

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  useEffect(() => {
    if (!slug) return;
    (async () => {
      try {
        const l = await api.getServiceListingBySlug(slug);
        setListing(l);
        const found = await api.getServiceListingItems(l.id).catch(() => null);
        setItems(found || []);
        setItemsLoaded(!!found);
        setCart(readCart(l.id));
        setCity(c => c || l.homeCity || '');
      } catch (e: any) {
        setError(e?.message || 'Vendor not found');
      } finally {
        setLoading(false);
      }
    })();
    try {
      const saved = JSON.parse(localStorage.getItem(LOC_KEY) || 'null');
      if (saved?.pincode) setPincode(saved.pincode);
      if (saved?.city) setCity(saved.city);
    } catch { /* ignore */ }
    const t = localStorage.getItem('access_token');
    if (t) {
      api.getMyProfile(t).then((p: any) => {
        if (p?.name) setName(prev => prev || p.name);
        if (p?.phone) setPhone(prev => prev || p.phone);
        if (p?.email) setEmail(prev => prev || p.email);
        if (p?.address) setAddress(prev => prev || p.address);
      }).catch(() => { /* not signed in */ });
    }
  }, [slug]);

  const isRental = listing?.serviceType === 'APPLIANCE_RENTAL';
  const isTent = listing?.serviceType === 'TENT_HOUSE';
  const siteVisit = isSiteVisitType(listing?.serviceType);
  const multiDay = isRental || isTent;
  const lines = items.filter(i => cart[i.id] > 0 && i.status === 'ACTIVE');
  const leadHours = Math.max(listing?.defaultLeadTimeHours ?? 0, ...lines.map(i => i.leadTimeHours ?? 0));
  const minDate = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + Math.ceil(leadHours / 24)); return isoDate(d);
  }, [leadHours]);
  const days = isRental ? rentalDays(startDate, endDate || startDate) : 1;
  const cfgOf = (i: Item) => bookingConfig(i.options, listing?.serviceType);
  const unitOf = (i: Item) => priceUnitFor(i.options, listing?.serviceType);
  const anyMeasured = lines.some(i => isMeasured(unitOf(i)));
  // Mirrors StorefrontPricing: (price × days + addon) × qty. Server re-prices.
  const itemsPaise = lines.reduce((n, i) =>
    n + (i.basePricePaise * days + choicesAddonPaise(cfgOf(i), choices[i.id])) * cart[i.id], 0);
  // Tent houses: the package covers includedDays (setup to removal); each extra day is added. Mirrors EventDetails.tentDays.
  const tentDays = isTent && startDate ? rentalDays(startDate, endDate || startDate) : 0;
  const tentIncluded = Math.max(1, listing?.tentHouse?.includedDays ?? 1);
  const tentExtraDays = Math.max(0, tentDays - tentIncluded);
  const tentExtraPaise = tentExtraDays * Math.max(0, listing?.tentHouse?.extraDayRupees ?? 0) * 100;
  const totalPaise = itemsPaise + tentExtraPaise;
  const rentalAdvancePaise = Math.round(totalPaise * 0.1);   // 10% advance, keep in step with StorefrontPricing.ADVANCE_PCT
  // Appliance rentals: refundable deposit per item × qty (not per day), paid with the advance.
  const depositPaise = isRental ? lines.reduce((n, i) => n + (i.depositPaise ?? 0) * cart[i.id], 0) : 0;
  const advancePaise = rentalAdvancePaise + depositPaise;
  // REQUEST_FIRST vendors review the request (and may revise the price) before anyone pays.
  // Vendors with nothing listed: the customer describes the job, the vendor sends a price.
  const quoteOnly = !!listing && itemsLoaded && !items.some(i => i.status === 'ACTIVE')
    && listing.serviceType !== 'DRIVER_HIRE' && listing.serviceType !== 'VENUE';
  const requestFirst = quoteOnly || listing?.bookingMode === 'REQUEST_FIRST';

  // Re-check coverage whenever the location settles (6-digit pincode or a city).
  useEffect(() => {
    if (!listing) return;
    const pin = pincode.trim();
    if (pin && pin.length !== 6) { setCoverage(null); return; }
    if (!pin && !city.trim()) { setCoverage(null); return; }
    const h = setTimeout(() => {
      api.checkServiceListingCoverage(listing.id, { pincode: pin, city: city.trim() })
        .then(setCoverage).catch(() => setCoverage(null));
    }, 400);
    return () => clearTimeout(h);
  }, [listing, pincode, city]);

  function setQty(itemId: string, qty: number) {
    if (!listing) return;
    const it = items.find(i => i.id === itemId);
    const cap = it ? maxQty(priceUnitFor(it.options, listing.serviceType)) : MAX_QTY;
    const next = { ...cart, [itemId]: Math.max(0, Math.min(cap, qty)) };
    if (next[itemId] === 0) delete next[itemId];
    setCart(next);
    writeCart(listing.id, next);
  }

  const blocked = coverage?.status === 'NOT_SERVED' || coverage?.status === 'NEED_LOCATION';

  async function submit() {
    if (!listing) return;
    setError(null);
    if (!token()) {
      router.push(`/auth?redirect=${encodeURIComponent(`/services/storefront/${slug}/book`)}`);
      return;
    }
    if (lines.length === 0 && !quoteOnly) { setError('Your cart is empty'); return; }
    if (!startDate) { setError(isRental ? 'Pick a delivery date' : isTent ? 'Pick the setup date' : siteVisit ? 'Pick a day for the site visit' : 'Pick a date'); return; }
    if (siteVisit && notes.trim().length < 10) { setError('Describe the work in a sentence or two, so they know what to measure'); return; }
    if (quoteOnly && !siteVisit && notes.trim().length < 10) { setError('Describe what you need in a sentence or two, so they can give you a price'); return; }
    if (isRental && endDate && endDate < startDate) { setError('Pickup date must be on or after the delivery date'); return; }
    if (isTent) {
      if (endDate && endDate < startDate) { setError('Removal date must be on or after the setup date'); return; }
      if (tentDays > 10) { setError('A tent booking can cover at most 10 days'); return; }
      if (functions.length === 0) { setError('Pick the functions the tent is for'); return; }
      if (!siteType) { setError('Tell us where the tent goes'); return; }
    }
    if (!address.trim()) { setError('Enter the delivery / venue address'); return; }
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) { setError('Enter a valid 6-digit pincode'); return; }
    if (!name.trim() || !phone.trim()) { setError('Enter your name and phone number'); return; }
    if (blocked) { setError(coverage?.message || 'This vendor does not serve your location'); return; }
    for (const i of lines) {
      const p = choicesProblem(cfgOf(i), choices[i.id], i.title);
      if (p) { setError(p); return; }
    }

    setProcessing(true);
    try {
      const created: any = await api.bookStorefront(listing.id, {
        items: lines.map(i => {
          const cfg = cfgOf(i);
          if (!cfg.enabled) return { itemId: i.id, qty: cart[i.id] };
          const c = choices[i.id] ?? {};
          const sent: Record<string, string> = {};
          if (c.genre) sent.genre = c.genre;
          if (cfg.soundMode === 'CHOICE' && c.sound) sent.sound = c.sound;
          if (cfg.arrivalTime && c.arrivalTime) sent.arrivalTime = c.arrivalTime;
          if (cfg.songRequests && c.songRequests?.trim()) sent.songRequests = c.songRequests.trim();
          return { itemId: i.id, qty: cart[i.id], choices: sent };
        }),
        startDate,
        endDate: multiDay ? (endDate || startDate) : undefined,
        occasion: occasion || (isTent ? functions[0] : undefined) || undefined,
        functions: isTent ? functions : undefined,
        site: isTent ? Object.fromEntries(Object.entries({
          siteType, groundType, power,
          areaSqft: areaSqft ? Number(areaSqft) : '', guests: guests ? Number(guests) : '',
        }).filter(([, v]) => v !== '')) as Record<string, string | number> : undefined,
        job: siteVisit ? {
          propertyType: propertyType || undefined,
          bhk: bhk ? Number(bhk) : undefined,
          workTypes: workTypes.length ? workTypes : undefined,
        } : undefined,
        eventTime,
        venueAddress: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim() || undefined,
        // The vendor gets an exact map pin for delivery day.
        notes: [notes.trim(), pin.lat ? `Map pin: https://maps.google.com/?q=${pin.lat.toFixed(6)},${pin.lng.toFixed(6)}` : '']
          .filter(Boolean).join('\n') || undefined,
      }, token());

      if (requestFirst || created.status === 'INQUIRY') {
        // No payment yet — the vendor accepts first, then the customer gets a payment link.
        clearCart(listing.id);
        router.push(`/cooks/my-bookings/${created.id}`);
        return;
      }

      // Server-priced advance is authoritative.
      const advance = created.advanceAmountPaise;
      const order = await api.createPaymentOrder(created.id, advance, token());
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay'));
          document.body.appendChild(s);
        });
      }
      const rzp = new (window as any).Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: 'INR',
        name: listing.businessName,
        description: `Booking ${created.bookingRef} · 10% advance${created.depositPaise ? ' + refundable deposit' : ''}`,
        order_id: order.razorpayOrderId,
        handler: async (resp: any) => {
          try {
            await api.markEventAdvancePaid(created.id, token(), resp.razorpay_order_id, resp.razorpay_payment_id);
            clearCart(listing.id);
            router.push(`/cooks/my-bookings/${created.id}`);
          } catch (e: any) {
            setError(e?.message || 'Payment succeeded but we could not update the booking — contact support with ref ' + created.bookingRef);
            setProcessing(false);
          }
        },
        prefill: { name, contact: phone, email },
        theme: { color: '#f97316' },
        modal: {
          ondismiss: () => {
            setError(`Booking ${created.bookingRef} is saved but unpaid. Pay the advance from My bookings to confirm it.`);
            setProcessing(false);
          },
        },
      });
      rzp.on('payment.failed', (r: any) => { setError(r.error?.description || 'Payment failed'); setProcessing(false); });
      rzp.open();
    } catch (e: any) {
      setError(e?.message || 'Could not place the booking');
      setProcessing(false);
    }
  }

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-gray-500">Loading…</div>;
  if (!listing) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Vendor not found</h1>
        <Link href="/services" className="text-orange-500 hover:underline">← Back to services</Link>
      </div>
    );
  }

  const covStyle: Record<string, string> = {
    SERVED: 'bg-green-50 border-green-200 text-green-800',
    ON_REQUEST: 'bg-amber-50 border-amber-200 text-amber-800',
    NOT_SERVED: 'bg-red-50 border-red-200 text-red-700',
    NEED_LOCATION: 'bg-gray-50 border-gray-200 text-gray-700',
  };
  const input = 'mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm';

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link href={`/services/storefront/${listing.vendorSlug}`} className="text-sm text-orange-600 hover:underline">← {listing.businessName}</Link>
      <h1 className="text-2xl font-bold text-gray-900 mt-2 mb-6">{quoteOnly ? `Request a quote from ${listing.businessName}` : `Book ${listing.businessName}`}</h1>

      {listing.status !== 'VERIFIED' && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This vendor isn&apos;t taking bookings right now.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Form */}
        <div className="lg:col-span-3 space-y-5">
          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">{isRental ? 'Rental dates' : isTent ? 'Tent dates' : siteVisit ? 'When can they visit?' : 'Date & time'}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-gray-700">{isRental ? 'Delivery date' : isTent ? 'Setup date' : siteVisit ? 'Preferred visit date' : 'Date'} *</span>
                <input type="date" min={minDate} value={startDate} onChange={e => setStartDate(e.target.value)} className={input} />
              </label>
              {multiDay ? (
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">{isTent ? 'Removal date' : 'Pickup date'}</span>
                  <input type="date" min={startDate || minDate} value={endDate} onChange={e => setEndDate(e.target.value)} className={input} />
                </label>
              ) : (
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">{siteVisit ? 'Preferred time' : 'Time'}</span>
                  <input type="time" value={eventTime} onChange={e => setEventTime(e.target.value)} className={input} />
                </label>
              )}
            </div>
            {leadHours > 0 && <p className="text-xs text-gray-500">Needs {leadHours}h notice, so the earliest date is {minDate}.</p>}
            {isTent && (
              <p className="text-xs text-gray-500">
                From the day the tent goes up to the day it comes down. The package covers {tentIncluded} day{tentIncluded > 1 ? 's' : ''}
                {listing.tentHouse?.extraDayRupees ? `; each extra day is ₹${listing.tentHouse.extraDayRupees.toLocaleString('en-IN')}` : ''}.
              </p>
            )}
            {siteVisit ? (
              <p className="text-xs text-gray-500">
                {listing.businessName} confirms the visit day and time with you. They measure on site, then send you the final price.
              </p>
            ) : (
              <label className="block max-w-xs">
                <span className="text-sm font-medium text-gray-700">Occasion</span>
                <select value={occasion} onChange={e => setOccasion(e.target.value)} className={input}>
                  <option value="">{isTent ? 'Same as the first function' : 'Choose (optional)'}</option>
                  {BOOKING_OCCASIONS.map(o => <option key={o.key} value={o.key}>{o.icon} {o.label}</option>)}
                </select>
              </label>
            )}
          </section>

          {siteVisit && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
              <h2 className="font-semibold text-gray-900">📏 About the job</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Property</span>
                  <select value={propertyType} onChange={e => setPropertyType(e.target.value)} className={input}>
                    <option value="">Choose (optional)</option>
                    {PROPERTY_TYPES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Size</span>
                  <select value={bhk} onChange={e => setBhk(e.target.value)} className={input}>
                    <option value="">Choose (optional)</option>
                    <option value="0">1 RK / studio</option>
                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} BHK{n === 5 ? '+' : ''}</option>)}
                  </select>
                </label>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">What needs doing</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(WORK_CHIPS[listing.serviceType] ?? []).map(w => {
                    const on = workTypes.includes(w);
                    return (
                      <button key={w} type="button"
                        onClick={() => setWorkTypes(on ? workTypes.filter(x => x !== w) : [...workTypes, w])}
                        className={`px-3 py-1.5 rounded-full border text-sm ${on ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-300 text-gray-600 hover:border-orange-300'}`}>
                        {w}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Describe the work *</span>
                <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} className={input}
                  placeholder={listing.serviceType === 'CARPENTER'
                    ? 'e.g. Two 7-ft sliding wardrobes in bedroom 2, laminate finish. Also fix a loose kitchen cabinet door.'
                    : 'e.g. New 3BHK, need modular kitchen, wardrobes in 3 bedrooms and a TV wall. Budget around ₹6 lakh.'} />
              </label>
            </section>
          )}

          {quoteOnly && !siteVisit && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <label className="block">
                <span className="font-semibold text-gray-900">What do you need? *</span>
                <textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} className={input}
                  placeholder={listing.serviceType === 'PANDIT'
                    ? 'e.g. Griha pravesh puja at our new flat, about 20 guests. Please bring the samagri. We prefer Hindi or Telugu.'
                    : 'e.g. The function, number of guests, size of the place, and anything you want included.'} />
              </label>
            </section>
          )}

          {isTent && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
              <h2 className="font-semibold text-gray-900">⛺ About your function</h2>
              <div>
                <span className="text-sm font-medium text-gray-700">The tent is for *</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TENT_FUNCTIONS.map(f => {
                    const on = functions.includes(f.key);
                    return (
                      <button key={f.key} type="button"
                        onClick={() => setFunctions(on ? functions.filter(x => x !== f.key) : [...functions, f.key])}
                        className={`px-3 py-1.5 rounded-full border text-sm ${on ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-300 text-gray-600 hover:border-orange-300'}`}>
                        {f.icon} {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Where does the tent go? *</span>
                  <select value={siteType} onChange={e => setSiteType(e.target.value)} className={input}>
                    <option value="">Choose</option>
                    {SITE_TYPES.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Ground</span>
                  <select value={groundType} onChange={e => setGroundType(e.target.value)} className={input}>
                    <option value="">Not sure</option>
                    {GROUND_TYPES.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Approx. area (sq ft)</span>
                  <input inputMode="numeric" value={areaSqft} onChange={e => setAreaSqft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={input} placeholder="e.g. 3000 (60 × 50 ft)" />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700">Guests</span>
                  <input inputMode="numeric" value={guests} onChange={e => setGuests(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    className={input} placeholder="e.g. 300" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-gray-700">Power</span>
                  <select value={power} onChange={e => setPower(e.target.value)} className={input}>
                    <option value="">Choose (optional)</option>
                    {POWER_OPTIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </label>
              </div>
              <p className="text-xs text-gray-500">These help the tent house confirm the right size and price before you pay anything.</p>
            </section>
          )}

          {lines.filter(i => cfgOf(i).enabled).map(i => (
            <ItemChoicesCard key={i.id} item={i} cfg={cfgOf(i)} value={choices[i.id] ?? {}} eventTime={eventTime}
              onChange={patch => setChoice(i.id, patch)} />
          ))}

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">{isRental ? 'Delivery address' : siteVisit ? 'Site address' : 'Venue'}</h2>
            <div>
              <span className="text-sm font-medium text-gray-700">Search your location</span>
              <p className="text-xs text-gray-500 mb-2">Search an area or landmark, tap 📍 for your current location, or drag the pin.</p>
              <MapLocationPicker lat={pin.lat} lng={pin.lng} onLocationChange={onMapPick} className="h-72" />
            </div>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Address *</span>
              <textarea rows={2} value={address}
                onChange={e => { setAddress(e.target.value); setAddressFromMap(false); }}
                className={input} placeholder="House / flat no., floor, building, street" />
              {addressFromMap && <span className="text-xs text-gray-500">Filled from the map. Add your house / flat number.</span>}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Pincode *</span>
                <input inputMode="numeric" maxLength={6} value={pincode}
                  onChange={e => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} className={input} placeholder="560087" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-gray-700">City</span>
                <input value={city} onChange={e => setCity(e.target.value)} className={input} />
              </label>
            </div>
            {coverage && (
              <div className={`rounded-xl border px-3 py-2 text-sm ${covStyle[coverage.status]}`}>{coverage.message}</div>
            )}
          </section>

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Your details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Name *</span>
                <input value={name} onChange={e => setName(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Phone *</span>
                <input inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} className={input} />
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Email</span>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={input} />
            </label>
            {!siteVisit && !quoteOnly && (
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Notes for the vendor</span>
                <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className={input} placeholder="Gate code, preferred delivery slot, …" />
              </label>
            )}
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-2">
          <div className="bg-white border border-gray-200 rounded-2xl p-5 lg:sticky lg:top-24 space-y-4">
            <h2 className="font-semibold text-gray-900">{quoteOnly ? 'Your request' : 'Your booking'}</h2>
            {quoteOnly ? (
              <p className="text-sm text-gray-600">{listing.businessName} will read what you need and send you a price.</p>
            ) : lines.length === 0 ? (
              <p className="text-sm text-gray-500">
                Your cart is empty. <Link href={`/services/storefront/${listing.vendorSlug}`} className="text-orange-600 underline">Add items</Link>
              </p>
            ) : (
              <ul className="space-y-3">
                {lines.map(i => (
                  <li key={i.id} className="flex items-center gap-3">
                    {i.heroPhotoUrl && <img src={i.heroPhotoUrl} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{i.title}</p>
                      <p className="text-xs text-gray-500">
                        {rupees(i.basePricePaise)}{isRental ? '/day' : ''}{perSuffix(unitOf(i))}
                        {isMeasured(unitOf(i)) && <> · ≈ {rupees(i.basePricePaise * cart[i.id])}</>}
                      </p>
                      {choicesAddonPaise(cfgOf(i), choices[i.id]) > 0 && (
                        <p className="text-xs text-orange-700">+ {rupees(choicesAddonPaise(cfgOf(i), choices[i.id]))} sound equipment</p>
                      )}
                      {choices[i.id]?.genre && <p className="text-[11px] text-gray-500 truncate">🎵 {choices[i.id]!.genre}</p>}
                    </div>
                    {isMeasured(unitOf(i)) ? (
                      <div className="flex items-center gap-1 text-xs text-gray-600 shrink-0">
                        <SizeInput value={cart[i.id]} unit={unitOf(i)} onChange={n => setQty(i.id, n)}
                          label={`Approximate size for ${i.title}`} className="w-16" />
                        <span>{qtyLabel(cart[i.id], unitOf(i)).replace(/^[\d,]+ /, '')}</span>
                        <button onClick={() => setQty(i.id, 0)} aria-label={`Remove ${i.title}`} className="ml-1 text-gray-400 hover:text-gray-700">✕</button>
                      </div>
                    ) : (
                    <div className="flex items-center rounded-lg border border-gray-300">
                      <button onClick={() => setQty(i.id, cart[i.id] - 1)} className="px-2 py-0.5 text-gray-700" aria-label="Decrease">−</button>
                      <span className="px-2 text-sm">{cart[i.id]}</span>
                      <button onClick={() => setQty(i.id, cart[i.id] + 1)} className="px-2 py-0.5 text-gray-700" aria-label="Increase">+</button>
                    </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-gray-100 pt-3 space-y-1 text-sm">
              {isRental && <div className="flex justify-between text-gray-600"><span>Rental days</span><span>{days}</span></div>}
              {isTent && tentDays > 0 && <div className="flex justify-between text-gray-600"><span>Tent days</span><span>{tentDays}</span></div>}
              {tentExtraPaise > 0 && (
                <div className="flex justify-between text-gray-600"><span>{tentExtraDays} extra day{tentExtraDays > 1 ? 's' : ''}</span><span>{rupees(tentExtraPaise)}</span></div>
              )}
              {quoteOnly ? (
                <>
                  <div className="flex justify-between text-green-700"><span>Pay now</span><span>₹0</span></div>
                  <p className="text-gray-500 text-xs">You pay a 10% advance only if you accept their price.</p>
                </>
              ) : requestFirst ? (
                <>
                  <div className="flex justify-between font-semibold text-gray-900">
                    <span>{siteVisit ? (anyMeasured ? 'Rough estimate' : 'Starting from') : 'Estimated total'}</span><span>{rupees(totalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-green-700"><span>Pay now</span><span>₹0</span></div>
                  {siteVisit ? (
                    <div className="text-gray-500 text-xs">
                      {anyMeasured && 'Rate × your approximate size. '}
                      Final price after the site visit. You pay a 10% advance only if you accept it.
                    </div>
                  ) : (
                    <div className="flex justify-between text-gray-500 text-xs"><span>10% advance after the vendor accepts</span><span>~{rupees(rentalAdvancePaise)}</span></div>
                  )}
                  {depositPaise > 0 && (
                    <div className="flex justify-between text-gray-500 text-xs"><span>+ refundable deposit, paid with the advance</span><span>{rupees(depositPaise)}</span></div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-between font-semibold text-gray-900"><span>Total</span><span>{rupees(totalPaise)}</span></div>
                  {depositPaise > 0 ? (
                    <>
                      <div className="flex justify-between text-gray-600"><span>10% advance</span><span>{rupees(rentalAdvancePaise)}</span></div>
                      <div className="flex justify-between text-gray-600"><span>Refundable deposit</span><span>{rupees(depositPaise)}</span></div>
                      <div className="flex justify-between text-orange-700 font-medium"><span>Pay now</span><span>{rupees(advancePaise)}</span></div>
                    </>
                  ) : (
                    <div className="flex justify-between text-orange-700"><span>Pay now (10% advance)</span><span>{rupees(advancePaise)}</span></div>
                  )}
                  <div className="flex justify-between text-gray-500 text-xs"><span>Balance to the vendor later</span><span>{rupees(totalPaise - rentalAdvancePaise)}</span></div>
                </>
              )}
            </div>

            {depositPaise > 0 && (
              <p className="rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-[11px] text-emerald-800 leading-relaxed">
                The {rupees(depositPaise)} deposit is held by BhramanKaro, not the vendor. It comes back to your payment method once
                the vendor confirms the items were returned, less anything they keep for damage (they must give a reason).
                If they don&apos;t respond within 3 days of the rental ending, it&apos;s refunded in full.
              </p>
            )}

            <p className="text-[11px] text-gray-500 leading-relaxed">
              Cancel within 12 hours of booking (6 hours for cakes), or before the vendor accepts, and you get everything back.
              After that the advance is not refundable. If the vendor cancels, you get everything back.
            </p>

            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

            <button onClick={submit} disabled={processing || (lines.length === 0 && !quoteOnly) || listing.status !== 'VERIFIED' || blocked}
              className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold">
              {processing ? 'Processing…' : (siteVisit || quoteOnly) && requestFirst ? 'Send request (free)' : requestFirst ? 'Send booking request' : `Pay ${rupees(advancePaise)} & book`}
            </button>
            {siteVisit && requestFirst ? (
              <p className="text-[11px] text-gray-500 leading-relaxed">
                {listing.businessName} will fix a visit time with you, measure, and send the final price. You&apos;ll see it
                in My bookings (and by email and SMS) and pay the 10% advance only if you accept. Nothing is charged now.
              </p>
            ) : quoteOnly ? (
              <p className="text-[11px] text-gray-500 leading-relaxed">
                When {listing.businessName} sends a price, you&apos;ll see it in My bookings with a link to pay the advance.
                Nothing is charged now.
              </p>
            ) : requestFirst ? (
              <p className="text-[11px] text-gray-500 leading-relaxed">
                {listing.businessName} reviews your request and confirms the final price. You&apos;ll get a link
                (email, SMS and My bookings) to pay the advance once they accept. Nothing is charged now.
              </p>
            ) : (
              <p className="text-[11px] text-gray-500 leading-relaxed">
                {listing.businessName} confirms your booking after payment. If they can&apos;t take it,
                BhramanKaro finds you another partner or refunds your advance.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
