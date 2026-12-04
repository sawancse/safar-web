'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  CAR_TYPE_OPTIONS, FUEL_TYPE_OPTIONS, FUEL_MODE_OPTIONS, RateCard, CarRates, CarPricing, FuelMode,
  estimateTrip, rupees,
} from '@/lib/driver-rates';

// Form state keeps rupees as strings; converted to paise on save.
type DriverForm = { enabled: boolean; base: string; baseHours: string; extraHour: string; night: string; outDay: string; nightAllow: string };
type CarForm = {
  id: string; name: string; carType: string; seats: string; fuelType: string; ac: boolean; pricing: CarPricing;
  perKm: string; minKmLocal: string; minKmPerDay: string; daily: string; kmIncl: string; extraKm: string;
  da: string; nightAllow: string; fuel: FuelMode; kmpl: string; fuelPrice: string;
};

const input = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

// Module-level so inputs keep focus across re-renders.
function Num({ label, value, onChange, suffix }: { label: string; value: string; onChange: (v: string) => void; suffix?: string }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <div className="relative">
        <input value={value} onChange={e => onChange(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className={input} />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 mt-0.5 text-[11px] text-gray-400">{suffix}</span>}
      </div>
    </label>
  );
}

const toPaise = (s: string) => Math.round((Number(s) || 0) * 100);
const toRs = (p?: number) => (p == null ? '' : String(p / 100));
const newId = () => `car${Math.random().toString(36).slice(2, 8)}`;

const EMPTY_DRIVER: DriverForm = { enabled: true, base: '499', baseHours: '4', extraHour: '100', night: '200', outDay: '1199', nightAllow: '300' };
const emptyCar = (): CarForm => ({
  id: newId(), name: '', carType: 'SEDAN', seats: '4', fuelType: 'DIESEL', ac: true, pricing: 'PER_KM',
  perKm: '13', minKmLocal: '80', minKmPerDay: '250', daily: '2500', kmIncl: '250', extraKm: '12',
  da: '300', nightAllow: '300', fuel: 'INCLUDED', kmpl: '15', fuelPrice: '95',
});

function cardToForm(card?: RateCard | null): { driver: DriverForm; cars: CarForm[]; terms: string } {
  const d = card?.driverOnly;
  return {
    driver: d ? { enabled: true, base: toRs(d.hourlyBasePaise), baseHours: String(d.baseHours), extraHour: toRs(d.extraHourPaise),
      night: toRs(d.nightChargePaise), outDay: toRs(d.outstationDayPaise), nightAllow: toRs(d.nightAllowancePaise) }
      : { ...EMPTY_DRIVER, enabled: !card },
    cars: (card?.cars ?? []).map(c => ({
      id: c.id, name: c.name, carType: c.carType, seats: String(c.seats), fuelType: c.fuelType, ac: c.ac, pricing: c.pricing,
      perKm: toRs(c.perKmPaise) || '13', minKmLocal: String(c.minKmLocal ?? 80), minKmPerDay: String(c.minKmPerDay ?? 250),
      daily: toRs(c.dailyRentPaise) || '2500', kmIncl: String(c.kmIncludedPerDay ?? 250), extraKm: toRs(c.extraKmPaise) || '12',
      da: toRs(c.driverAllowancePaise), nightAllow: toRs(c.nightAllowancePaise), fuel: c.fuel,
      kmpl: c.mileageKmpl != null ? String(c.mileageKmpl) : '15', fuelPrice: toRs(c.fuelPricePaise) || '95',
    })),
    terms: card?.terms ?? '',
  };
}

function formToCard(driver: DriverForm, cars: CarForm[], terms: string): RateCard {
  return {
    ...(driver.enabled ? { driverOnly: {
      enabled: true, hourlyBasePaise: toPaise(driver.base), baseHours: Number(driver.baseHours) || 0,
      extraHourPaise: toPaise(driver.extraHour), nightChargePaise: toPaise(driver.night),
      outstationDayPaise: toPaise(driver.outDay), nightAllowancePaise: toPaise(driver.nightAllow),
    } } : {}),
    cars: cars.map(c => ({
      id: c.id, name: c.name.trim(), carType: c.carType, seats: Number(c.seats) || 0, fuelType: c.fuelType, ac: c.ac,
      pricing: c.pricing,
      ...(c.pricing === 'PER_KM'
        ? { perKmPaise: toPaise(c.perKm), minKmLocal: Number(c.minKmLocal) || 0, minKmPerDay: Number(c.minKmPerDay) || 0 }
        : { dailyRentPaise: toPaise(c.daily), kmIncludedPerDay: Number(c.kmIncl) || 0, extraKmPaise: toPaise(c.extraKm) }),
      driverAllowancePaise: toPaise(c.da), nightAllowancePaise: toPaise(c.nightAllow), fuel: c.fuel,
      ...(c.fuel === 'BY_MILEAGE' ? { mileageKmpl: Number(c.kmpl) || 0, fuelPricePaise: toPaise(c.fuelPrice) } : {}),
    })),
    ...(terms.trim() ? { terms: terms.trim() } : {}),
  };
}

/** Driver partner edits their own rates: driver-only and/or their cars. */
export default function DriverRatesPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listingId = String(params?.id ?? '');
  const [listing, setListing] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [driver, setDriver] = useState<DriverForm>(EMPTY_DRIVER);
  const [cars, setCars] = useState<CarForm[]>([]);
  const [terms, setTerms] = useState('');

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  function hydrate(l: any) {
    setListing(l);
    const f = cardToForm(l.driverRates);
    setDriver(f.driver); setCars(f.cars); setTerms(f.terms);
  }

  useEffect(() => {
    if (!localStorage.getItem('access_token')) { router.push(`/auth?next=/vendor/listings/${listingId}/rates`); return; }
    (async () => {
      try {
        const mine = await api.getMyServiceListings(token());
        const l = (mine || []).find((x: any) => x.id === listingId);
        if (!l) throw new Error('Listing not found in your account');
        if (l.serviceType !== 'DRIVER_HIRE') throw new Error('Rates are only for driver partners');
        hydrate(l);
      } catch (e: any) { setError(e?.message || 'Failed to load'); }
      finally { setLoading(false); }
    })();
    /* eslint-disable-next-line */
  }, [listingId]);

  const setCar = (i: number, patch: Partial<CarForm>) => setCars(cs => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  async function save() {
    setError(null); setNotice(null);
    if (!driver.enabled && cars.length === 0) { setError('Offer driver-only service, at least one car, or both.'); return; }
    const missing = cars.findIndex(c => !c.name.trim());
    if (missing >= 0) { setError(`Car ${missing + 1}: enter the car model.`); return; }
    setSaving(true);
    try {
      const saved = await api.setDriverRates(listingId, formToCard(driver, cars, terms), token());
      hydrate(saved);
      setNotice('Rates saved. New quotes use them straight away.');
    } catch (e: any) { setError(e?.message || 'Save failed'); }
    finally { setSaving(false); }
  }

  // Sample quotes so the partner sees what customers will see.
  let samples: { label: string; total: number }[] = [];
  try {
    const card = formToCard(driver, cars, terms);
    if (card.driverOnly) samples.push({ label: 'Driver only, 8 hrs in the city', total: estimateTrip(card, { service: 'DRIVER_ONLY', mode: 'LOCAL', hours: 8, days: 1, km: 0, pickupSlot: '10:00' }).total });
    for (const c of card.cars.slice(0, 3)) {
      if (!c.name) continue;
      samples.push({ label: `${c.name}, 2-day outstation, 600 km`, total: estimateTrip(card, { service: 'WITH_CAR', carId: c.id, mode: 'OUTSTATION', hours: 0, days: 2, km: 600, pickupSlot: '06:00' }).total });
    }
  } catch { samples = []; }

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link href="/vendor/dashboard" className="text-sm text-orange-600 hover:underline">← Vendor dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900 mt-2">Your rates</h1>
      {listing && <p className="text-sm text-gray-500 mb-6">{listing.businessName} · customers get an estimate from these rates; you confirm or change it before they pay. The final bill uses the odometer.</p>}

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {listing && (
        <fieldset disabled={saving || listing.status === 'SUSPENDED'} className="space-y-6">
          {/* Driver only */}
          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block font-semibold text-gray-900">Driver for the customer&apos;s car</span>
                <span className="block text-xs text-gray-500">You send a driver; the customer&apos;s car, fuel and tolls.</span>
              </span>
              <input type="checkbox" checked={driver.enabled} onChange={e => setDriver({ ...driver, enabled: e.target.checked })} className="w-5 h-5 accent-orange-500" />
            </label>
            {driver.enabled && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Num label="Base price" value={driver.base} onChange={v => setDriver({ ...driver, base: v })} suffix="₹" />
                <Num label="Hours in base price" value={driver.baseHours} onChange={v => setDriver({ ...driver, baseHours: v })} suffix="hrs" />
                <Num label="Each extra hour" value={driver.extraHour} onChange={v => setDriver({ ...driver, extraHour: v })} suffix="₹" />
                <Num label="Night charge (before 6 am / after 10 pm)" value={driver.night} onChange={v => setDriver({ ...driver, night: v })} suffix="₹" />
                <Num label="Outstation per day (0 = no outstation)" value={driver.outDay} onChange={v => setDriver({ ...driver, outDay: v })} suffix="₹" />
                <Num label="Night allowance, per night away" value={driver.nightAllow} onChange={v => setDriver({ ...driver, nightAllow: v })} suffix="₹" />
              </div>
            )}
          </section>

          {/* Cars */}
          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">Your cars, with driver</h2>
                <p className="text-xs text-gray-500">Price each car per km or as a daily rental, with or without fuel.</p>
              </div>
              <button type="button" onClick={() => setCars(cs => [...cs, emptyCar()])} disabled={cars.length >= 10}
                      className="rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm font-semibold px-3 py-2">+ Add car</button>
            </div>
            {cars.length === 0 && <p className="text-sm text-gray-400">No cars yet. Add one if you rent out a car with a driver.</p>}
            {cars.map((c, i) => (
              <div key={c.id} className="rounded-xl border border-gray-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <input value={c.name} onChange={e => setCar(i, { name: e.target.value })} maxLength={60}
                         placeholder="Car model, e.g. Toyota Innova Crysta" className={`${input} mt-0 font-medium`} />
                  <button type="button" onClick={() => setCars(cs => cs.filter((_, j) => j !== i))}
                          className="text-xs text-red-600 hover:underline shrink-0">Remove</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block"><span className="text-xs font-medium text-gray-600">Type</span>
                    <select value={c.carType} onChange={e => setCar(i, { carType: e.target.value })} className={input}>
                      {CAR_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select></label>
                  <label className="block"><span className="text-xs font-medium text-gray-600">Fuel type</span>
                    <select value={c.fuelType} onChange={e => setCar(i, { fuelType: e.target.value })} className={input}>
                      {FUEL_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select></label>
                  <Num label="Seats (excl. driver)" value={c.seats} onChange={v => setCar(i, { seats: v })} />
                  <label className="flex items-end gap-2 pb-2 text-sm text-gray-700">
                    <input type="checkbox" checked={c.ac} onChange={e => setCar(i, { ac: e.target.checked })} className="w-4 h-4 accent-orange-500" /> AC
                  </label>
                </div>

                <div className="flex gap-2">
                  {(['PER_KM', 'DAILY'] as CarPricing[]).map(p => (
                    <button key={p} type="button" onClick={() => setCar(i, { pricing: p })}
                            className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${c.pricing === p ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600'}`}>
                      {p === 'PER_KM' ? 'Per km' : 'Daily rental'}
                    </button>
                  ))}
                </div>
                {c.pricing === 'PER_KM' ? (
                  <div className="grid grid-cols-3 gap-3">
                    <Num label="Rate per km" value={c.perKm} onChange={v => setCar(i, { perKm: v })} suffix="₹/km" />
                    <Num label="Minimum km, local trip" value={c.minKmLocal} onChange={v => setCar(i, { minKmLocal: v })} suffix="km" />
                    <Num label="Minimum km per outstation day" value={c.minKmPerDay} onChange={v => setCar(i, { minKmPerDay: v })} suffix="km" />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3">
                    <Num label="Rent per day" value={c.daily} onChange={v => setCar(i, { daily: v })} suffix="₹" />
                    <Num label="Km included per day" value={c.kmIncl} onChange={v => setCar(i, { kmIncl: v })} suffix="km" />
                    <Num label="Each extra km" value={c.extraKm} onChange={v => setCar(i, { extraKm: v })} suffix="₹/km" />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Num label="Driver allowance per day" value={c.da} onChange={v => setCar(i, { da: v })} suffix="₹" />
                  <Num label="Night allowance per night away" value={c.nightAllow} onChange={v => setCar(i, { nightAllow: v })} suffix="₹" />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-gray-600">Fuel</span>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {FUEL_MODE_OPTIONS.map(f => (
                      <button key={f.value} type="button" onClick={() => setCar(i, { fuel: f.value })}
                              className={`rounded-lg border px-3 py-2 text-left ${c.fuel === f.value ? 'border-orange-400 bg-orange-50' : 'border-gray-200'}`}>
                        <span className="block text-sm font-medium text-gray-900">{f.label}</span>
                        <span className="block text-[11px] text-gray-500">{f.hint}</span>
                      </button>
                    ))}
                  </div>
                  {c.fuel === 'BY_MILEAGE' && (
                    <div className="grid grid-cols-2 gap-3">
                      <Num label={`Mileage (km per ${c.fuelType === 'EV' ? 'kWh' : 'litre'})`} value={c.kmpl} onChange={v => setCar(i, { kmpl: v })} />
                      <Num label={`Fuel price per ${c.fuelType === 'EV' ? 'kWh' : 'litre'}`} value={c.fuelPrice} onChange={v => setCar(i, { fuelPrice: v })} suffix="₹" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-2">
            <h2 className="font-semibold text-gray-900">Terms (optional)</h2>
            <textarea value={terms} onChange={e => setTerms(e.target.value)} rows={3} maxLength={1000}
                      placeholder="e.g. Toll, parking and state permit at actuals. Garage to garage km. Hill areas: AC off on climbs."
                      className={input} />
            <p className="text-[11px] text-gray-500">Tolls, parking and state permits are always extra; you add what you paid when you close the trip.</p>
          </section>

          {samples.length > 0 && (
            <section className="bg-gray-50 border border-gray-200 rounded-2xl p-5">
              <h2 className="font-semibold text-gray-900 mb-2">What customers will see (incl. GST)</h2>
              {samples.map(s => (
                <div key={s.label} className="flex justify-between text-sm py-1"><span className="text-gray-600">{s.label}</span><span className="font-semibold">{rupees(s.total)}</span></div>
              ))}
            </section>
          )}

          <button onClick={save} type="button" className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold text-sm">
            {saving ? 'Saving…' : 'Save rates'}
          </button>
        </fieldset>
      )}
    </div>
  );
}
