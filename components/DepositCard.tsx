'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

/**
 * Refundable security deposit on an appliance rental booking (V40). BhramanKaro holds it;
 * the vendor confirms the return (optionally keeping part for damage, with a reason) and the
 * rest is refunded automatically. Shown to the customer (status) and the vendor (status + form).
 */

type Booking = {
  id: string;
  status: string;
  eventDate?: string;
  menuDescription?: string;
  depositPaise?: number | null;
  depositStatus?: string | null;
  depositKeptPaise?: number | null;
  depositKeptReason?: string | null;
  depositPhotoUrl?: string | null;
  depositRefundPaise?: number | null;
  depositRefundedAt?: string | null;
  depositAdjustPaise?: number | null;
  depositAdjustStatus?: string | null;
};

const rupees = (p?: number | null) => `₹${((p ?? 0) / 100).toLocaleString('en-IN')}`;

function depositLines(md?: string): { label: string; qty: number; unitPaise: number; linePaise: number }[] {
  try { return JSON.parse(md || '{}')?.deposit?.lines ?? []; } catch { return []; }
}

function rentalEnd(b: Booking): string | null {
  try { return JSON.parse(b.menuDescription || '{}')?.endDate ?? b.eventDate ?? null; } catch { return b.eventDate ?? null; }
}

export default function DepositCard({ booking, viewer, token, onUpdated }: {
  booking: Booking;
  viewer: 'customer' | 'vendor';
  token?: string;
  onUpdated?: (b: any) => void;
}) {
  const deposit = booking.depositPaise ?? 0;
  const [open, setOpen] = useState(false);
  const [keepRupees, setKeepRupees] = useState('');
  const [reason, setReason] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (deposit <= 0) return null;
  const st = booking.depositStatus ?? 'UNPAID';
  const kept = booking.depositKeptPaise ?? 0;
  const refund = booking.depositRefundPaise ?? (deposit - kept);
  const lines = depositLines(booking.menuDescription);
  const end = rentalEnd(booking);
  const started = !booking.eventDate || new Date(booking.eventDate + 'T00:00:00') <= new Date();

  const STATUS: Record<string, { label: string; tone: string; text: string }> = {
    UNPAID: { label: 'Paid with the advance', tone: 'bg-gray-50 border-gray-200 text-gray-700',
      text: `${rupees(deposit)} is added to your advance. BhramanKaro holds it and refunds it after the rental.` },
    HELD: { label: 'Held by BhramanKaro', tone: 'bg-blue-50 border-blue-200 text-blue-900',
      text: viewer === 'vendor'
        ? `BhramanKaro is holding ${rupees(deposit)}. Once the items are back, confirm the return below. If you don't within 3 days of the rental ending${end ? ` (${end})` : ''}, it's refunded to the customer in full.`
        : `Refunded after the rental once ${'the vendor'} confirms the items came back, or automatically 3 days after the rental ends${end ? ` (${end})` : ''}.` },
    REFUND_REQUESTED: { label: 'Refund on its way', tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      text: `${rupees(refund)} is being refunded to the original payment method.` },
    REFUNDED: { label: 'Refunded', tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      text: `${rupees(refund)} was refunded to the original payment method. Banks usually show it within 5–7 working days.` },
    REFUND_FAILED: { label: 'Refund delayed', tone: 'bg-amber-50 border-amber-200 text-amber-900',
      text: `The ${rupees(refund)} refund didn't go through yet. BhramanKaro retries automatically and will sort it out.` },
    KEPT: { label: 'Kept by the vendor', tone: 'bg-amber-50 border-amber-200 text-amber-900',
      text: `The vendor kept the full deposit.` },
    VOID: { label: 'Not charged', tone: 'bg-gray-50 border-gray-200 text-gray-600',
      text: 'The booking was cancelled before payment, so no deposit was taken.' },
  };
  const s = STATUS[st] ?? STATUS.HELD;

  async function upload(file: File) {
    if (!token) return;
    setUploading(true); setError(null);
    try { setPhoto(await api.uploadGenericFile(file, 'deposit-returns', token)); }
    catch (e: any) { setError(e?.message || 'Photo upload failed'); }
    finally { setUploading(false); }
  }

  async function submit() {
    if (!token) return;
    const keepPaise = keepRupees ? Math.round(Number(keepRupees) * 100) : 0;
    if (Number.isNaN(keepPaise) || keepPaise < 0 || keepPaise > deposit) { setError(`Enter an amount between ₹0 and ${rupees(deposit)}`); return; }
    if (keepPaise > 0 && reason.trim().length < 5) { setError('Say what was damaged or missing'); return; }
    const msg = keepPaise > 0
      ? `Keep ${rupees(keepPaise)} and refund ${rupees(deposit - keepPaise)} to the customer? The customer is told your reason.`
      : `Confirm everything came back fine and refund the full ${rupees(deposit)} to the customer?`;
    if (!confirm(msg)) return;
    setSaving(true); setError(null);
    try {
      const b = await api.confirmDepositReturn(booking.id, token, {
        keepPaise, reason: keepPaise > 0 ? reason.trim() : undefined, photoUrl: photo ?? undefined,
      });
      onUpdated?.(b);
      setOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Could not confirm the return');
    } finally { setSaving(false); }
  }

  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${s.tone}`}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="font-semibold">🔒 Refundable deposit {rupees(deposit)} · {s.label}</p>
        {viewer === 'vendor' && st === 'HELD' && !open && (
          <button onClick={() => setOpen(true)} disabled={!started}
            title={started ? undefined : 'Available once the rental has started'}
            className="text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg">
            Confirm items returned
          </button>
        )}
      </div>
      <p className="text-xs mt-1 leading-relaxed">{s.text}</p>

      {kept > 0 && st !== 'KEPT' && (
        <p className="text-xs mt-1">
          {viewer === 'vendor' ? 'You kept' : 'The vendor kept'} {rupees(kept)}
          {booking.depositKeptReason ? <>: “{booking.depositKeptReason}”</> : null}
        </p>
      )}
      {st === 'KEPT' && booking.depositKeptReason && <p className="text-xs mt-1">Reason: “{booking.depositKeptReason}”</p>}
      {booking.depositPhotoUrl && (
        <a href={booking.depositPhotoUrl} target="_blank" rel="noreferrer" className="text-xs underline mt-1 inline-block">View photo</a>
      )}
      {booking.depositAdjustStatus && booking.depositAdjustPaise && (
        <p className="text-xs mt-1">
          BhramanKaro {booking.depositAdjustStatus === 'REFUNDED' ? 'refunded' : 'is refunding'} {rupees(booking.depositAdjustPaise)} of the kept amount to {viewer === 'vendor' ? 'the customer' : 'you'}.
        </p>
      )}
      {viewer === 'customer' && kept > 0 && (
        <p className="text-[11px] mt-1 opacity-80">Disagree? Contact BhramanKaro support from this booking and we&apos;ll review it.</p>
      )}

      {lines.length > 0 && (
        <ul className="mt-2 text-xs space-y-0.5 opacity-90">
          {lines.map((l, i) => (
            <li key={i} className="flex justify-between"><span>{l.label} × {l.qty}</span><span>{rupees(l.linePaise)}</span></li>
          ))}
        </ul>
      )}

      {open && (
        <div className="mt-3 rounded-lg bg-white border border-blue-200 p-3 space-y-2 text-gray-800">
          <p className="text-xs text-gray-600">
            Everything back in good shape? Leave the amount empty and confirm: the full deposit goes back to the customer.
            If something was damaged or missing, enter what you keep and why.
          </p>
          <label className="block text-xs font-medium">Amount to keep (₹, optional, max {rupees(deposit)})
            <input type="number" min={0} max={deposit / 100} value={keepRupees} onChange={e => setKeepRupees(e.target.value)}
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm" placeholder="0" />
          </label>
          {Number(keepRupees) > 0 && (
            <>
              <label className="block text-xs font-medium">What was damaged or missing?
                <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={500}
                  className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm" placeholder="e.g. Grill knob broken, 2 plates missing" />
              </label>
              <label className="block text-xs font-medium">Photo (optional)
                <input type="file" accept="image/*" disabled={uploading} onChange={e => e.target.files?.[0] && upload(e.target.files[0])}
                  className="mt-1 block text-xs" />
              </label>
              {uploading && <p className="text-xs text-gray-500">Uploading…</p>}
              {photo && <img src={photo} alt="Damage" className="h-20 rounded border" />}
            </>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button onClick={submit} disabled={saving || uploading}
              className="text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg">
              {saving ? 'Saving…' : Number(keepRupees) > 0 ? `Keep ${rupees(Math.round(Number(keepRupees) * 100))}, refund the rest` : `Refund full ${rupees(deposit)}`}
            </button>
            <button onClick={() => { setOpen(false); setError(null); }} className="text-sm text-gray-600 px-3 py-1.5">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
