'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import DateField from '@/components/DateField';
import MapLocationPicker from '@/components/MapLocationPicker';
import PhoneInput from '@/components/PhoneInput';
import { api } from '@/lib/api';
import { isValidPhone } from '@/lib/phone';
import { RateCard, estimateTrip, rupees, carRateLine, currentOffer, offerDates, offerFor, CAR_TYPE_OPTIONS } from '@/lib/driver-rates';
import { PICKUP_SLOTS, formatSlot } from '../../catalog';

type Service = 'DRIVER_ONLY' | 'WITH_CAR';
type Mode = 'LOCAL' | 'OUTSTATION';

const CUSTOMER_CAR_TYPES = [
  { value: 'HATCHBACK', label: 'Hatchback' }, { value: 'SEDAN', label: 'Sedan' },
  { value: 'SUV', label: 'SUV / MUV' }, { value: 'LUXURY', label: 'Luxury' },
];
const carTypeLabel = (v: string) => CAR_TYPE_OPTIONS.find(o => o.value === v)?.label ?? v;

/**
 * Book a trip with one driver partner, priced from their own rate card.
 * The customer sends a request with an estimate; the partner confirms or revises it,
 * then the customer pays the advance. The final bill uses the odometer.
 */
export default function DriverPartnerBookPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = String(params?.slug ?? '');

  const [listing, setListing] = useState<any>(null);
  const [loadError, setLoadError] = useState('');
  const card: RateCard | null = listing?.driverRates ?? null;

  const [service, setService] = useState<Service>('WITH_CAR');
  const [carId, setCarId] = useState('');
  const [mode, setMode] = useState<Mode>('LOCAL');
  const [hours, setHours] = useState(8);
  const [days, setDays] = useState(2);
  const [km, setKm] = useState('80');
  const [destination, setDestination] = useState('');
  const [myCarType, setMyCarType] = useState('SEDAN');
  const [myGearbox, setMyGearbox] = useState('MANUAL');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [agree, setAgree] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getServiceListingBySlug(slug).then((l: any) => {
      if (l?.serviceType !== 'DRIVER_HIRE') { setLoadError('This partner doesn\'t offer drivers.'); return; }
      setListing(l);
      const c: RateCard | null = l.driverRates;
      if (c?.cars?.length) { setService('WITH_CAR'); setCarId(c.cars[0].id); }
      else if (c?.driverOnly) setService('DRIVER_ONLY');
    }).catch(() => setLoadError('Partner not found.'));
    const token = localStorage.getItem('access_token');
    if (token) api.getMyProfile(token).then((p: any) => {
      if (p?.name) setName(v => v || p.name);
      if (p?.phone) setPhone(v => v || p.phone);
      if (p?.email) setEmail(v => v || p.email);
      if (p?.address) setAddress(v => v || p.address);
    }).catch(() => {});
  }, [slug]);

  const kmNum = Math.max(0, Math.round(Number(km) || 0));
  const quote = useMemo(() => {
    if (!card) return { est: null, err: '' };
    try {
      return { est: estimateTrip(card, { service, carId, mode, hours, days, km: kmNum, pickupSlot: slot }, offerFor(card, date)), err: '' };
    } catch (e: any) { return { est: null, err: e.message as string }; }
  }, [card, service, carId, mode, hours, days, kmNum, slot, date]);

  const ready = !!quote.est && !!date && !!slot && (mode === 'LOCAL' || destination.trim().length > 1)
    && !!address.trim() && !!city.trim() && !!name.trim() && isValidPhone(phone) && agree;

  async function send() {
    const token = localStorage.getItem('access_token') || '';
    if (!token) { router.push(`/auth?redirect=${encodeURIComponent(`/services/driver-hire/partner/${slug}`)}`); return; }
    setSending(true); setError('');
    try {
      const created = await api.bookDriverPartner(listing.id, {
        service, carId: service === 'WITH_CAR' ? carId : undefined, mode,
        hours: mode === 'LOCAL' ? hours : undefined, days: mode === 'OUTSTATION' ? days : undefined,
        estKm: kmNum, destination: mode === 'OUTSTATION' ? destination.trim() : undefined,
        customerCarType: service === 'DRIVER_ONLY' ? myCarType : undefined,
        customerTransmission: service === 'DRIVER_ONLY' ? myGearbox : undefined,
        date, pickupTime: slot, pickupAddress: address.trim(), city: city.trim(), pincode: pincode.trim(),
        customerName: name.trim(), customerPhone: phone, customerEmail: email.trim() || undefined, notes: notes.trim() || undefined,
      }, token);
      router.push(`/cooks/my-bookings/${created.id}`);
    } catch (e: any) {
      setError(e?.message || 'Could not send the request');
      setSending(false);
    }
  }

  if (loadError) return <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-600">{loadError} <Link href="/services/driver-hire" className="text-indigo-600 underline">Back to drivers</Link></div>;
  if (!listing) return <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;
  if (!card) return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center text-gray-600">
      {listing.businessName} hasn&apos;t published rates yet. <Link href="/services/driver-hire/order" className="text-indigo-600 underline">Book a BhramanKaro driver instead</Link>
    </div>
  );

  const pill = (on: boolean) => `rounded-lg border px-3 py-2 text-sm font-medium transition ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-700 hover:border-gray-300'}`;
  const car = card.cars.find(c => c.id === carId);
  const offer = currentOffer(card);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-4">
          <Link href={`/services/storefront/${slug}`} className="text-sm text-gray-500 hover:text-gray-800">← {listing.businessName}</Link>
          <h1 className="text-xl font-bold text-gray-900 mt-1">Get a quote from {listing.businessName}</h1>
          <p className="text-xs text-gray-500">Send a request with an estimate. The partner confirms or adjusts the price, then you pay the advance. The final bill uses the odometer.</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6">
        <div className="space-y-4">
          {/* What you need */}
          <section className="bg-white rounded-xl border p-5 space-y-4">
            {card.driverOnly && card.cars.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setService('WITH_CAR')} className={pill(service === 'WITH_CAR')}>🚘 Car with driver</button>
                <button type="button" onClick={() => setService('DRIVER_ONLY')} className={pill(service === 'DRIVER_ONLY')}>🔑 Driver for my car</button>
              </div>
            )}

            {service === 'WITH_CAR' ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-900">Choose a car</p>
                {card.cars.map(c => (
                  <button key={c.id} type="button" onClick={() => setCarId(c.id)}
                          className={`w-full text-left rounded-xl border p-3 flex gap-3 items-start ${carId === c.id ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    {c.photos?.[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.photos[0]} alt="" className="w-20 aspect-[4/3] rounded-lg object-cover bg-gray-100 shrink-0"
                        onError={e => { e.currentTarget.style.display = 'none'; }} />
                    )}
                    <span className="block min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{c.name} <span className="text-xs font-normal text-gray-500">· {carTypeLabel(c.carType)} · {c.seats} seats · {c.ac ? 'AC' : 'Non-AC'} · {c.fuelType.toLowerCase()}</span></span>
                    <span className="block text-[11px] text-gray-600 mt-0.5">{carRateLine(c)}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="text-xs font-medium text-gray-600">Your car</span>
                  <select value={myCarType} onChange={e => setMyCarType(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white">
                    {CUSTOMER_CAR_TYPES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select></label>
                <label className="block"><span className="text-xs font-medium text-gray-600">Gearbox</span>
                  <select value={myGearbox} onChange={e => setMyGearbox(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white">
                    <option value="MANUAL">Manual</option><option value="AUTOMATIC">Automatic</option>
                  </select></label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setMode('LOCAL'); if (kmNum > 300) setKm('80'); }} className={pill(mode === 'LOCAL')}>🏙️ In the city</button>
              <button type="button" onClick={() => { setMode('OUTSTATION'); if (kmNum < 100) setKm('300'); }} className={pill(mode === 'OUTSTATION')}>🛣️ Outstation</button>
            </div>

            {mode === 'LOCAL' ? (
              <div>
                <p className="text-xs font-medium text-gray-600 mb-1">Hours</p>
                <div className="grid grid-cols-6 gap-2">
                  {[4, 6, 8, 10, 12, 16].map(h => <button key={h} type="button" onClick={() => setHours(h)} className={pill(hours === h)}>{h}h</button>)}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="text-xs font-medium text-gray-600">Destination</span>
                  <input value={destination} onChange={e => setDestination(e.target.value)} maxLength={100} placeholder="e.g. Mysuru" className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" /></label>
                <label className="block"><span className="text-xs font-medium text-gray-600">Days (incl. return)</span>
                  <input type="number" min={1} max={15} value={days} onChange={e => setDays(Math.min(15, Math.max(1, Number(e.target.value) || 1)))} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" /></label>
              </div>
            )}

            {(service === 'WITH_CAR') && (
              <label className="block">
                <span className="text-xs font-medium text-gray-600">Approximate total km {mode === 'OUTSTATION' ? '(round trip)' : ''}</span>
                <input value={km} onChange={e => setKm(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" />
                <span className="text-[11px] text-gray-500">Only for the estimate. You pay for the km actually driven, from the odometer.</span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block"><span className="text-xs font-medium text-gray-600">{mode === 'LOCAL' ? 'Date' : 'Start date'}</span>
                <DateField value={date} onChange={e => setDate(e.target.value)} min={new Date(Date.now() + 864e5).toISOString().split('T')[0]}
                           className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" /></label>
              <label className="block"><span className="text-xs font-medium text-gray-600">Pickup time</span>
                <select value={slot} onChange={e => setSlot(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="">Choose</option>
                  {PICKUP_SLOTS.map(s => <option key={s} value={s}>{formatSlot(s)}</option>)}
                </select></label>
            </div>
          </section>

          <section className="bg-white rounded-xl border p-5 space-y-3">
            <h3 className="font-semibold text-gray-900">Pickup</h3>
            <MapLocationPicker lat={lat} lng={lng} onLocationChange={(loc: any) => {
              setLat(loc.lat); setLng(loc.lng);
              if (loc.address) setAddress(loc.address); if (loc.city) setCity(loc.city); if (loc.pincode) setPincode(loc.pincode);
            }} className="h-48 w-full rounded-xl overflow-hidden border" />
            <textarea value={address} onChange={e => setAddress(e.target.value)} rows={2} placeholder="Pickup address" className="w-full border rounded-lg px-3 py-2 text-sm resize-none" />
            <div className="grid grid-cols-2 gap-3">
              <input value={city} onChange={e => setCity(e.target.value)} placeholder="City *" className="border rounded-lg px-3 py-2 text-sm" />
              <input value={pincode} onChange={e => setPincode(e.target.value)} placeholder="Pincode" maxLength={6} className="border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name *" className="border rounded-lg px-3 py-2 text-sm" />
              <PhoneInput value={phone} onChange={setPhone} />
            </div>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email (optional)" className="w-full border rounded-lg px-3 py-2 text-sm" />
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={500} placeholder="Route, stops, luggage, language (optional)" className="w-full border rounded-lg px-3 py-2 text-sm resize-none" />
          </section>
        </div>

        {/* Estimate */}
        <aside className="bg-white rounded-xl border p-5 lg:sticky lg:top-20 lg:self-start">
          <h3 className="font-semibold text-gray-900">Estimate</h3>
          {service === 'WITH_CAR' && car && <p className="text-xs text-gray-500 mb-2">{car.name}</p>}
          {offer && !offerFor(card, date) && (
            <p className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg px-2 py-1.5 mt-2">
              <b>{offer.title}: {offer.percentOff}% off</b> trips starting {offerDates(offer)}. {date ? 'Your date is outside the offer.' : 'Choose your date to see it.'}
            </p>
          )}
          {quote.err && <p className="text-sm text-amber-700 mt-2">{quote.err}</p>}
          {quote.est && (
            <div className="text-sm space-y-1.5 mt-2">
              {quote.est.lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-3"><span className={l.paise < 0 ? 'text-green-700' : 'text-gray-600'}>{l.label}</span><span className={`font-medium shrink-0 ${l.paise < 0 ? 'text-green-700' : ''}`}>{rupees(l.paise)}</span></div>
              ))}
              <div className="flex justify-between text-gray-500"><span>GST {quote.est.gstPct}%</span><span>{rupees(quote.est.gst)}</span></div>
              <div className="flex justify-between font-bold text-gray-900 border-t pt-2 mt-2"><span>Estimated total</span><span>{rupees(quote.est.total)}</span></div>
              {quote.est.notes.map(n => <p key={n} className="text-[11px] text-gray-500">{n}</p>)}
              <p className="text-[11px] text-indigo-700 bg-indigo-50 rounded-lg px-2 py-1.5 mt-2">Pay now: ₹0. You pay the advance after {listing.businessName} confirms.</p>
            </div>
          )}
          {card.terms && <p className="text-[11px] text-gray-500 mt-3 whitespace-pre-line border-t pt-2">{card.terms}</p>}

          <label className="flex items-start gap-2 mt-4 pt-4 border-t cursor-pointer">
            <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-0.5 w-4 h-4" />
            <span className="text-[11px] text-gray-600 leading-snug">
              I understand the final bill is based on the km and time actually used, plus tolls, parking and permits at actuals. I agree to the <Link href="/terms" className="text-indigo-600 hover:underline">T&amp;C</Link>.
            </span>
          </label>
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
          <button disabled={!ready || sending} onClick={send}
                  className="w-full mt-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl py-3 text-sm font-bold">
            {sending ? 'Sending…' : 'Send booking request'}
          </button>
        </aside>
      </div>
    </div>
  );
}
