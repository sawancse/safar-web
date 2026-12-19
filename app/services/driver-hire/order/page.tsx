'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import DateField from '@/components/DateField';
import MapLocationPicker from '@/components/MapLocationPicker';
import PhoneInput from '@/components/PhoneInput';
import { api } from '@/lib/api';
import { isValidPhone } from '@/lib/phone';
import { formatPaise } from '@/lib/utils';
import {
  MODES, CAR_TYPES, TRANSMISSIONS, USE_CASES, PICKUP_SLOTS, LOCAL_HOURS, MAX_DRIVERS, OUTSTATION_MAX_DAYS,
  LOCAL_EXTRA_HOUR_PAISE, formatSlot, computeDriverPrice, isNightShift,
  DriverMode, CarType, Transmission,
} from '../catalog';

type Step = 'design' | 'summary';

function DriverHireOrderPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = (searchParams.get('mode') as DriverMode | null) ?? 'local';

  const [step, setStep] = useState<Step>('design');
  const [mode, setMode] = useState<DriverMode>(MODES[initialMode] ? initialMode : 'local');
  const spec = MODES[mode];

  const [count, setCount] = useState(1);
  const [hours, setHours] = useState(4);
  const [days, setDays] = useState(1);
  const [destination, setDestination] = useState('');
  const [carType, setCarType] = useState<CarType>('SEDAN');
  const [transmission, setTransmission] = useState<Transmission>('MANUAL');
  const [carModel, setCarModel] = useState('');
  const [useCase, setUseCase] = useState(initialMode === 'outstation' ? 'ROAD_TRIP' : 'CITY_ERRANDS');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');

  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    api.getMyProfile(token).then((p: any) => {
      if (p?.name)    setCustomerName(prev  => prev || p.name);
      if (p?.phone)   setCustomerPhone(prev => prev || p.phone);
      if (p?.email)   setCustomerEmail(prev => prev || p.email);
      if (p?.address) setAddress(prev       => prev || p.address);
    }).catch(() => { /* anonymous browse */ });
  }, []);

  function switchMode(m: DriverMode) {
    setMode(m);
    if (m === 'outstation' && useCase === 'CITY_ERRANDS') setUseCase('ROAD_TRIP');
    if (m === 'local' && useCase === 'ROAD_TRIP') setUseCase('CITY_ERRANDS');
  }

  function handleMapPick(loc: { lat: number; lng: number; address?: string; city?: string; pincode?: string }) {
    setLat(loc.lat); setLng(loc.lng);
    if (loc.address) setAddress(loc.address);
    if (loc.city)    setCity(loc.city);
    if (loc.pincode) setPincode(loc.pincode);
  }

  const quote = useMemo(
    () => computeDriverPrice({ mode, count, hours, days, carType, slot }),
    [mode, count, hours, days, carType, slot],
  );
  const night = mode === 'local' && !!slot && isNightShift(slot, hours);
  const useCaseObj = USE_CASES.find(u => u.key === useCase);
  const carObj = CAR_TYPES.find(c => c.key === carType);
  const tripLine = mode === 'local'
    ? `${hours} hours in the city`
    : `${days} day${days > 1 ? 's' : ''} to ${destination || '…'}`;

  const canProceed = !!quote && !!date && !!slot && (mode === 'local' || destination.trim().length > 1);
  const canPay = canProceed && !!address.trim() && !!city.trim() && !!pincode.trim()
    && !!customerName.trim() && isValidPhone(customerPhone) && agreeTerms;

  async function handlePay() {
    if (!quote) return;
    const token = localStorage.getItem('access_token') || '';
    if (!token) {
      router.push(`/auth?redirect=${encodeURIComponent(`/services/driver-hire/order?mode=${mode}`)}`);
      return;
    }
    setError('');
    setProcessing(true);
    try {
      // The server recomputes the price from these fields and replaces `breakdown`.
      const menuDescription = JSON.stringify({
        type: 'DRIVER_HIRE',
        mode: spec.apiMode,
        modeLabel: spec.label,
        count,
        ...(mode === 'local' ? { hours } : { days, destination: destination.trim() }),
        carType,
        carTypeLabel: carObj?.label,
        transmission,
        carModel: carModel.trim() || undefined,
        useCase,
        useCaseLabel: useCaseObj?.label,
        pickupSlot: slot,
        breakdown: quote,
      });
      const created: any = await api.createEventBooking({
        eventType: useCase,
        eventDate: date,
        eventTime: slot,
        durationHours: mode === 'local' ? hours : days * 12,
        guestCount: count,
        venueAddress: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        menuDescription,
        customerName,
        customerPhone,
        customerEmail,
        decorationRequired: false,
        cakeRequired: false,
        specialRequests: notes,
      } as any, token);

      // Charge what the server priced, not the browser estimate.
      const advance: number = created?.advanceAmountPaise ?? quote.advance;
      const order = await api.createPaymentOrder(created.id, advance, token);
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
        name: 'BhramanKaro Drivers',
        description: `${count} driver${count > 1 ? 's' : ''} · ${tripLine}`,
        order_id: order.razorpayOrderId,
        handler: async (resp: any) => {
          try {
            await api.markEventAdvancePaid(created.id, localStorage.getItem('access_token') || token, resp.razorpay_order_id, resp.razorpay_payment_id);
            router.push(`/cooks/my-bookings/${created.id}`);
          } catch (e: any) {
            setError(e?.message || 'Payment succeeded but status update failed. Contact support.');
            setProcessing(false);
          }
        },
        prefill: { name: customerName, contact: customerPhone, email: customerEmail },
        theme: { color: '#4f46e5' },
        modal: { ondismiss: () => setProcessing(false) },
      });
      rzp.on('payment.failed', (r: any) => {
        setError(r.error?.description || 'Payment failed');
        setProcessing(false);
      });
      rzp.open();
    } catch (e: any) {
      setError(e?.message || 'Failed to place the booking');
      setProcessing(false);
    }
  }

  const btn = (active: boolean) =>
    `py-2.5 rounded-lg border text-sm font-medium transition ${active ? 'bg-indigo-600 text-white border-transparent' : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'}`;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => step === 'summary' ? setStep('design') : router.push(`/services/driver-hire?mode=${mode}`)}
                  className="text-gray-500 hover:text-gray-800 flex items-center gap-1 text-sm">
            ← {step === 'summary' ? 'Edit trip' : 'Back'}
          </button>
          <h1 className="font-bold text-gray-900">{step === 'design' ? 'Hire a driver' : 'Summary'}</h1>
          <span className="w-16" />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 pb-28">
        {step === 'design' && (
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6">
            <div className="bg-white rounded-xl border p-5 space-y-5">
              {/* Trip type */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">Trip type</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(MODES).map(m => (
                    <button key={m.key} type="button" onClick={() => switchMode(m.key)}
                            className={`rounded-xl border p-3 text-left transition ${mode === m.key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}>
                      <span className="text-xl">{m.icon}</span>
                      <p className="text-sm font-semibold text-gray-900 mt-1">{m.label}</p>
                      <p className="text-[11px] text-gray-500">{m.priceLine}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Hours or days */}
              {mode === 'local' ? (
                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">How many hours?</label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {LOCAL_HOURS.map(h => (
                      <button key={h} type="button" onClick={() => setHours(h)} className={btn(hours === h)}>{h} hrs</button>
                    ))}
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1.5">
                    First 4 hours ₹599 per driver, then {formatPaise(LOCAL_EXTRA_HOUR_PAISE)} an hour.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-1.5">Destination city</label>
                    <input value={destination} onChange={e => setDestination(e.target.value)} maxLength={100}
                           placeholder="e.g. Mysuru, Lonavala, Agra"
                           className="w-full border rounded-lg px-3 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">How many days?</label>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => setDays(d => Math.max(1, d - 1))} disabled={days <= 1}
                              className="w-11 h-11 rounded-lg border bg-gray-50 disabled:opacity-30 text-xl font-bold text-gray-700">−</button>
                      <div className="flex-1 text-center">
                        <div className="text-3xl font-bold text-gray-900">{days}</div>
                        <p className="text-[10px] text-gray-400">day{days > 1 ? 's' : ''} · {days - 1} night{days - 1 === 1 ? '' : 's'} away</p>
                      </div>
                      <button type="button" onClick={() => setDays(d => Math.min(OUTSTATION_MAX_DAYS, d + 1))} disabled={days >= OUTSTATION_MAX_DAYS}
                              className="w-11 h-11 rounded-lg bg-indigo-600 disabled:opacity-30 text-white text-xl font-bold">+</button>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1.5">Count the return day. Up to 12 driving hours a day.</p>
                  </div>
                </>
              )}

              {/* Car */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">Your car</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CAR_TYPES.map(c => (
                    <button key={c.key} type="button" onClick={() => setCarType(c.key)}
                            className={`rounded-lg border px-2 py-2 text-left transition ${carType === c.key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}>
                      <p className="text-sm font-semibold text-gray-900">{c.label}</p>
                      <p className="text-[10px] text-gray-500">{c.hint}</p>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {TRANSMISSIONS.map(t => (
                    <button key={t.key} type="button" onClick={() => setTransmission(t.key)} className={btn(transmission === t.key)}>{t.label}</button>
                  ))}
                </div>
                <input value={carModel} onChange={e => setCarModel(e.target.value)} maxLength={60}
                       placeholder="Car model (optional), e.g. Honda City 2021"
                       className="w-full mt-2 border rounded-lg px-3 py-2 text-sm" />
              </div>

              {/* Drivers */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">Number of drivers</label>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setCount(c => Math.max(1, c - 1))} disabled={count <= 1}
                          className="w-10 h-10 rounded-lg border bg-gray-50 disabled:opacity-30 text-lg font-bold text-gray-700">−</button>
                  <span className="text-2xl font-bold text-gray-900 w-8 text-center">{count}</span>
                  <button type="button" onClick={() => setCount(c => Math.min(MAX_DRIVERS, c + 1))} disabled={count >= MAX_DRIVERS}
                          className="w-10 h-10 rounded-lg bg-indigo-600 disabled:opacity-30 text-white text-lg font-bold">+</button>
                  <span className="text-xs text-gray-500">One per car. More for a wedding convoy.</span>
                </div>
              </div>

              {/* Purpose */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-1.5">What is it for?</label>
                <select value={useCase} onChange={e => setUseCase(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2.5 text-sm bg-white">
                  {USE_CASES.map(u => <option key={u.key} value={u.key}>{u.icon} {u.label}</option>)}
                </select>
              </div>

              {/* Date + pickup time */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-1.5">{mode === 'local' ? 'Date' : 'Start date'}</label>
                <DateField required value={date} onChange={e => setDate(e.target.value)}
                           min={new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                           className="w-full border rounded-lg px-3 py-2.5 text-sm bg-gray-900 text-white" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">Pickup time</label>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 gap-2">
                  {PICKUP_SLOTS.map(s => (
                    <button key={s} type="button" onClick={() => setSlot(s)} className={`py-2 rounded-lg border text-xs font-medium transition ${slot === s ? 'bg-indigo-600 text-white border-transparent' : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'}`}>
                      {formatSlot(s)}
                    </button>
                  ))}
                </div>
                {night && <p className="text-[11px] text-amber-700 mt-1.5">This shift runs before 6 am or past 10 pm: + ₹200 night charge per driver.</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-1.5">Notes for the driver (optional)</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={500}
                          placeholder={mode === 'local' ? 'Stops, flight number, language preference' : 'Route, stops on the way, where the driver will stay'}
                          className="w-full border rounded-lg px-3 py-2 text-sm resize-none" />
              </div>
            </div>

            {/* Preview */}
            <div className="bg-white rounded-xl border p-5 lg:sticky lg:top-20 lg:self-start">
              <h3 className="font-semibold text-gray-900 mb-3">Your trip</h3>
              <div className="space-y-1.5 text-sm">
                <Row label="Trip" value={tripLine} />
                <Row label="Drivers" value={String(count)} />
                <Row label="Car" value={`${carObj?.label ?? ''} · ${transmission === 'AUTOMATIC' ? 'Automatic' : 'Manual'}`} />
                <Row label="For" value={useCaseObj ? `${useCaseObj.icon} ${useCaseObj.label}` : '—'} />
                <Row label="Date" value={date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'long' }) : '—'} />
                <Row label="Pickup" value={slot ? formatSlot(slot) : '—'} />
              </div>
              {quote && (
                <div className="mt-4 pt-4 border-t text-sm">
                  <div className="flex justify-between font-bold text-gray-900">
                    <span>Total (incl. GST)</span>
                    <span>{formatPaise(quote.total)}</span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">Fuel, tolls and parking are paid by you directly.</p>
                </div>
              )}
              <button disabled={!canProceed} onClick={() => setStep('summary')}
                      className="w-full mt-5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl py-3 text-sm font-semibold transition">
                View total bill →
              </button>
            </div>
          </div>
        )}

        {step === 'summary' && quote && (
          <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6">
            <div className="space-y-4">
              <div className="bg-white rounded-xl border p-5 space-y-3 text-sm">
                <p className="text-gray-900">
                  🚗 <strong>{count} driver{count > 1 ? 's' : ''}</strong> for your {carObj?.label.toLowerCase()} ({transmission.toLowerCase()}), <strong>{tripLine}</strong>
                </p>
                <p className="text-gray-900">
                  🗓️ Pickup at <strong>{formatSlot(slot)}</strong>, {new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })}
                  <button onClick={() => setStep('design')} className="text-indigo-600 text-xs ml-2">✏ Edit</button>
                </p>
              </div>

              <div className="bg-white rounded-xl border p-5 space-y-3">
                <h3 className="font-semibold text-gray-900">Pickup address</h3>
                <MapLocationPicker lat={lat} lng={lng} onLocationChange={handleMapPick}
                                   className="h-56 w-full rounded-xl overflow-hidden border" />
                <textarea required value={address} onChange={e => setAddress(e.target.value)} rows={2}
                          placeholder="Flat, building, street, area (where the car is parked)"
                          className="w-full border rounded-lg px-3 py-2 text-sm resize-none" />
                <div className="grid grid-cols-2 gap-3">
                  <input value={city} onChange={e => setCity(e.target.value)} placeholder="City *" className="border rounded-lg px-3 py-2 text-sm" />
                  <input value={pincode} onChange={e => setPincode(e.target.value)} placeholder="Pincode *" maxLength={6} className="border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="bg-white rounded-xl border p-5 space-y-3">
                <h3 className="font-semibold text-gray-900">Your details</h3>
                <div className="grid grid-cols-2 gap-3">
                  <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Your name *" className="border rounded-lg px-3 py-2 text-sm" />
                  <PhoneInput value={customerPhone} onChange={setCustomerPhone} />
                </div>
                <input type="email" value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} placeholder="Email (optional)" className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="bg-white rounded-xl border p-5 lg:sticky lg:top-20 lg:self-start">
              <h3 className="font-semibold text-gray-900 mb-3">Payment summary</h3>
              <div className="space-y-2 text-sm">
                <Line label={`Driver fee (${count} × ${mode === 'local' ? `${hours} hrs` : `${days} day${days > 1 ? 's' : ''}`})`} value={quote.driverFee} />
                {quote.luxurySurcharge > 0 && <Line label="Luxury car (+25%)" value={quote.luxurySurcharge} />}
                {quote.nightCharges > 0 && <Line label={mode === 'local' ? 'Night charge' : `Night allowance (${days - 1} night${days - 1 > 1 ? 's' : ''})`} value={quote.nightCharges} />}
                <Line label="GST 18%" value={quote.gst} muted />
                <div className="flex justify-between bg-indigo-50 -mx-5 px-5 py-2 mt-2 font-bold text-gray-900">
                  <span>Total</span><span>{formatPaise(quote.total)}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-gray-700">Pay now (60%)</span>
                  <span className="font-bold text-indigo-600">{formatPaise(quote.advance)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Balance on the day</span>
                  <span className="text-gray-700">{formatPaise(quote.balance)}</span>
                </div>
              </div>

              <label className="flex items-start gap-2 mt-4 pt-4 border-t cursor-pointer">
                <input type="checkbox" checked={agreeTerms} onChange={e => setAgreeTerms(e.target.checked)} className="mt-0.5 w-4 h-4" />
                <span className="text-[11px] text-gray-600 leading-snug">
                  I&apos;ll pay fuel, tolls and parking directly. The car is mine and insured. Extra hours are billed at ₹125/hr per driver.
                  The 60% advance is refundable only within 12 hours of booking. I agree to the <Link href="/terms" className="text-indigo-600 hover:underline">T&amp;C</Link>.
                </span>
              </label>

              {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

              <button disabled={!canPay || processing} onClick={handlePay}
                      className="w-full mt-4 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white rounded-xl py-3 text-sm font-bold transition shadow-md shadow-amber-500/30">
                {processing ? 'Processing…' : `Pay 60% advance (${formatPaise(quote.advance)})`}
              </button>
              <p className="text-[10px] text-gray-400 mt-2 text-center">
                Need help? Call <a href="tel:7367034295" className="text-indigo-600">7367034295</a>
              </p>
            </div>
          </div>
        )}
      </div>

      {step === 'design' && (
        <div className="fixed bottom-0 inset-x-0 bg-indigo-600 text-white text-center py-3 px-4 text-sm font-bold shadow-xl lg:hidden">
          {canProceed
            ? <button onClick={() => setStep('summary')} className="w-full">View total bill · {formatPaise(quote!.total)} →</button>
            : <span className="opacity-80">{mode === 'outstation' && !destination.trim() ? 'Enter the destination, date and pickup time' : 'Pick a date and pickup time'}</span>}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 font-medium text-right ml-3 truncate">{value}</span>
    </div>
  );
}

function Line({ label, value, muted }: { label: string; value: number; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${muted ? 'text-gray-500' : ''}`}>
      <span className={muted ? '' : 'text-gray-600'}>{label}</span>
      <span className={muted ? '' : 'font-medium'}>{formatPaise(value)}</span>
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it
export default function DriverHireOrderPage() {
  return (
    <Suspense fallback={null}>
      <DriverHireOrderPageContent />
    </Suspense>
  );
}
