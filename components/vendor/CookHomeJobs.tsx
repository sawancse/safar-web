'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';

type Job = { status: string; payoutPaise?: number; payoutStatus?: string | null; jobToken?: string | null };

const inr = (p?: number) => `₹${((p || 0) / 100).toLocaleString('en-IN')}`;
const MEAL = (b: any) => b.serviceType === 'MONTHLY' ? 'Cooking for a month'
  : `Cooking at home${b.mealType ? ` · ${b.mealType.charAt(0)}${b.mealType.slice(1).toLowerCase().replace(/_/g, ' ')}` : ''}`;
const STATE: Record<string, [string, string]> = {
  PENDING:     ['Waiting for your answer', 'bg-orange-100 text-orange-700'],
  CONFIRMED:   ['Accepted', 'bg-green-100 text-green-700'],
  IN_PROGRESS: ['In progress', 'bg-blue-100 text-blue-700'],
  COMPLETED:   ['Completed', 'bg-gray-100 text-gray-600'],
  CANCELLED:   ['Cancelled', 'bg-red-100 text-red-600'],
};

/** Cook-at-home bookings in "My bookings": answered, started and paid like every other vendor's job. */
export default function CookHomeJobs({ jobs, plans, assignments, onDone, onOpenPlans }: {
  jobs: any[]; plans: any[]; assignments: Record<string, Job>; onDone: (j: any) => void; onOpenPlans: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function done(id: string) {
    if (!window.confirm('Is the cooking finished?')) return;
    setBusy(id);
    setError('');
    try { onDone(await api.completeChefBooking(id, localStorage.getItem('access_token') || '')); }
    catch (e: any) { setError(e?.message || 'Could not save. Please try again.'); }
    setBusy(null);
  }

  return (
    <>
      {error && <p role="alert" className="rounded-xl px-4 py-2 text-sm bg-red-50 border border-red-200 text-red-700">{error}</p>}
      {jobs.map(b => {
        const job = assignments[b.id];
        const [label, tone] = STATE[b.status] ?? [b.status, 'bg-gray-100 text-gray-700'];
        const open = ['PENDING', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status);
        return (
          <div key={b.id} className={`bg-white border rounded-xl p-4 ${b.status === 'PENDING' ? 'border-orange-400 ring-1 ring-orange-200' : 'border-gray-200'}`}>
            <div className="flex items-start gap-3">
              <span className="text-2xl shrink-0">👨‍🍳</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-gray-900">{MEAL(b)}</p>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${tone}`}>{label}</span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">Ref: {b.bookingRef} · {formatDateTime(b.serviceDate, b.serviceTime)}</p>
                <p className="text-xs text-gray-500">{b.guestsCount ? `${b.guestsCount} guests · ` : ''}{[b.locality, b.city].filter(Boolean).join(', ')}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-gray-900">{inr(job?.payoutPaise ?? b.chefEarningsPaise)}</p>
                <p className="text-[11px] text-gray-500">{b.status === 'CANCELLED' ? '' : job?.payoutStatus === 'PAID' ? '✓ Paid to you' : 'You earn'}</p>
              </div>
            </div>
            {open && (
              <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-end gap-2 flex-wrap">
                {b.status !== 'PENDING' && (
                  <button onClick={() => done(b.id)} disabled={busy === b.id}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-green-600 text-green-700 hover:bg-green-50 disabled:opacity-50">
                    {busy === b.id ? 'Saving…' : '✓ Cooking finished'}
                  </button>
                )}
                {job?.jobToken && (
                  <Link href={`/job/${job.jobToken}`} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600">
                    {b.status === 'PENDING' ? 'Accept or decline →' : 'Open job →'}
                  </Link>
                )}
              </div>
            )}
          </div>
        );
      })}
      {plans.map(s => (
        <button key={s.id} onClick={onOpenPlans} className="w-full text-left bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3 hover:bg-gray-50">
          <span className="text-2xl shrink-0">📅</span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-gray-900">Monthly plan{s.plan ? ` · ${s.plan}` : ''}</span>
            <span className="block text-xs text-gray-500">Ref: {s.subscriptionRef} · from {formatDateTime(s.startDate, '')}{s.city ? ` · ${s.city}` : ''}</span>
          </span>
          <span className="text-sm font-bold text-gray-900 shrink-0">{inr(s.monthlyRatePaise)}<span className="text-[11px] font-normal text-gray-500"> / month</span></span>
        </button>
      ))}
    </>
  );
}
