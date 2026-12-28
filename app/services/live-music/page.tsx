'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { youTubeVideos } from '@/lib/youtube';
import { GENRES } from './catalog';
import { lowest } from '@/lib/fixed-prices';
import { useFixedPrices } from '@/lib/useFixedPrices';
import NearYouStrip from "@/components/search/NearYouStrip";

const INR = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;

const FAQ = [
  { q: 'How soon will I know if the singer is available?', a: 'Send your date, city and genre. We let you know as soon as an artist accepts, and you pay the advance only after that.' },
  { q: 'Do they bring their own sound equipment?',         a: 'Yes if you pick "With Sound Equipment" — mic, speaker, mixer and amp are included. Pick "Without" if you have your own PA or the venue provides it.' },
  { q: 'What about overtime?',                              a: 'Base charge covers a 2-hour performance. Beyond that, overtime is ₹16.5 per minute (≈ ₹1,000/hour).' },
  { q: 'Is the advance refundable?',                        a: '60% advance locks the singer once they accept. Cancellations up to 12 hours after confirmation are fully refundable. After that advance is non-refundable.' },
];

type RealArtist = {
  id: string; businessName: string; vendorSlug: string; homeCity?: string; cities?: string[];
  aboutMd?: string; tagline?: string; heroImageUrl?: string; outstationCapable?: boolean;
  avgRating?: number; ratingCount?: number;
};

const sameAsName = (text: string | undefined, name: string) => {
  const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
  return !text || !n(text) || n(text) === n(name);
};

export default function LiveMusicLandingPage() {
  const prices = useFixedPrices();
  // Verified singers / bands on the platform: real numbers and real performance videos only.
  const [artists, setArtists] = useState<RealArtist[]>([]);
  useEffect(() => {
    api.browseServiceListings({ serviceType: 'SINGER' })
      .then((v: any) => setArtists(Array.isArray(v) ? v : []))
      .catch(() => setArtists([]));
  }, []);
  const cityNames = Array.from(new Set(artists.flatMap(a => [a.homeCity, ...(a.cities ?? [])])
    .filter((c): c is string => !!c && !!c.trim())
    .map(c => c.trim().replace(/\b\w/g, ch => ch.toUpperCase()))));
  const videos = artists.flatMap(a => youTubeVideos(a.aboutMd, 3).map(v => ({ ...v, artist: a }))).slice(0, 6);
  const faq = [
    ...FAQ.slice(0, 3),
    {
      q: 'Which cities do you cover?',
      a: cityNames.length
        ? `Verified artists are based in ${cityNames.join(', ')}, and some travel outstation. Enter your city when you book and we'll tell you who can come.`
        : 'Enter your city when you book and we\'ll tell you which artists can come.',
    },
    ...FAQ.slice(3),
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Breadcrumb */}
      <div className="bg-gray-50 border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 text-xs text-gray-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-orange-500">Home</Link>
          <span>›</span>
          <Link href="/services" className="hover:text-orange-500">Services</Link>
          <span>›</span>
          <span className="text-gray-900 font-medium">Live Music</span>
        </div>
      </div>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-amber-100 via-orange-50 to-red-50">
        <div className="absolute -right-20 -top-20 w-96 h-96 bg-amber-200/40 rounded-full blur-3xl" />
        <div className="absolute -left-20 -bottom-20 w-96 h-96 bg-orange-200/40 rounded-full blur-3xl" />
        <div className="max-w-6xl mx-auto px-4 pt-12 pb-14 sm:pt-16 sm:pb-20 relative">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.25em] text-amber-700 uppercase mb-3">Sufi · Classical · Bollywood · Band</p>
              <h1 className="text-4xl sm:text-6xl font-bold text-gray-900 tracking-tight leading-[1.05]">
                Book a Singer
              </h1>
              <p className="mt-4 text-base sm:text-lg text-gray-700">
                Live music for shaadi ka ghar, sangeet, reception, anniversary or cocktail night. Our platform matches a vetted singer based on genre and date.
                <span className="font-semibold text-amber-700"> {`₹${(lowest(prices, 'GENRE', GENRES, 'basePaise') / 100).toLocaleString('en-IN')}`} onwards.</span>
              </p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700">
                <span>✓ Sound equipment optional</span>
                <span>✓ 10 genres</span>
                <span>✓ Verified artists</span>
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/services/live-music/order" className="bg-amber-600 hover:bg-amber-700 text-white rounded-full px-6 py-3 text-sm font-bold shadow-lg shadow-amber-600/25 transition">
                  Check Availability →
                </Link>
                <a href="#gallery" className="bg-white border border-gray-200 text-gray-800 rounded-full px-6 py-3 text-sm font-semibold hover:bg-gray-50 transition">
                  Browse singers
                </a>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
                {[
                  ...(artists.length ? [{ n: String(artists.length), l: artists.length === 1 ? 'Verified artist' : 'Verified artists' }] : []),
                  ...(cityNames.length ? [{ n: String(cityNames.length), l: cityNames.length === 1 ? 'City' : 'Cities' }] : []),
                  { n: String(GENRES.length), l: 'Genres' },
                ].map(s => (
                  <div key={s.l}>
                    <p className="text-xl font-bold text-gray-900">{s.n}</p>
                    <p className="text-[11px] text-gray-500 uppercase tracking-wide">{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative aspect-square rounded-3xl overflow-hidden shadow-2xl hidden md:block bg-gradient-to-br from-amber-200 to-orange-300 flex items-center justify-center">
              <span className="absolute inset-0 flex items-center justify-center text-9xl opacity-30">🎤</span>
              <img src="https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=1000&auto=format&fit=crop"
                   alt="Live singer with band"
                   onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                   className="absolute inset-0 w-full h-full object-cover" />
              {artists.length > 0 && (
                <div className="absolute top-4 left-4 bg-white/95 backdrop-blur rounded-full px-3 py-1 text-xs font-bold text-gray-800 flex items-center gap-1">
                  <span>🎤</span> {artists.length} verified {artists.length === 1 ? 'artist' : 'artists'}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Genres: go straight to the request form with the genre chosen */}
      <section id="gallery" className="sticky top-0 bg-white border-b z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex gap-2 overflow-x-auto">
          <span className="shrink-0 self-center text-xs font-semibold text-gray-500 mr-1">Pick a genre:</span>
          {GENRES.map(g => (
            <Link key={g.key} href={`/services/live-music/order?genre=${g.key}`}
              className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition bg-gray-100 text-gray-700 hover:bg-amber-50 hover:text-amber-700">
              {g.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Our artists: real verified singers and bands on BhramanKaro */}
      <section className="max-w-6xl mx-auto px-4 py-12 sm:py-16">
        {artists.length > 0 && (
          <>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">Our verified artists</h2>
              <p className="text-sm text-gray-500 mt-1">Open an artist to watch their videos, see packages and book them directly.</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {artists.map(a => {
                const name = a.businessName.trim();
                const blurb = [a.tagline, a.aboutMd?.replace(/https?:\/\/\S+/g, '').trim()].find(t => !sameAsName(t, name));
                const where = Array.from(new Set([a.homeCity, ...(a.cities ?? [])].filter((c): c is string => !!c && !!c.trim())
                  .map(c => c.trim().replace(/\b\w/g, ch => ch.toUpperCase()))));
                return (
                  <Link key={a.id} href={`/services/storefront/${a.vendorSlug}`}
                    className="group bg-white rounded-2xl overflow-hidden border border-gray-100 hover:shadow-xl hover:border-amber-200 transition-all">
                    <div className="aspect-square overflow-hidden relative bg-gradient-to-br from-amber-100 via-orange-100 to-red-100 flex items-center justify-center">
                      <span className="text-6xl opacity-40">🎤</span>
                      {a.heroImageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.heroImageUrl} alt={name} loading="lazy"
                          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      )}
                      <span className="absolute top-2 right-2 bg-white/95 backdrop-blur rounded-full px-2 py-0.5 text-[10px] font-bold text-gray-800">
                        {a.ratingCount && a.ratingCount > 0 && a.avgRating ? `⭐ ${Number(a.avgRating).toFixed(1)} (${a.ratingCount})` : '✓ Verified'}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-bold text-gray-900 truncate">{name}</p>
                      {where.length > 0 && <p className="text-[11px] text-amber-700 font-semibold truncate">{where.slice(0, 3).join(', ')}</p>}
                      {blurb && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2 leading-snug">{blurb}</p>}
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[10px] text-gray-400">{a.outstationCapable ? 'Travels outstation' : ''}</span>
                        <span className="text-[11px] text-amber-600 font-bold">View & book →</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-10 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-2xl p-6 sm:p-8 text-center">
          <h3 className="text-xl sm:text-2xl font-bold">Know the genre you want?</h3>
          <p className="mt-2 text-white/90 text-sm">Skip browsing — share your occasion, date and genre. We'll tell you as soon as a matching singer accepts.</p>
          <Link href="/services/live-music/order" className="inline-block mt-4 bg-white text-amber-600 rounded-full px-6 py-2.5 text-sm font-bold hover:bg-amber-50 transition">
            Check availability →
          </Link>
        </div>
      </section>

      {/* Local vendors */}
      <NearYouStrip type="SINGER" />

      {/* How it works — availability-first flow (no instant pay) */}
      <section className="bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 py-14 sm:py-16">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">How it works</h2>
            <p className="text-sm text-gray-500 mt-2">We check availability first, then you pay — no upfront risk.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[
              { n: '1', icon: '🎶', title: 'Pick genre & date',   body: 'Occasion, date, arrival time, genre and sound-equipment preference.' },
              { n: '2', icon: '🔍', title: 'We check availability',body: 'A matching singer for your city and date accepts your request. Then you pay the advance.' },
              { n: '3', icon: '🔒', title: 'Pay 60% advance',     body: 'Only after singer accepts. Balance on event day.' },
              { n: '4', icon: '🎤', title: 'Live performance',    body: 'Singer arrives on time, performs for 2 hours (extendable).' },
            ].map(s => (
              <div key={s.n} className="bg-white rounded-2xl p-5 text-center border border-gray-100">
                <span className="text-3xl block mb-2">{s.icon}</span>
                <p className="text-[10px] text-amber-600 font-bold tracking-[0.2em]">STEP {s.n}</p>
                <p className="font-semibold text-gray-900 mt-1">{s.title}</p>
                <p className="text-xs text-gray-500 mt-1.5 leading-snug">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Real performances (from verified artists' own videos) */}
      {videos.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 py-14 sm:py-16">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold tracking-[0.25em] text-amber-600 uppercase mb-2">Watch before you book</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">Real performances by our artists</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {videos.map(v => (
              <div key={v.id}>
                <div className={`relative overflow-hidden rounded-2xl bg-black ${v.short ? 'aspect-[9/16]' : 'aspect-video'}`}>
                  <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}`} title={`${v.artist.businessName.trim()} performance`}
                    loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
                    className="absolute inset-0 w-full h-full border-0" />
                </div>
                <Link href={`/services/storefront/${v.artist.vendorSlug}`} className="block mt-2 text-sm font-semibold text-gray-900 hover:text-amber-700">
                  {v.artist.businessName.trim()} →
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Why book here (facts, no ratings until real reviews exist) */}
      <section className="max-w-6xl mx-auto px-4 pb-14 sm:pb-16">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: '🪪', title: 'Checked before listing', body: 'Every artist submits ID and business details, and our team reviews their page before it goes live.' },
            { icon: '🎬', title: 'Watch real performances', body: 'See the artist\'s own videos and packages on their page before you book.' },
            { icon: '🔒', title: 'Pay after they accept', body: 'Send your request first. You pay the advance only once an artist has accepted your date.' },
          ].map(f => (
            <div key={f.title} className="bg-white border border-gray-100 rounded-2xl p-5">
              <p className="text-2xl mb-2">{f.icon}</p>
              <p className="text-sm font-bold text-gray-900">{f.title}</p>
              <p className="text-sm text-gray-600 mt-1 leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-gray-50">
        <div className="max-w-3xl mx-auto px-4 py-14 sm:py-16">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 text-center mb-8">Frequently asked</h2>
          <div className="space-y-2">
            {faq.map((f, i) => (
              <details key={i} className="bg-white rounded-xl border border-gray-100 group">
                <summary className="px-5 py-4 cursor-pointer flex items-center justify-between text-sm font-semibold text-gray-900 list-none">
                  {f.q}
                  <span className="text-amber-600 group-open:rotate-45 transition-transform text-xl leading-none">+</span>
                </summary>
                <div className="px-5 pb-4 text-sm text-gray-600 leading-relaxed">{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white">
        <div className="max-w-5xl mx-auto px-4 py-14 sm:py-20 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold">Ready to book?</h2>
          <p className="mt-3 text-white/90 max-w-xl mx-auto">{GENRES.length} genres · watch real performances · pay the advance only after an artist accepts.</p>
          <Link href="/services/live-music/order" className="inline-block mt-6 bg-white text-amber-600 rounded-full px-7 py-3 text-sm font-bold shadow-xl hover:bg-amber-50 transition">
            Check availability →
          </Link>
          <p className="mt-4 text-xs text-white/80">Or call <a href="tel:7367034295" className="underline font-semibold">7367034295</a> for help</p>
        </div>
      </section>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t shadow-xl p-3 md:hidden z-30">
        <Link href="/services/live-music/order" className="block w-full bg-amber-600 hover:bg-amber-700 text-white text-center rounded-xl py-3 text-sm font-bold transition">
          Check Availability →
        </Link>
      </div>
    </div>
  );
}
