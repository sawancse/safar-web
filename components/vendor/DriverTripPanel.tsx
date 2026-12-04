'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { rupees } from '@/lib/driver-rates';

/** md of a driver-partner trip, or null. */
export function driverTrip(booking: any): any | null {
  try {
    const md = booking?.menuDescription ? JSON.parse(booking.menuDescription) : null;
    return md?.type === 'DRIVER_HIRE' && md?.partnerQuote ? md : null;
  } catch { return null; }
}

/** Automatic refund of advance − final bill, back to the original payment method. */
function RefundStatus({ refund, amount }: { refund?: any; amount: number }) {
  const status = refund?.status;
  if (status === 'PROCESSED') {
    return (
      <p className="text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1.5 mt-1">
        ✓ {rupees(amount)} refunded to the original payment method{refund.processedAt ? ` on ${new Date(refund.processedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}.
        Banks usually show it within 5–7 working days.{refund.gatewayRefundId ? ` Ref: ${refund.gatewayRefundId}` : ''}
      </p>
    );
  }
  if (status === 'FAILED') {
    return (
      <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5 mt-1">
        The refund of {rupees(amount)} didn&apos;t go through yet. We retry automatically, and our team has been alerted.
      </p>
    );
  }
  return (
    <p className="text-xs text-indigo-700 bg-indigo-50 rounded-lg px-2 py-1.5 mt-1">
      ⏳ Refunding {rupees(amount)} to the original payment method automatically.
    </p>
  );
}

function Bill({ title, bill, extra }: { title: string; bill: any; extra?: React.ReactNode }) {
  if (!bill) return null;
  return (
    <div className="text-sm space-y-1">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{title}</p>
      {(bill.lines || []).map((l: any, i: number) => (
        <div key={i} className="flex justify-between gap-3"><span className="text-gray-600">{l.label}</span><span className="shrink-0">{rupees(l.paise)}</span></div>
      ))}
      <div className="flex justify-between text-gray-500"><span>GST {bill.gstPct}%</span><span>{rupees(bill.gst)}</span></div>
      {extra}
    </div>
  );
}

/**
 * Driver partner trip: the estimate the customer saw, and at trip end the
 * odometer form that produces the final bill (vendor side). Read-only for the
 * customer (pass `vendor={false}`).
 */
export default function DriverTripPanel({ booking, vendor, onSettled }: { booking: any; vendor: boolean; onSettled?: (b: any) => void }) {
  const md = driverTrip(booking);
  const st = md?.settlement;
  const local = md?.trip?.mode === 'LOCAL';
  const withCar = md?.trip?.service === 'WITH_CAR';
  const canSettle = vendor && ['ADVANCE_PAID', 'IN_PROGRESS'].includes(booking.status) && !booking.balancePaidAt;

  const [open, setOpen] = useState(false);
  const [startKm, setStartKm] = useState(st ? String(st.startKm) : '');
  const [endKm, setEndKm] = useState(st ? String(st.endKm) : '');
  const [hours, setHours] = useState(String(st?.hours ?? md?.trip?.hours ?? ''));
  const [days, setDays] = useState(String(st?.days ?? md?.trip?.days ?? ''));
  const [tolls, setTolls] = useState(st ? String((st.tollsPaise || 0) / 100) : '');
  const [parking, setParking] = useState(st ? String((st.parkingPaise || 0) / 100) : '');
  const [note, setNote] = useState(st?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!md) return null;

  async function settle() {
    setSaving(true); setError('');
    try {
      const updated = await api.settleDriverTrip(booking.id, {
        startKm: Number(startKm), endKm: Number(endKm),
        ...(local ? { hours: Number(hours) || undefined } : { days: Number(days) || undefined }),
        tollsPaise: Math.round((Number(tolls) || 0) * 100), parkingPaise: Math.round((Number(parking) || 0) * 100),
        note: note.trim() || undefined,
      }, localStorage.getItem('access_token') || '');
      setOpen(false);
      onSettled?.(updated);
    } catch (e: any) { setError(e?.message || 'Could not save the final bill'); }
    finally { setSaving(false); }
  }

  const field = 'mt-1 w-full border rounded-lg px-3 py-2 text-sm';
  const km = Number(endKm) - Number(startKm);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">🚘 Trip &amp; bill</h2>
          <p className="text-sm text-gray-800 mt-1">{md.summary}</p>
          {md.car && <p className="text-xs text-gray-500">Fuel: {md.car.fuel === 'INCLUDED' ? 'included' : md.car.fuel === 'CUSTOMER_PAYS' ? 'customer pays at the pump' : `by mileage (${md.car.mileageKmpl} km/${md.car.fuelType === 'EV' ? 'kWh' : 'L'})`}</p>}
          {md.customerCar && <p className="text-xs text-gray-500">Customer&apos;s car: {md.carTypeLabel}, {String(md.customerCar.transmission).toLowerCase()}</p>}
        </div>
      </div>

      {!st && <Bill title={`Estimate (~${md.estKm} km)`} bill={md.estimate}
        extra={<div className="flex justify-between font-semibold border-t pt-1"><span>Estimated total</span><span>{rupees(md.estimate?.total ?? 0)}</span></div>} />}

      {st && (
        <Bill title={`Final bill: ${st.km} km (odometer ${st.startKm} → ${st.endKm})`} bill={st.bill} extra={<>
          {st.quoteFactor && <div className="flex justify-between text-gray-500"><span>Agreed quote adjustment ×{st.quoteFactor}</span><span>{rupees(st.servicePaise)}</span></div>}
          {st.tollsPaise > 0 && <div className="flex justify-between"><span className="text-gray-600">Tolls (at actuals)</span><span>{rupees(st.tollsPaise)}</span></div>}
          {st.parkingPaise > 0 && <div className="flex justify-between"><span className="text-gray-600">Parking (at actuals)</span><span>{rupees(st.parkingPaise)}</span></div>}
          <div className="flex justify-between font-semibold border-t pt-1"><span>Final total</span><span>{rupees(st.finalTotalPaise)}</span></div>
          <div className="flex justify-between text-gray-600"><span>Advance paid</span><span>− {rupees(st.advancePaidPaise)}</span></div>
          <div className="flex justify-between font-bold"><span>{st.refundDuePaise ? 'Refund due to customer' : 'Balance due'}</span><span>{rupees(st.refundDuePaise || st.balancePaise)}</span></div>
          {st.note && <p className="text-xs text-gray-500 mt-1">Note: {st.note}</p>}
          {st.refundDuePaise > 0 && <RefundStatus refund={st.refund} amount={st.refundDuePaise} />}
        </>} />
      )}

      {canSettle && !open && (
        <button onClick={() => setOpen(true)} className="text-sm font-semibold px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
          {st ? 'Correct the final bill' : '🧾 Enter odometer & close trip'}
        </button>
      )}
      {canSettle && open && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="text-xs font-medium text-gray-600">Start odometer (km)</span>
              <input value={startKm} onChange={e => setStartKm(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={field} /></label>
            <label className="block"><span className="text-xs font-medium text-gray-600">End odometer (km)</span>
              <input value={endKm} onChange={e => setEndKm(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={field} /></label>
          </div>
          {startKm && endKm && <p className="text-xs text-gray-600">{km >= 0 ? `${km} km driven` : 'End reading must be higher than the start'}</p>}
          <div className="grid grid-cols-2 gap-3">
            {local
              ? <label className="block"><span className="text-xs font-medium text-gray-600">Hours used</span>
                  <input value={hours} onChange={e => setHours(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={field} /></label>
              : <label className="block"><span className="text-xs font-medium text-gray-600">Days used</span>
                  <input value={days} onChange={e => setDays(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={field} /></label>}
          </div>
          {withCar && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="text-xs font-medium text-gray-600">Tolls you paid (₹)</span>
                <input value={tolls} onChange={e => setTolls(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className={field} /></label>
              <label className="block"><span className="text-xs font-medium text-gray-600">Parking you paid (₹)</span>
                <input value={parking} onChange={e => setParking(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className={field} /></label>
            </div>
          )}
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={500}
                    placeholder="Note for the customer (optional), e.g. detour to Ooty on request" className={field} />
          <p className="text-[11px] text-gray-500">The bill is recalculated from your rates with the real km{local ? ' and hours' : ' and days'}. Keep toll and parking receipts.</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setOpen(false)} disabled={saving} className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-sm">Cancel</button>
            <button onClick={settle} disabled={saving || !startKm || !endKm || km < 0}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold disabled:opacity-40">
              {saving ? 'Saving…' : 'Save final bill'}
            </button>
          </div>
        </div>
      )}
      {vendor && !st && booking.status === 'IN_PROGRESS' && !open && (
        <p className="text-[11px] text-gray-500">Close the trip with the odometer readings before marking it complete.</p>
      )}
    </div>
  );
}
