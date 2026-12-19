'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { MODES, DriverMode, CAR_TYPES } from './catalog';
import LocalVendors from '../_LocalVendors';
import NearYouStrip from "@/components/search/NearYouStrip";

const FAQ = [
  { q: 'Whose car is it?',                    a: 'Yours. Our driver drives your car, so you choose the car and it stays in your name. Need a car as well? Book a cab instead.' },
  { q: 'Who pays for fuel, tolls and parking?', a: 'You do, directly as you go. The driver fee covers the driver only. For outstation trips, the night allowance covers the driver\'s food and stay.' },
  { q: 'Are drivers verified?',               a: 'Every driver partner uploads a valid driving licence and a police verification certificate before going live, along with Aadhaar and PAN.' },
  { q: 'What if I need the driver longer?',   a: 'Ask the driver on the day. Extra in-city hours are billed at ₹125 an hour per driver and settled with the balance.' },
  { q: 'Is there a night charge?',            a: 'In-city shifts that start before 6 am or run past 10 pm add ₹200 per driver, to cover the driver\'s late travel home.' },
  { q: 'Is the advance refundable?',          a: 'Cancel within 12 hours of booking for a full refund of the 60% advance. After that, the advance is non-refundable.' },
];

function DriverHireLandingPageContent() {
  const search = useSearchParams();
  const router = useRouter();
  const modeKey = (search.get('mode') as DriverMode | null) ?? 'local';
  const spec = MODES[modeKey] ?? MODES.local;
  const bookHref = `/services/driver-hire/order?mode=${spec.key}`;

  return (
    <div className="min-h-screen bg-white">
      <div className="bg-gray-50 border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 text-xs text-gray-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-orange-500">Home</Link>
          <span>›</span>
          <Link href="/services" className="hover:text-orange-500">Services</Link>
          <span>›</span>
          <span className="text-gray-900 font-medium">Hire a driver</span>
        </div>
      </div>

      {/* Mode switcher */}
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex gap-2 overflow-x-auto">
          {Object.values(MODES).map(m => (
            <button key={m.key} onClick={() => router.push(`/services/driver-hire?mode=${m.key}`)}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition flex items-center gap-1.5 ${modeKey === m.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
              <span>{m.icon}</span> {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-indigo-100 via-slate-50 to-sky-50">
        <div className="max-w-6xl mx-auto px-4 pt-12 pb-14 sm:pt-16 sm:pb-20 relative">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.25em] text-indigo-600 uppercase mb-3">Your car · Our driver</p>
              <h1 className="text-4xl sm:text-6xl font-bold text-gray-900 tracking-tight leading-[1.05]">
                Hire a driver
              </h1>
              <p className="mt-4 text-base sm:text-lg text-gray-700">
                {spec.tagline}
                <span className="font-semibold text-indigo-600"> {spec.priceLine}.</span>
              </p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700">
                <span>✓ Licence &amp; police verified</span>
                <span>✓ Manual or automatic</span>
                <span>✓ OTP check-in</span>
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={bookHref} className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-6 py-3 text-sm font-bold shadow-lg transition">
                  Book a driver →
                </Link>
                <a href="#details" className="bg-white border border-gray-200 text-gray-800 rounded-full px-6 py-3 text-sm font-semibold hover:bg-gray-50 transition">
                  What&apos;s included
                </a>
              </div>
            </div>
            <div className="relative aspect-square rounded-3xl overflow-hidden shadow-2xl hidden md:block bg-gradient-to-br from-gray-200 to-gray-300">
              <span className="absolute inset-0 flex items-center justify-center text-9xl opacity-30">🚗</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={spec.heroPhoto} alt={spec.label}
                   onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                   className="absolute inset-0 w-full h-full object-cover" />
            </div>
          </div>
        </div>
      </section>

      {/* What's included + pricing */}
      <section id="details" className="max-w-6xl mx-auto px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">What&apos;s included</h2>
            <p className="text-sm text-gray-500 mt-1">{spec.label}, {spec.short.toLowerCase()}:</p>
            <ul className="mt-5 space-y-3">
              {spec.inclusions.map((inc, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">✓</span>
                  <span className="text-sm text-gray-700">{inc}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-gray-500">Not included: fuel, tolls, parking, state permits. You pay these directly.</p>
          </div>
          <div className="bg-gray-50 rounded-2xl p-6">
            <h3 className="font-bold text-gray-900">Pricing per driver</h3>
            <table className="mt-3 w-full text-sm">
              <tbody className="divide-y divide-gray-200">
                <tr><td className="py-2 text-gray-600">In-city, first 4 hours</td><td className="py-2 text-right font-semibold">₹599</td></tr>
                <tr><td className="py-2 text-gray-600">Each extra hour (up to 12)</td><td className="py-2 text-right font-semibold">₹125</td></tr>
                <tr><td className="py-2 text-gray-600">Before 6 am or past 10 pm</td><td className="py-2 text-right font-semibold">+ ₹200</td></tr>
                <tr><td className="py-2 text-gray-600">Outstation, per day</td><td className="py-2 text-right font-semibold">₹1,299</td></tr>
                <tr><td className="py-2 text-gray-600">Outstation, per night away</td><td className="py-2 text-right font-semibold">+ ₹300</td></tr>
                <tr><td className="py-2 text-gray-600">Luxury cars</td><td className="py-2 text-right font-semibold">+ 25%</td></tr>
              </tbody>
            </table>
            <p className="mt-3 text-[11px] text-gray-500">Plus 18% GST. Pay 60% to book; the balance on the day.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {CAR_TYPES.map(c => (
                <span key={c.key} className="text-xs bg-white border border-gray-200 text-gray-700 rounded-full px-3 py-1">{c.label}</span>
              ))}
            </div>
            <Link href={bookHref} className="inline-block mt-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-5 py-2.5 text-sm font-bold transition">
              Check the price for your trip →
            </Link>
          </div>
        </div>
      </section>

      <NearYouStrip type="DRIVER_HIRE" />

      <LocalVendors serviceType="DRIVER_HIRE" heading="Or book a driver partner: car with driver too"
        sub="Partners set their own rates: per km or daily rental, with or without fuel. Send a request with an estimate; the partner confirms, then you pay. The final bill uses the odometer."
        accentText="text-indigo-600" />

      {/* How it works */}
      <section className="bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 py-14 sm:py-16">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">How it works</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[
              { n: '1', icon: '🚗', title: 'Tell us the trip',   body: 'In-city hours or outstation days, your car type and gearbox.' },
              { n: '2', icon: '🗓️', title: 'Pickup date + time', body: 'And where the driver should meet you.' },
              { n: '3', icon: '🔒', title: 'Pay 60% advance',    body: 'Secures the driver. Balance on the day.' },
              { n: '4', icon: '🔑', title: 'Driver arrives',     body: 'Share the OTP, hand over the keys, sit back.' },
            ].map(s => (
              <div key={s.n} className="bg-white rounded-2xl p-5 text-center border border-gray-100">
                <span className="text-3xl block mb-2">{s.icon}</span>
                <p className="text-[10px] text-indigo-600 font-bold tracking-[0.2em]">STEP {s.n}</p>
                <p className="font-semibold text-gray-900 mt-1">{s.title}</p>
                <p className="text-xs text-gray-500 mt-1.5 leading-snug">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-4 py-14 sm:py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 text-center mb-8">Frequently asked</h2>
        <div className="space-y-2">
          {FAQ.map((f, i) => (
            <details key={i} className="bg-white rounded-xl border border-gray-100 group">
              <summary className="px-5 py-4 cursor-pointer flex items-center justify-between text-sm font-semibold text-gray-900 list-none">
                {f.q}
                <span className="text-indigo-600 group-open:rotate-45 transition-transform text-xl leading-none">+</span>
              </summary>
              <div className="px-5 pb-4 text-sm text-gray-600 leading-relaxed">{f.a}</div>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-indigo-600 text-white">
        <div className="max-w-5xl mx-auto px-4 py-14 sm:py-20 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold">Need a driver?</h2>
          <p className="mt-3 text-white/90 max-w-xl mx-auto">Verified drivers for your own car, by the hour or by the day.</p>
          <Link href={bookHref} className="inline-block mt-6 bg-white text-gray-900 rounded-full px-7 py-3 text-sm font-bold shadow-xl hover:bg-gray-100 transition">
            Book a driver →
          </Link>
          <p className="mt-4 text-xs text-white/80">Or call <a href="tel:7367034295" className="underline font-semibold">7367034295</a></p>
        </div>
      </section>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t shadow-xl p-3 md:hidden z-30">
        <Link href={bookHref} className="block w-full bg-indigo-600 hover:bg-indigo-700 text-white text-center rounded-xl py-3 text-sm font-bold transition">
          Book a driver →
        </Link>
      </div>
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it
export default function DriverHireLandingPage() {
  return (
    <Suspense fallback={null}>
      <DriverHireLandingPageContent />
    </Suspense>
  );
}
