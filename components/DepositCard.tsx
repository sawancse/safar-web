'use client';

/**
 * Where the refundable deposit of an appliance rental is now. Photos, the return and damage
 * claims are in RentalCheck.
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

export default function DepositCard({ booking, viewer }: { booking: Booking; viewer: 'customer' | 'vendor' }) {
  const deposit = booking.depositPaise ?? 0;
  if (deposit <= 0) return null;
  const st = booking.depositStatus ?? 'UNPAID';
  const kept = booking.depositKeptPaise ?? 0;
  const refund = booking.depositRefundPaise ?? (deposit - kept);
  const lines = depositLines(booking.menuDescription);
  const end = rentalEnd(booking);

  const STATUS: Record<string, { label: string; tone: string; text: string }> = {
    UNPAID: { label: 'Paid with the advance', tone: 'bg-gray-50 border-gray-200 text-gray-700',
      text: `${rupees(deposit)} is added to your advance. BhramanKaro holds it and refunds it after the rental.` },
    HELD: { label: 'Held by BhramanKaro', tone: 'bg-blue-50 border-blue-200 text-blue-900',
      text: viewer === 'vendor'
        ? `BhramanKaro is holding ${rupees(deposit)}. Once the items are back, confirm the return. If you don't within 3 days of the rental ending${end ? ` (${end})` : ''}, it's refunded to the customer in full.`
        : `Refunded after the rental once ${'the vendor'} confirms the items came back, or automatically 3 days after the rental ends${end ? ` (${end})` : ''}.` },
    CLAIMED: { label: 'On hold: damage reported', tone: 'bg-amber-50 border-amber-200 text-amber-900',
      text: viewer === 'vendor' ? 'The deposit stays on hold until the customer agrees or BhramanKaro decides.'
        : 'The vendor reported damage. See the photos and answer below. Nothing is taken before you agree or BhramanKaro decides.' },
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

  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${s.tone}`}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="font-semibold">🔒 Refundable deposit {rupees(deposit)} · {s.label}</p>
      </div>
      <p className="text-xs mt-1 leading-relaxed">{s.text}</p>

      {kept > 0 && st !== 'KEPT' && (
        <p className="text-xs mt-1">
          {viewer === 'vendor' ? 'You kept' : 'The vendor kept'} {rupees(kept)}
          {booking.depositKeptReason ? <>: “{booking.depositKeptReason}”</> : null}
        </p>
      )}
      {st === 'KEPT' && booking.depositKeptReason && <p className="text-xs mt-1">Reason: “{booking.depositKeptReason}”</p>}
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
    </div>
  );
}
