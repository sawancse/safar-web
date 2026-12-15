'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import NearYouStrip from '@/components/search/NearYouStrip';

// Landing for "site-visit" home services (V44): carpenters and interior designers.
// Customers pick a verified local partner, send a free request, the partner visits,
// measures and quotes; the customer pays a 10% advance only after accepting.

type Vendor = {
  id: string; businessName: string; vendorSlug: string; serviceType: string;
  tagline?: string; heroImageUrl?: string; homeCity?: string; cities?: string[];
  avgRating?: number; ratingCount?: number; trustTier?: string;
};

const TYPE_META: Record<string, { emoji: string; label: string }> = {
  CARPENTER:         { emoji: '🪚', label: 'Carpenter' },
  INTERIOR_DESIGNER: { emoji: '🛋️', label: 'Interior designer' },
};

export type HomeServiceLandingProps = {
  types: string[];                 // service types to list, first = primary
  eyebrow: string;
  title: string;
  subtitle: string;
  chips: string[];
  heroPhoto: string;
  joinHref: string;
  joinLabel: string;
  faq: { q: string; a: string }[];
};

export default function HomeServiceLanding(p: HomeServiceLandingProps) {
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [city, setCity] = useState('');
  const [type, setType] = useState('ALL');

  useEffect(() => {
    Promise.all(p.types.map(t => api.browseServiceListings({ serviceType: t }).catch(() => [])))
      .then(lists => setVendors(lists.flatMap(l => (Array.isArray(l) ? l : [])) as Vendor[]))
      .catch(() => setVendors([]));
  }, [p.types]);

  const cities = useMemo(() => Array.from(new Set((vendors ?? [])
    .flatMap(v => [v.homeCity, ...(v.cities ?? [])]).filter(Boolean) as string[])).sort(), [vendors]);
  const shown = (vendors ?? []).filter(v =>
    (type === 'ALL' || v.serviceType === type) &&
    (!city || v.homeCity === city || (v.cities ?? []).includes(city)));

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Hero */}
      <section className="relative overflow-hidden bg-stone-900 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.heroPhoto} alt="" className="absolute inset-0 w-full h-full object-cover opacity-35" />
        <div className="relative max-w-6xl mx-auto px-4 py-14 sm:py-20">
          <Link href="/services" className="text-white/70 hover:text-white text-sm">← Services</Link>
          <p className="mt-4 text-xs font-semibold tracking-[0.25em] uppercase text-amber-300">{p.eyebrow}</p>
          <h1 className="mt-2 text-3xl sm:text-5xl font-bold max-w-2xl leading-tight">{p.title}</h1>
          <p className="mt-4 text-white/85 max-w-xl">{p.subtitle}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {p.chips.map(c => <span key={c} className="text-xs bg-white/15 backdrop-blur px-3 py-1.5 rounded-full">{c}</span>)}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#partners" className="bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-full px-6 py-3 text-sm">
              Find a partner near you
            </a>
            <Link href={p.joinHref} className="bg-white/10 hover:bg-white/20 border border-white/30 rounded-full px-6 py-3 text-sm font-semibold">
              {p.joinLabel}
            </Link>
          </div>
        </div>
      </section>

      <NearYouStrip type={p.types[0]} />

      {/* How it works */}
      <section className="max-w-6xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { n: '1', t: 'Send a free request', b: 'Pick a partner, tell them what needs doing and when they can come. Nothing is charged.' },
            { n: '2', t: 'Site visit & quote', b: 'They visit, measure, and send you the final price with what it covers: sizes, material, finish.' },
            { n: '3', t: 'Pay 10% to start', b: 'Accept the quote and pay a 10% advance online. Pay the balance when the work is done.' },
          ].map(s => (
            <div key={s.n} className="bg-white rounded-2xl border border-stone-200 p-5">
              <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-amber-100 text-amber-800 font-bold text-sm">{s.n}</span>
              <h3 className="mt-3 font-semibold text-stone-900">{s.t}</h3>
              <p className="mt-1 text-sm text-stone-600">{s.b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Partners */}
      <section id="partners" className="max-w-6xl mx-auto px-4 pb-14 scroll-mt-20">
        <div className="flex items-end justify-between flex-wrap gap-3 mb-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.25em] uppercase text-amber-700">Verified local partners</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 mt-1">Who can help</h2>
          </div>
          <div className="flex gap-2">
            {p.types.length > 1 && (
              <select value={type} onChange={e => setType(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm">
                <option value="ALL">All partners</option>
                {p.types.map(t => <option key={t} value={t}>{TYPE_META[t]?.label ?? t}s</option>)}
              </select>
            )}
            {cities.length > 1 && (
              <select value={city} onChange={e => setCity(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm">
                <option value="">All cities</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
          </div>
        </div>

        {vendors === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map(i => <div key={i} className="h-64 rounded-2xl bg-stone-200 animate-pulse" />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center">
            <p className="text-4xl">{TYPE_META[p.types[0]]?.emoji ?? '🏠'}</p>
            <h3 className="mt-3 font-semibold text-stone-900">We&apos;re onboarding partners in your city</h3>
            <p className="mt-1 text-sm text-stone-600 max-w-md mx-auto">
              Call or WhatsApp <a href="tel:7367034295" className="font-semibold text-amber-700 underline">7367034295</a> with what you need,
              and we&apos;ll connect you with a verified partner.
            </p>
            <Link href={p.joinHref} className="inline-block mt-4 text-sm font-semibold text-amber-700 hover:underline">{p.joinLabel} →</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {shown.map(v => (
              <Link key={v.id} href={`/services/storefront/${v.vendorSlug}`}
                className="group bg-white rounded-2xl overflow-hidden border border-stone-200 hover:shadow-xl hover:border-amber-300 transition-all">
                <div className="aspect-[16/10] overflow-hidden bg-stone-100">
                  {v.heroImageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={v.heroImageUrl} alt={v.businessName} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    : <div className="w-full h-full flex items-center justify-center text-5xl">{TYPE_META[v.serviceType]?.emoji ?? '🏠'}</div>}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-stone-900 truncate">{v.businessName}</p>
                    {v.trustTier && v.trustTier !== 'LISTED' && (
                      <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                        {v.trustTier === 'TOP_RATED' ? '★ Top Rated' : '✓ Verified'}
                      </span>
                    )}
                  </div>
                  {v.tagline && <p className="text-xs text-stone-500 mt-0.5 truncate">{v.tagline}</p>}
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-stone-500">
                    <span>{TYPE_META[v.serviceType]?.emoji} {TYPE_META[v.serviceType]?.label}</span>
                    {v.homeCity && <span>📍 {v.homeCity}</span>}
                    {(v.ratingCount ?? 0) > 0 && <span className="text-amber-600 font-semibold">★ {Number(v.avgRating).toFixed(1)} ({v.ratingCount})</span>}
                  </div>
                  <span className="inline-block mt-3 text-xs font-bold text-amber-700">Request a site visit →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-4 pb-16">
        <h2 className="text-xl font-bold text-stone-900 mb-4">Questions</h2>
        <div className="space-y-2">
          {p.faq.map(f => (
            <details key={f.q} className="bg-white rounded-xl border border-stone-200 px-4 py-3">
              <summary className="font-medium text-stone-900 cursor-pointer">{f.q}</summary>
              <p className="mt-2 text-sm text-stone-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
