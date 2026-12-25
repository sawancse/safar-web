'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { TENT_CITIES } from '@/lib/tents';
import LocalVendors from '../_LocalVendors';
import NearYouStrip from "@/components/search/NearYouStrip";

const TENT_TYPES = [
  { emoji: '⛺', title: 'Waterproof pandal',  body: 'Covered seating for monsoon and winter weddings, with side walls and flooring.' },
  { emoji: '🎪', title: 'Shamiana',           body: 'Classic printed shamiana for haldi, mehendi, jagrata and family functions.' },
  { emoji: '🏗️', title: 'German hanger',      body: 'Aluminium-frame hangers for large receptions, with no poles in the middle.' },
  { emoji: '🛕', title: 'Mandap & stage',     body: 'Wedding mandap, varmala stage and sofa seating for the couple.' },
];

const SUPPLIES = ['Chairs & tables', 'Lighting', 'Generator', 'Coolers, fans, heaters', 'Carpets & flooring', 'Catering counters', 'Crockery'];

const STEPS = [
  { n: 1, title: 'Pick a tent house', body: 'Compare verified tent houses in your city, their packages and prices.' },
  { n: 2, title: 'Send a request',    body: 'Choose the packages and your function date. The tent house confirms the date.' },
  { n: 3, title: 'Pay the advance',   body: 'Pay a small advance online to lock the booking. The balance goes to the vendor.' },
  { n: 4, title: 'Setup & take-down', body: 'Their crew sets up before your function and takes it down after.' },
];

export default function TentHousePage() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    api.browseServiceListings({ serviceType: 'TENT_HOUSE' })
      .then((v: any) => setCount(Array.isArray(v) ? v.length : 0))
      .catch(() => setCount(0));
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <div className="bg-gray-50 border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 text-xs text-gray-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-orange-500">Home</Link>
          <span>›</span>
          <Link href="/services" className="hover:text-orange-500">Services</Link>
          <span>›</span>
          <span className="text-gray-900 font-medium">Tent House</span>
        </div>
      </div>

      <section className="bg-gradient-to-br from-orange-50 via-amber-50 to-white">
        <div className="max-w-6xl mx-auto px-4 pt-12 pb-14 sm:pt-16 sm:pb-16">
          <p className="text-xs font-semibold tracking-[0.25em] text-orange-700 uppercase mb-3">Pandal · Shamiana · German hanger · Mandap</p>
          <h1 className="text-4xl sm:text-6xl font-bold text-gray-900 tracking-tight leading-[1.05]">Tent House</h1>
          <p className="mt-4 max-w-2xl text-base sm:text-lg text-gray-700">
            Book a tent house for your wedding or function: the tent, chairs, lighting and generator, set up and taken down by their crew.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700">
            <span>✓ Verified local tent houses</span>
            <span>✓ Date confirmed before you pay</span>
            <span>✓ Setup &amp; take-down included</span>
          </div>
        </div>
      </section>

      <NearYouStrip type="TENT_HOUSE" />

      <LocalVendors serviceType="TENT_HOUSE" heading="Tent houses near you" sub="Open a tent house to see its packages and book a date." accentText="text-orange-600" showPrices />

      {count === 0 && (
        <section className="max-w-6xl mx-auto px-4 py-10">
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-6 text-center">
            <p className="text-lg font-semibold text-gray-900">Tent houses are joining BhramanKaro</p>
            <p className="text-sm text-gray-600 mt-1">
              None are live in your city yet. Run a tent house? <Link href="/vendor/onboard/tent-house" className="text-orange-600 font-semibold">Register here</Link>.
            </p>
          </div>
        </section>
      )}

      <section className="max-w-6xl mx-auto px-4 py-12">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">What you can book</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {TENT_TYPES.map(t => (
            <div key={t.title} className="rounded-2xl border border-gray-100 p-5 bg-white">
              <div className="text-3xl">{t.emoji}</div>
              <p className="mt-3 font-semibold text-gray-900">{t.title}</p>
              <p className="text-sm text-gray-500 mt-1">{t.body}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-gray-600">
          <span className="font-semibold text-gray-800">Also from most tent houses:</span> {SUPPLIES.join(' · ')}
        </p>
      </section>

      <section className="max-w-6xl mx-auto px-4 pb-12">
        <h2 className="text-2xl font-bold text-gray-900">Tents in your city</h2>
        <ul className="mt-2 flex flex-wrap gap-x-5">
          {TENT_CITIES.map(c => <li key={c.slug}><Link href={`/tent/${c.slug}`} lang={c.lang} className="inline-flex min-h-11 items-center text-[#003B95] underline underline-offset-4">{c.name}</Link></li>)}
        </ul>
      </section>

      <section className="bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 py-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">How it works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {STEPS.map(s => (
              <div key={s.n} className="rounded-2xl bg-white border border-gray-100 p-5">
                <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-orange-500 text-white text-sm font-bold">{s.n}</span>
                <p className="mt-3 font-semibold text-gray-900">{s.title}</p>
                <p className="text-sm text-gray-500 mt-1">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-12 text-center">
        <p className="text-lg font-semibold text-gray-900">Run a tent house?</p>
        <p className="text-sm text-gray-600 mt-1">List your packages and get wedding bookings in your city.</p>
        <Link href="/vendor/onboard/tent-house" className="inline-block mt-4 bg-orange-500 hover:bg-orange-600 text-white rounded-full px-6 py-2.5 text-sm font-bold transition">
          Register your tent house
        </Link>
      </section>
    </div>
  );
}
