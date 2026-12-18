'use client';

import { useMemo, useState } from 'react';
import { Stars } from './Stars';
import { ReviewMedia, toMediaItems } from './ReviewMedia';

export type PublicReview = {
  rating: number; comment?: string | null; reviewerName?: string | null; eventType?: string | null; date?: string | null;
  quality?: number | null; punctuality?: number | null; value?: number | null;
  vendorReply?: string | null; vendorRepliedAt?: string | null;
  photoUrls?: string[] | null; videoUrls?: string[] | null;
};

/** A review's photos and videos, ready for the thumbnails and viewer. */
const mediaOf = (r: PublicReview) => toMediaItems({
  photos: r.photoUrls, videos: r.videoUrls,
  author: r.reviewerName || 'Verified customer', rating: r.rating, comment: r.comment,
});

const ASPECTS: { key: 'quality' | 'punctuality' | 'value'; label: string }[] = [
  { key: 'quality', label: 'Quality of work' },
  { key: 'punctuality', label: 'Punctuality' },
  { key: 'value', label: 'Value for money' },
];

function fmtDate(d?: string | null) {
  if (!d) return null;
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

/**
 * Storefront reviews: big average + 5★…1★ breakdown + aspect averages, then the review list
 * with star filter, sort and the vendor's public replies. Renders an empty state when there are none.
 */
export default function ReviewsSection({ reviews, avgRating, ratingCount, businessName }: {
  reviews: PublicReview[]; avgRating?: number | null; ratingCount?: number | null; businessName: string;
}) {
  const [filter, setFilter] = useState<number | null>(null);
  const [sort, setSort] = useState<'recent' | 'high' | 'low'>('recent');
  const [showAll, setShowAll] = useState(false);
  const [withMedia, setWithMedia] = useState(false);
  const allMedia = useMemo(() => reviews.flatMap(mediaOf), [reviews]);
  const mediaCount = useMemo(() => reviews.filter(r => mediaOf(r).length > 0).length, [reviews]);

  const stats = useMemo(() => {
    const hist = [0, 0, 0, 0, 0, 0];
    reviews.forEach(r => { const s = Math.round(r.rating); if (s >= 1 && s <= 5) hist[s]++; });
    const n = reviews.length;
    const avg = n ? reviews.reduce((a, r) => a + r.rating, 0) / n : 0;
    const aspects = ASPECTS.map(a => {
      const vals = reviews.map(r => r[a.key]).filter((x): x is number => typeof x === 'number' && x > 0);
      return { ...a, avg: vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null, n: vals.length };
    }).filter(a => a.avg != null);
    return { hist, n, avg, aspects };
  }, [reviews]);

  // The listing's running average can include reviews older than the list (e.g. pre-storefront); prefer it.
  const total = Math.max(ratingCount ?? 0, stats.n);
  const avg = ratingCount && avgRating ? Number(avgRating) : stats.avg;

  const list = useMemo(() => {
    const l = reviews.filter(r => (!filter || Math.round(r.rating) === filter) && (!withMedia || mediaOf(r).length > 0));
    if (sort === 'high') l.sort((a, b) => b.rating - a.rating);
    else if (sort === 'low') l.sort((a, b) => a.rating - b.rating);
    else l.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
    return l;
  }, [reviews, filter, sort, withMedia]);
  const shown = showAll ? list : list.slice(0, 6);

  return (
    <section id="reviews" className="mb-12 scroll-mt-24">
      <h2 className="text-xl font-bold text-slate-900 mb-4">Reviews</h2>

      {total === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center gap-4">
          <Stars value={0} size="md" />
          <div>
            <p className="font-semibold text-slate-900">No reviews yet</p>
            <p className="text-sm text-slate-500">Book {businessName} and be the first to review. Only customers with a completed booking can leave a review.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-[200px_1fr_1fr] gap-6">
            <div className="text-center md:text-left">
              <p className="text-5xl font-extrabold text-slate-900 tracking-tight">{avg.toFixed(1)}</p>
              <div className="mt-1"><Stars value={avg} size="md" /></div>
              <p className="text-sm text-slate-500 mt-1">{total} review{total === 1 ? '' : 's'}</p>
            </div>
            <div className="space-y-1.5">
              {[5, 4, 3, 2, 1].map(s => {
                const c = stats.hist[s];
                const pct = stats.n ? (c / stats.n) * 100 : 0;
                return (
                  <button key={s} type="button" onClick={() => setFilter(filter === s ? null : s)} disabled={!c}
                    className={`w-full flex items-center gap-2 text-sm rounded-md px-1 py-0.5 ${filter === s ? 'bg-amber-50' : 'hover:bg-slate-50'} disabled:hover:bg-transparent disabled:cursor-default`}>
                    <span className="w-8 text-slate-700 font-medium">{s} ★</span>
                    <span className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <span className="block h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-8 text-right text-slate-500">{c}</span>
                  </button>
                );
              })}
            </div>
            {stats.aspects.length > 0 ? (
              <div className="space-y-3">
                {stats.aspects.map(a => (
                  <div key={a.key}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-700">{a.label}</span>
                      <span className="font-semibold text-slate-900">{a.avg!.toFixed(1)}</span>
                    </div>
                    <div className="mt-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <span className="block h-full bg-slate-800 rounded-full" style={{ width: `${(a.avg! / 5) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-500 self-center">
                Ratings come only from customers who booked and completed a job through BhramanKaro.
              </div>
            )}
          </div>

          {allMedia.length > 0 && (
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Photos and videos from customers ({allMedia.length})</h3>
              <ReviewMedia items={allMedia} max={6} size="lg" />
            </div>
          )}

          {stats.n > 0 && (
            <div className="mt-5 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-sm text-slate-600">
                {filter ? <>Showing {filter}★ reviews · <button className="font-semibold underline" onClick={() => setFilter(null)}>show all</button></> : `${stats.n} written review${stats.n === 1 ? '' : 's'}`}
              </p>
              {mediaCount > 0 && (
                <button type="button" aria-pressed={withMedia} onClick={() => setWithMedia(!withMedia)}
                  className={`ml-auto border rounded-full px-3 py-1.5 text-sm font-medium ${withMedia ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-800 hover:border-slate-500'}`}>
                  📷 With photos or videos ({mediaCount})
                </button>
              )}
              <select value={sort} onChange={e => setSort(e.target.value as any)}
                className="border border-slate-300 rounded-full px-3 py-1.5 text-sm bg-white text-slate-800">
                <option value="recent">Most recent</option>
                <option value="high">Highest rated</option>
                <option value="low">Lowest rated</option>
              </select>
            </div>
          )}

          <ul className="mt-4 divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl">
            {shown.map((r, i) => (
              <li key={i} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
                      {(r.reviewerName || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.reviewerName || 'Verified customer'}</p>
                      <p className="text-xs text-slate-500">
                        <span className="text-emerald-700 font-medium">✓ Verified booking</span>
                        {[r.eventType, fmtDate(r.date)].filter(Boolean).map(x => ` · ${x}`).join('')}
                      </p>
                    </div>
                  </div>
                  <Stars value={r.rating} size="sm" />
                </div>
                {r.comment && r.comment.trim()
                  ? <p className="text-sm text-slate-700 mt-3 whitespace-pre-wrap leading-relaxed">{r.comment}</p>
                  : <p className="text-xs text-slate-400 italic mt-3">Rated without a written review</p>}
                <div className="mt-3 empty:hidden"><ReviewMedia items={mediaOf(r)} max={5} /></div>
                {(r.quality || r.punctuality || r.value) && (
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                    {ASPECTS.filter(a => r[a.key]).map(a => (
                      <span key={a.key} className="inline-flex items-center gap-1.5">{a.label} <Stars value={r[a.key]!} size="xs" /></span>
                    ))}
                  </div>
                )}
                {r.vendorReply && (
                  <div className="mt-4 ml-4 sm:ml-12 border-l-2 border-slate-300 pl-4">
                    <p className="text-xs font-semibold text-slate-900">
                      Response from {businessName}
                      {r.vendorRepliedAt && <span className="font-normal text-slate-500"> · {fmtDate(r.vendorRepliedAt)}</span>}
                    </p>
                    <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{r.vendorReply}</p>
                  </div>
                )}
              </li>
            ))}
            {shown.length === 0 && stats.n > 0 && <li className="p-5 text-sm text-slate-500">No reviews match this filter.</li>}
            {stats.n === 0 && (
              <li className="p-5 text-sm text-slate-500">{total} customer{total === 1 ? '' : 's'} rated this partner without a written review.</li>
            )}
          </ul>
          {list.length > shown.length && (
            <button onClick={() => setShowAll(true)}
              className="mt-4 border border-slate-900 rounded-full px-5 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50">
              Show all {list.length} reviews
            </button>
          )}
        </>
      )}
    </section>
  );
}
