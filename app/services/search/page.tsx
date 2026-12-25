'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import EnquiryForm from '@/components/EnquiryForm';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import ServiceSearchBar from '@/components/search/ServiceSearchBar';
import {
  CATEGORY_BY_TYPE, SERVICE_CATEGORIES, SERVICE_SUBCATEGORIES, SearchLocation, currentPosition, formatFromPrice,
  saveLocation, searchHref, subCategory,
} from '@/lib/service-search';

type Card = {
  id: string; vendorSlug: string; serviceType: string; businessName: string; tagline?: string;
  heroImageUrl?: string; homeCity?: string; avgRating?: number; ratingCount?: number;
  completedBookingsCount?: number; trustTier?: string; outstationCapable?: boolean;
  deliveryRadiusKm?: number; bookingMode?: string; fromPricePaise?: number; priceUnit?: string;
  distanceKm?: number; match?: 'SERVED' | 'PARTIAL' | 'ON_REQUEST' | null; matchNote?: string; kind?: string | null;
};
type Result = {
  results: Card[]; total: number; facets: Record<string, number>;
  /** Count per sub-category of the chosen type; type/kind/q = what the search ran with (text may name a kind). */
  kinds?: Record<string, number>; type?: string | null; kind?: string | null; q?: string | null;
  location?: { label?: string; city?: string; pincode?: string; lat?: number; lng?: number } | null;
};

const SORTS = [
  { v: 'recommended', l: 'Recommended' },
  { v: 'distance', l: 'Nearest first' },
  { v: 'rating', l: 'Highest rated' },
  { v: 'price', l: 'Lowest price' },
];
const RATINGS = [{ v: '', l: 'Any' }, { v: '4', l: '4.0+' }, { v: '4.5', l: '4.5+' }];
const DISTANCES = [{ v: '', l: 'Any' }, { v: '5', l: '5 km' }, { v: '10', l: '10 km' }, { v: '25', l: '25 km' }, { v: '50', l: '50 km' }];

export default function ServiceSearchPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const type = sp.get('type');
  const kind = type ? sp.get('kind') : null;
  const q = sp.get('q');
  const where = sp.get('where') ?? undefined;
  const lat = sp.get('lat') ? Number(sp.get('lat')) : undefined;
  const lng = sp.get('lng') ? Number(sp.get('lng')) : undefined;
  const near = sp.get('near') ?? undefined;
  const date = sp.get('date') ?? '';
  const rating = sp.get('rating') ?? '';
  const top = sp.get('top') === '1';
  const travel = sp.get('travel') !== '0';
  const km = sp.get('km') ?? '';
  const sort = sp.get('sort') ?? 'recommended';
  const hasGeo = lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng);

  const location: SearchLocation | null = useMemo(() => (
    hasGeo ? { lat, lng, label: near || 'Near you' } : where ? { where, label: where } : null
  ), [hasGeo, lat, lng, near, where]);

  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [locErr, setLocErr] = useState('');

  const setParams = useCallback((patch: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => { if (v == null || v === '') next.delete(k); else next.set(k, v); });
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }, [sp, router, pathname]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFailed(false);
    api.searchServices({
      type, kind, q, where: hasGeo ? undefined : where, lat: hasGeo ? lat : undefined, lng: hasGeo ? lng : undefined,
      availableOn: date || undefined, minRating: rating || undefined, topRated: top || undefined,
      onRequest: travel ? undefined : false, maxKm: km || undefined, sort: sort === 'recommended' ? undefined : sort,
    })
      .then((r: Result) => { if (alive) setData(r); })
      .catch(() => { if (alive) { setFailed(true); setData(null); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [type, kind, q, where, lat, lng, hasGeo, date, rating, top, travel, km, sort]);

  // Remember the location for the next visit (this browser only).
  useEffect(() => {
    if (location) saveLocation(location);
  }, [location]);

  async function useMyLocation() {
    setLocErr('');
    try {
      const pos = await currentPosition();
      let label = 'Near you';
      try { const p = await api.locateServicesArea(pos.lat, pos.lng); if (p?.label) label = p.label; } catch { /* keep */ }
      router.replace(searchHref({ type, kind, q, lat: pos.lat, lng: pos.lng, label }), { scroll: false });
    } catch (e: any) {
      setLocErr(e.message);
    }
  }

  // What the search actually ran with: typing "banquet hall" comes back as VENUE / BANQUET_HALL.
  const effType = (loading ? type : data?.type ?? type) || null;
  const effKind = (loading ? kind : data ? data.kind ?? null : kind) || null;
  const effQ = loading ? q : data ? data.q ?? null : q;
  const cat = effType ? CATEGORY_BY_TYPE[effType] : null;
  const sub = subCategory(effType, effKind);
  const locLabel = data?.location?.label || near || where;
  const facetTotal = Object.values(data?.facets ?? {}).reduce((a, b) => a + b, 0);
  const chipTypes = SERVICE_CATEGORIES.filter(c => (data?.facets?.[c.type] ?? 0) > 0 || c.type === effType);
  const kindChips = SERVICE_SUBCATEGORIES.filter(s => s.type === effType && ((data?.kinds?.[s.kind] ?? 0) > 0 || s.kind === effKind));
  const kindTotal = data?.facets?.[effType ?? ''] ?? 0;
  const activeFilters = [date, rating, top ? '1' : '', !travel ? '1' : '', km].filter(Boolean).length;
  const what = (sub ? sub.plural : cat ? cat.plural : effQ ? `“${effQ}”` : 'service partners')
    + (effQ && (sub || cat) ? ` matching “${effQ}”` : '');

  const filters = (
    <FilterPanel
      sort={sort} date={date} rating={rating} top={top} travel={travel} km={km}
      hasLocation={!!location} setParams={setParams}
    />
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Search header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 pt-5 pb-4">
          <nav className="text-xs text-slate-500 mb-3 flex items-center gap-1.5">
            <Link href="/" className="hover:text-slate-900">Home</Link><span>›</span>
            <Link href="/services" className="hover:text-slate-900">Services</Link><span>›</span>
            <span className="text-slate-900 font-medium">Search</span>
          </nav>
          <ServiceSearchBar
            size="compact" type={effType} kind={effKind} q={effQ} location={location}
            onSearch={p => router.replace(searchHref(p), { scroll: false })}
          />
        </div>
        {/* Category chips */}
        <div className="max-w-6xl mx-auto px-4 pb-3 flex gap-2 overflow-x-auto scrollbar-hide">
          <Chip active={!effType} onClick={() => setParams({ type: null, kind: null, q: effType ? null : q })}>
            All{data && !loading ? ` · ${facetTotal}` : ''}
          </Chip>
          {(chipTypes.length ? chipTypes : SERVICE_CATEGORIES).map(c => (
            <Chip key={c.type} active={effType === c.type}
              onClick={() => setParams({ type: effType === c.type ? null : c.type, kind: null, q: null })}>
              <span className="mr-1">{c.emoji}</span>{c.label}
              {data?.facets?.[c.type] ? <span className="ml-1 text-slate-400">· {data.facets[c.type]}</span> : null}
            </Chip>
          ))}
        </div>
        {/* Sub-category chips (venue types) */}
        {kindChips.length > 0 && (
          <div className="max-w-6xl mx-auto px-4 pb-3 -mt-1 flex items-center gap-2 overflow-x-auto scrollbar-hide">
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400 mr-1">Type</span>
            <SubChip active={!effKind} onClick={() => setParams({ type: effType, kind: null, q: effQ })}>
              All {cat?.plural ?? ''}{kindTotal ? <span className="ml-1 opacity-60">· {kindTotal}</span> : null}
            </SubChip>
            {kindChips.map(s => (
              <SubChip key={s.kind} active={effKind === s.kind}
                onClick={() => setParams({ type: effType, kind: effKind === s.kind ? null : s.kind, q: effQ })}>
                {s.label}{data?.kinds?.[s.kind] ? <span className="ml-1 opacity-60">· {data.kinds[s.kind]}</span> : null}
              </SubChip>
            ))}
          </div>
        )}
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6 lg:grid lg:grid-cols-[250px_1fr] lg:gap-8">
        {/* Sidebar (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 bg-white rounded-2xl border border-slate-200 p-5">{filters}</div>
        </aside>

        <main>
          {/* Heading row */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {loading ? 'Searching…' : (
                  <>
                    {data?.total ?? 0} {what}
                    {locLabel ? <> near <span className="text-orange-600">{locLabel}</span></> : null}
                  </>
                )}
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                {location ? 'Verified partners who serve your area come first.' : 'Add your location to see who serves you.'}
              </p>
            </div>
            <button
              onClick={() => setSheet(true)}
              className="lg:hidden shrink-0 inline-flex items-center gap-1.5 border border-slate-300 bg-white rounded-full px-4 py-2 text-sm font-semibold text-slate-800"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M6 12h12M10 18h4" /></svg>
              Filters{activeFilters ? ` (${activeFilters})` : ''}
            </button>
          </div>

          {!location && (
            <div className="mb-5 rounded-2xl bg-blue-50 border border-blue-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <p className="font-semibold text-slate-900 text-sm">Where do you need it?</p>
                <p className="text-xs text-slate-600">We’ll show partners who serve your city or pincode, nearest first.</p>
                {locErr && <p className="text-xs text-rose-600 mt-1">{locErr}</p>}
              </div>
              <button onClick={useMyLocation} className="shrink-0 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-full px-4 py-2">
                Use my location
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-4">{[0, 1, 2].map(i => <SkeletonCard key={i} />)}</div>
          ) : failed ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <p className="font-semibold text-slate-900">Search isn’t responding right now.</p>
              <p className="text-sm text-slate-500 mt-1">Please try again in a minute.</p>
            </div>
          ) : data && data.results.length > 0 ? (() => {
            const local = data.results.filter(c => c.match !== 'ON_REQUEST');
            const travel = data.results.filter(c => c.match === 'ON_REQUEST');
            const split = sort === 'recommended' && travel.length > 0;
            return (
              <>
                {split && local.length === 0 && (
                  <div className="mb-4 rounded-2xl bg-amber-50 border border-amber-100 p-4 text-sm text-amber-900">
                    No partners are based in {locLabel || 'your area'} yet. These partners from nearby cities travel to you on request.
                  </div>
                )}
                <ul className="space-y-4">
                  {(split ? local : data.results).map(c => <ResultCard key={c.id} c={c} showType={!effType} />)}
                </ul>
                {split && (
                  <>
                    {local.length > 0 && (
                      <div className="mt-10 mb-4">
                        <h2 className="text-lg font-bold text-slate-900">Also available: partners from nearby cities</h2>
                        <p className="text-sm text-slate-500">Based within 300 km. They travel to you on request, so travel charges may apply.</p>
                      </div>
                    )}
                    <ul className="space-y-4">
                      {travel.map(c => <ResultCard key={c.id} c={c} showType={!effType} />)}
                    </ul>
                  </>
                )}
              </>
            );
          })() : (
            <>
            <EmptyState
              hasLocation={!!location} cat={sub?.plural ?? cat?.plural ?? null} landing={cat?.landing ?? null}
              filtersOn={activeFilters > 0}
              clearFilters={() => setParams({ date: null, rating: null, top: null, travel: null, km: null })}
              clearType={effType ? () => setParams({ type: null, kind: null, q: null }) : null}
              clearKind={effKind ? () => setParams({ type: effType, kind: null, q: effQ }) : null}
              allOfType={cat?.plural ?? null} />
            <div className="mt-6"><EnquiryForm key={effType ?? 'any'} need={effType ?? ''} city={location?.where ?? ''} /></div>
            </>
          )}

          {/* Pro CTA */}
          <div className="mt-10 rounded-2xl bg-slate-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1">
              <p className="text-lg font-bold">Are you a local pro?</p>
              <p className="text-sm text-white/70">Get bookings from customers near you. Free to list, pay only when you earn.</p>
            </div>
            <Link href="/become-a-partner" className="shrink-0 bg-white text-slate-900 font-bold rounded-full px-5 py-2.5 text-sm text-center hover:bg-slate-100">
              Join as a partner
            </Link>
          </div>
        </main>
      </div>

      {/* Mobile filter sheet */}
      {sheet && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSheet(false)} />
          <div className="absolute inset-x-0 bottom-0 bg-white rounded-t-3xl max-h-[85vh] overflow-auto p-5 pb-24">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <p className="text-lg font-bold text-slate-900">Filters</p>
              <button onClick={() => setSheet(false)} className="text-sm font-semibold text-slate-500">Close</button>
            </div>
            {filters}
            <div className="fixed inset-x-0 bottom-0 bg-white border-t border-slate-200 p-4">
              <button onClick={() => setSheet(false)} className="w-full bg-orange-500 text-white font-bold rounded-full py-3">
                Show {data?.total ?? 0} results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
        active ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500'}`}
    >
      {children}
    </button>
  );
}

function SubChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition ${
        active ? 'bg-orange-50 border-orange-400 text-orange-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'}`}
    >
      {children}
    </button>
  );
}

function FilterPanel({ sort, date, rating, top, travel, km, hasLocation, setParams }: {
  sort: string; date: string; rating: string; top: boolean; travel: boolean; km: string; hasLocation: boolean;
  setParams: (p: Record<string, string | null | undefined>) => void;
}) {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  return (
    <div className="space-y-6 text-sm">
      <div>
        <p className="font-semibold text-slate-900 mb-2">Sort by</p>
        <div className="space-y-1.5">
          {SORTS.filter(s => s.v !== 'distance' || hasLocation).map(s => (
            <label key={s.v} className="flex items-center gap-2.5 cursor-pointer text-slate-700">
              <input type="radio" name="sort" checked={sort === s.v} onChange={() => setParams({ sort: s.v === 'recommended' ? null : s.v })}
                className="accent-orange-500 w-4 h-4" />
              {s.l}
            </label>
          ))}
        </div>
      </div>

      <div>
        <p className="font-semibold text-slate-900 mb-2">Available on</p>
        <div className="flex gap-2">
          <input type="date" min={today} value={date} onChange={e => setParams({ date: e.target.value || null })}
            className="flex-1 min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-slate-800" />
          {date && <button onClick={() => setParams({ date: null })} className="text-xs font-semibold text-slate-500 hover:text-slate-900">Clear</button>}
        </div>
        <p className="text-xs text-slate-500 mt-1">Hides partners already booked that day.</p>
      </div>

      {hasLocation && (
        <div>
          <p className="font-semibold text-slate-900 mb-2">Distance</p>
          <div className="flex flex-wrap gap-1.5">
            {DISTANCES.map(d => (
              <button key={d.v} onClick={() => setParams({ km: d.v || null })}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${km === d.v ? 'bg-slate-900 border-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:border-slate-500'}`}>
                {d.l}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="font-semibold text-slate-900 mb-2">Rating</p>
        <div className="flex flex-wrap gap-1.5">
          {RATINGS.map(r => (
            <button key={r.v} onClick={() => setParams({ rating: r.v || null })}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${rating === r.v ? 'bg-slate-900 border-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:border-slate-500'}`}>
              {r.v ? '★ ' : ''}{r.l}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Toggle label="Top rated only" hint="Partners with a Verified or Top Rated badge" on={top} set={v => setParams({ top: v ? '1' : null })} />
        {hasLocation && (
          <Toggle label="Include partners who travel" hint="Based elsewhere but travel to you on request" on={travel} set={v => setParams({ travel: v ? null : '0' })} />
        )}
      </div>
    </div>
  );
}

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => set(!on)} className="w-full flex items-start justify-between gap-3 text-left">
      <span>
        <span className="block font-medium text-slate-800">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`mt-0.5 shrink-0 w-10 h-6 rounded-full p-0.5 transition ${on ? 'bg-orange-500' : 'bg-slate-300'}`}>
        <span className={`block w-5 h-5 bg-white rounded-full shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map(i => (
        <svg key={i} className={`w-3.5 h-3.5 ${value >= i - 0.25 ? 'text-amber-500' : 'text-slate-300'}`} viewBox="0 0 20 20" fill="currentColor">
          <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.75 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.17 0l-2.8 2.03c-.78.57-1.83-.2-1.53-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z" />
        </svg>
      ))}
    </span>
  );
}

function MatchBadge({ c }: { c: Card }) {
  if (!c.match) return null;
  if (c.match === 'SERVED') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
        Serves your area
      </span>
    );
  }
  if (c.match === 'PARTIAL') return <span className="text-xs font-semibold text-amber-700">Serves parts of your city: check your pincode</span>;
  return <span className="text-xs font-semibold text-slate-600">Travels to you on request</span>;
}

function ResultCard({ c, showType }: { c: Card; showType: boolean }) {
  const cat = CATEGORY_BY_TYPE[c.serviceType];
  const sub = subCategory(c.serviceType, c.kind);
  const price = formatFromPrice(c.fromPricePaise, c.priceUnit);
  const siteVisit = c.serviceType === 'CARPENTER' || c.serviceType === 'INTERIOR_DESIGNER';
  const href = `/services/storefront/${c.vendorSlug}`;
  const rating = c.avgRating != null ? Number(c.avgRating) : 0;
  return (
    <li className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 hover:shadow-lg transition overflow-hidden">
      <Link href={href} className="flex flex-col sm:flex-row">
        <div className="relative sm:w-56 shrink-0 aspect-[16/9] sm:aspect-auto sm:min-h-[11rem] bg-slate-100 overflow-hidden">
          {c.heroImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.heroImageUrl} alt={c.businessName} loading="lazy"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-5xl bg-gradient-to-br from-slate-100 to-slate-200">{cat?.emoji ?? '🏷️'}</div>
          )}
          {c.trustTier && c.trustTier !== 'LISTED' && (
            <span className="absolute top-3 left-3 text-[11px] font-bold bg-white/95 text-slate-900 rounded-full px-2.5 py-1 shadow-sm">
              {c.trustTier === 'TOP_RATED' ? '★ Top Rated' : '✓ Verified'}
            </span>
          )}
        </div>
        <div className="flex-1 p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
          <div className="flex-1 min-w-0">
            {(showType && cat) || sub ? (
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                {cat?.emoji} {showType && cat ? cat.label : null}{showType && cat && sub ? ' · ' : null}{sub?.label}
              </p>
            ) : null}
            <h2 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-orange-600 transition-colors">{c.businessName}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              {c.ratingCount ? (
                <>
                  <span className="font-bold text-slate-900">{rating.toFixed(1)}</span>
                  <Stars value={rating} />
                  <span className="text-slate-500">({c.ratingCount})</span>
                </>
              ) : (
                <span className="text-xs font-semibold text-blue-700 bg-blue-50 rounded-full px-2 py-0.5">New on BhramanKaro</span>
              )}
              {c.completedBookingsCount ? <span className="text-slate-500">· {c.completedBookingsCount} hires</span> : null}
            </div>
            {c.tagline && <p className="mt-2 text-sm text-slate-600 line-clamp-2">{c.tagline}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <MatchBadge c={c} />
              <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
                {c.distanceKm != null ? `${c.distanceKm < 1 ? '<1' : c.distanceKm.toFixed(c.distanceKm < 10 ? 1 : 0)} km away` : null}
                {c.distanceKm != null && c.homeCity ? ' · ' : null}
                {c.homeCity ? `Based in ${c.homeCity}` : null}
              </span>
            </div>
          </div>
          <div className="sm:w-40 shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-between gap-3 sm:text-right border-t sm:border-t-0 border-slate-100 pt-3 sm:pt-0">
            <div>
              {price ? (
                <>
                  <p className="text-[11px] text-slate-500">from</p>
                  <p className="text-lg font-bold text-slate-900 leading-tight">{price}</p>
                </>
              ) : siteVisit ? (
                <p className="text-sm font-semibold text-emerald-700">Free site visit request</p>
              ) : (
                <p className="text-sm text-slate-500">Price on request</p>
              )}
            </div>
            <span className="inline-flex items-center justify-center bg-orange-500 group-hover:bg-orange-600 text-white text-sm font-bold rounded-full px-5 py-2 transition whitespace-nowrap">
              {siteVisit || c.bookingMode === 'REQUEST_FIRST' ? 'Request a quote' : 'View profile'}
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col sm:flex-row overflow-hidden animate-pulse">
      <div className="sm:w-56 aspect-[16/9] sm:aspect-auto sm:h-44 bg-slate-200" />
      <div className="flex-1 p-5 space-y-3">
        <div className="h-5 w-1/2 bg-slate-200 rounded" />
        <div className="h-4 w-1/3 bg-slate-200 rounded" />
        <div className="h-4 w-3/4 bg-slate-100 rounded" />
      </div>
    </div>
  );
}

function EmptyState({ hasLocation, cat, landing, filtersOn, clearFilters, clearType, clearKind, allOfType }: {
  hasLocation: boolean; cat: string | null; landing: string | null; filtersOn: boolean;
  clearFilters: () => void; clearType: (() => void) | null; clearKind: (() => void) | null; allOfType: string | null;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center">
      <div className="w-14 h-14 rounded-full bg-orange-50 text-orange-500 flex items-center justify-center mx-auto mb-4 text-2xl">🔍</div>
      <p className="text-lg font-bold text-slate-900">
        No {cat ?? 'partners'} {hasLocation ? 'serve this area yet' : 'found'}
      </p>
      <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
        We’re adding verified partners every week. Try a nearby city, widen your filters, or tell us what you need below and we’ll look for someone.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {filtersOn && <button onClick={clearFilters} className="border border-slate-300 rounded-full px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500">Clear filters</button>}
        {clearKind && <button onClick={clearKind} className="border border-slate-300 rounded-full px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500">Show all {allOfType ?? 'types'}</button>}
        {clearType && <button onClick={clearType} className="border border-slate-300 rounded-full px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500">Show all services</button>}
        {landing && <Link href={landing} className="bg-orange-500 hover:bg-orange-600 text-white rounded-full px-4 py-2 text-sm font-bold">Book through BhramanKaro</Link>}
      </div>
    </div>
  );
}
