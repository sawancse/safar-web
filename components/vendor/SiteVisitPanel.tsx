'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { PROPERTY_TYPES, siteVisitOf, visitDateLabel } from '@/lib/site-visit';

function isoToday(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** What the customer said about the job: property, size, kinds of work (md.job). */
export function JobSummary({ menuDescription }: { menuDescription?: string }) {
  const { job } = siteVisitOf(menuDescription);
  if (!job) return null;
  const property = PROPERTY_TYPES.find(p => p.value === job.propertyType)?.label;
  const size = job.bhk === 0 ? '1 RK / studio' : job.bhk ? `${job.bhk} BHK` : null;
  return (
    <div className="text-sm text-gray-700 space-y-1">
      {(property || size) && <p>🏠 {[property, size].filter(Boolean).join(' · ')}</p>}
      {Array.isArray(job.workTypes) && job.workTypes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {job.workTypes.map((w: string) => (
            <span key={w} className="text-xs px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-orange-800">{w}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Carpenter / interior designer: fix (or move) the site visit for a request, before
 * sending the quote. The quote is then due 3 days after the visit.
 */
export default function SiteVisitPanel({ booking, onScheduled }: {
  booking: { id: string; menuDescription?: string; eventDate?: string; eventTime?: string };
  onScheduled: (updated: any) => void;
}) {
  const visit = siteVisitOf(booking.menuDescription);
  const [editing, setEditing] = useState(!visit.date);
  const [date, setDate] = useState(visit.date || (booking.eventDate && booking.eventDate >= isoToday() ? booking.eventDate : isoToday(1)));
  const [time, setTime] = useState(visit.time || booking.eventTime || '11:00');
  const [note, setNote] = useState(visit.note || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!date) { setError('Pick the visit date'); return; }
    if (!/^\d{2}:\d{2}$/.test(time)) { setError('Pick the visit time'); return; }
    const token = localStorage.getItem('access_token');
    if (!token) return;
    setSaving(true);
    try {
      const updated = await api.scheduleVendorSiteVisit(booking.id, token, { date, time, note: note.trim() || undefined });
      onScheduled(updated);
      setEditing(false);
    } catch (e: any) {
      setError(e?.message || 'Could not schedule the visit');
    } finally {
      setSaving(false);
    }
  }

  if (!editing && visit.date) {
    return (
      <div className="rounded-lg bg-white border border-amber-200 px-3 py-2 text-sm flex items-center justify-between gap-2">
        <span>
          📏 Site visit <strong>{visitDateLabel(visit.date)}{visit.time ? `, ${visit.time}` : ''}</strong>
          {visit.note && <span className="block text-xs text-gray-500">“{visit.note}”</span>}
        </span>
        <button onClick={() => setEditing(true)} className="text-xs font-semibold text-orange-600 hover:underline shrink-0">Reschedule</button>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-white border border-amber-200 p-3 space-y-2">
      <p className="text-sm font-semibold text-gray-900">📏 {visit.date ? 'Move the site visit' : 'Schedule a site visit'}</p>
      <div className="grid grid-cols-2 gap-2">
        <input type="date" min={isoToday()} max={isoToday(60)} value={date} onChange={e => setDate(e.target.value)}
          className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
        <input type="time" value={time} onChange={e => setTime(e.target.value)}
          className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
      </div>
      <input value={note} maxLength={300} onChange={e => setNote(e.target.value)}
        placeholder="Note for the customer, e.g. I'll call 30 minutes before"
        className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        {visit.date && (
          <button onClick={() => setEditing(false)} disabled={saving}
            className="text-sm px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 disabled:opacity-50">Cancel</button>
        )}
        <button onClick={save} disabled={saving}
          className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-50">
          {saving ? 'Saving…' : visit.date ? 'Save new time' : 'Confirm visit'}
        </button>
      </div>
      <p className="text-[11px] text-gray-500">The customer is told right away. Send your quote within 3 days of the visit, or the request closes.</p>
    </div>
  );
}
