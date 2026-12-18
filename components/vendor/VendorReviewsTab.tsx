'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Stars } from '@/components/reviews/Stars';
import { ReviewMedia, toMediaItems } from '@/components/reviews/ReviewMedia';

type VendorReview = {
  bookingId: string; listingId: string; businessName: string; bookingRef?: string;
  review: {
    rating: number; comment?: string; reviewerName?: string; eventType?: string; date?: string;
    quality?: number; punctuality?: number; value?: number; vendorReply?: string; vendorRepliedAt?: string;
    photoUrls?: string[]; videoUrls?: string[];
  };
};

/** Vendor dashboard "Reviews" tab: rating overview per listing + reply to each review publicly. */
export default function VendorReviewsTab({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<VendorReview[] | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<'all' | 'unreplied'>('all');

  useEffect(() => {
    api.getMyListingReviews()
      .then(r => { const list = Array.isArray(r) ? r : []; setRows(list); onCount?.(list.length); })
      .catch(e => { setErr(e.message || 'Could not load reviews'); setRows([]); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const summary = useMemo(() => {
    const by: Record<string, { name: string; n: number; sum: number }> = {};
    (rows ?? []).forEach(r => {
      const s = (by[r.listingId] ??= { name: r.businessName, n: 0, sum: 0 });
      s.n++; s.sum += r.review.rating;
    });
    return Object.entries(by).map(([id, s]) => ({ id, ...s, avg: s.sum / s.n }));
  }, [rows]);

  if (rows === null) return <p className="text-sm text-gray-500">Loading reviews…</p>;

  const unreplied = rows.filter(r => !r.review.vendorReply).length;
  const shown = filter === 'unreplied' ? rows.filter(r => !r.review.vendorReply) : rows;

  return (
    <div>
      {err && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 mb-3">{err}</div>}

      {rows.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center">
          <div className="flex justify-center mb-2"><Stars value={0} size="md" /></div>
          <p className="font-semibold text-gray-900">No reviews yet</p>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            Customers can rate you after a completed booking. Reviews and stars show on your storefront and in search,
            and partners with good ratings rank higher.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
            {summary.map(s => (
              <div key={s.id} className="bg-white border border-gray-200 rounded-2xl p-4">
                <p className="text-sm font-semibold text-gray-900 truncate">{s.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-2xl font-extrabold text-gray-900">{s.avg.toFixed(1)}</span>
                  <Stars value={s.avg} size="sm" />
                  <span className="text-xs text-gray-500">{s.n} review{s.n === 1 ? '' : 's'}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 mb-3">
            {(['all', 'unreplied'] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${filter === f ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-300 text-gray-700'}`}>
                {f === 'all' ? `All (${rows.length})` : `Needs a reply (${unreplied})`}
              </button>
            ))}
          </div>

          <ul className="space-y-3">
            {shown.map(r => (
              <ReviewRow key={r.bookingId} r={r} onSaved={updated =>
                setRows(prev => (prev ?? []).map(x => x.bookingId === r.bookingId ? { ...x, review: { ...x.review, ...updated } } : x))} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ReviewRow({ r, onSaved }: { r: VendorReview; onSaved: (u: Partial<VendorReview['review']>) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.review.vendorReply ?? '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function save(value: string) {
    setSaving(true); setErr('');
    try {
      const res = await api.replyToListingReview(r.bookingId, value);
      onSaved({ vendorReply: res?.vendorReply ?? undefined, vendorRepliedAt: res?.vendorRepliedAt ?? undefined });
      setEditing(false);
    } catch (e: any) {
      setErr(e.message || 'Could not save the reply');
    } finally { setSaving(false); }
  }

  const v = r.review;
  return (
    <li className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <Stars value={v.rating} size="sm" />
            <span className="text-sm font-semibold text-gray-900">{v.reviewerName || 'Verified customer'}</span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {[r.businessName, v.eventType, v.date, r.bookingRef].filter(Boolean).join(' · ')}
          </p>
        </div>
        {r.bookingRef && (
          <Link href={`/vendor/bookings/${r.bookingId}`} className="text-xs font-semibold text-orange-600 hover:underline">Open booking</Link>
        )}
      </div>
      {v.comment ? <p className="mt-2 text-sm text-gray-700 whitespace-pre-wrap">{v.comment}</p>
                 : <p className="mt-2 text-xs text-gray-400 italic">No written comment</p>}
      <div className="mt-3 empty:hidden">
        <ReviewMedia items={toMediaItems({
          photos: v.photoUrls, videos: v.videoUrls,
          author: v.reviewerName || 'Verified customer', rating: v.rating, comment: v.comment,
        })} />
      </div>
      {(v.quality || v.punctuality || v.value) && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
          {v.quality ? <span className="inline-flex items-center gap-1">Quality <Stars value={v.quality} size="xs" /></span> : null}
          {v.punctuality ? <span className="inline-flex items-center gap-1">Punctuality <Stars value={v.punctuality} size="xs" /></span> : null}
          {v.value ? <span className="inline-flex items-center gap-1">Value <Stars value={v.value} size="xs" /></span> : null}
        </div>
      )}

      {v.vendorReply && !editing ? (
        <div className="mt-3 border-l-2 border-gray-300 pl-3">
          <p className="text-xs font-semibold text-gray-900">Your public reply{v.vendorRepliedAt ? ` · ${v.vendorRepliedAt}` : ''}</p>
          <p className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">{v.vendorReply}</p>
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <button onClick={() => { setText(v.vendorReply ?? ''); setEditing(true); }} className="text-gray-700 hover:underline">Edit</button>
            <button onClick={() => save('')} disabled={saving} className="text-red-600 hover:underline">Remove</button>
          </div>
        </div>
      ) : editing ? (
        <div className="mt-3">
          <textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={3}
            placeholder="Thank the customer, or explain politely what happened. Everyone can see this reply."
            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400" />
          <div className="mt-2 flex items-center gap-2">
            <button onClick={() => save(text)} disabled={saving || !text.trim()}
              className="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold rounded-full px-4 py-1.5">
              {saving ? 'Saving…' : 'Post reply'}
            </button>
            <button onClick={() => setEditing(false)} className="text-sm text-gray-600">Cancel</button>
            <span className="ml-auto text-xs text-gray-400">{text.length}/1000</span>
          </div>
        </div>
      ) : (
        <button onClick={() => setEditing(true)} className="mt-3 text-sm font-semibold text-orange-600 hover:underline">Reply publicly</button>
      )}
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
    </li>
  );
}
