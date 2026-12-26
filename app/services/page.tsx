'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import LocalVendors from './_LocalVendors';
import ServiceGroups from './_ServiceGroups';
import EnquiryForm from '@/components/EnquiryForm';
import ServiceSearchBar from '@/components/search/ServiceSearchBar';
import { loadSavedLocation, searchHref, SearchLocation } from '@/lib/service-search';

function Tick() {
  return (
    <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

/** Popular-search chip; carries the visitor's last location so results open "near me". */
function PopularSearch({ label, type }: { label: string; type: string }) {
  const [loc, setLoc] = useState<SearchLocation | null>(null);
  useEffect(() => { setLoc(loadSavedLocation()); }, []);
  return (
    <Link
      href={searchHref({ type, ...(loc ?? {}) })}
      className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm text-slate-700 hover:border-slate-900 hover:text-slate-900 transition"
    >
      {label}
    </Link>
  );
}

const stats = [
  { value: '5,000+', label: 'Agreements Created' },
  { value: '15+', label: 'Partner Banks' },
  { value: '500+', label: 'Legal Cases Resolved' },
  { value: '100+', label: 'Interior Projects' },
];

const steps = [
  {
    num: '01',
    title: 'Choose a Service',
    desc: 'Select from our range of property services tailored to your needs.',
  },
  {
    num: '02',
    title: 'Provide Details',
    desc: 'Fill in the required information about your property and preferences.',
  },
  {
    num: '03',
    title: 'Expert Processing',
    desc: 'Our verified professionals handle everything end-to-end.',
  },
  {
    num: '04',
    title: 'Delivered to You',
    desc: 'Receive completed documents, reports, or finished projects on time.',
  },
];

export default function ServicesPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero — search first: what + where */}
      <section className="relative bg-white border-b border-slate-200">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#fff7ed_0%,_#ffffff_60%)]" />
        <div className="relative max-w-4xl mx-auto px-4 pt-12 pb-10 md:pt-20 md:pb-14 text-center">
          <p className="text-xs md:text-sm font-semibold tracking-[0.2em] uppercase text-orange-600 mb-3">BhramanKaro Services</p>
          <h1 className="text-[2rem] leading-[1.1] md:text-6xl font-extrabold tracking-tight text-slate-900">
            Find trusted local pros,<br className="hidden sm:block" /> right where you are.
          </h1>
          <p className="mt-4 text-base md:text-lg text-slate-600 max-w-2xl mx-auto">
            Cakes, decor, pandits, makeup, venues, carpenters and more. Verified partners who serve your city or pincode.
          </p>
          <div className="mt-8 text-left">
            <ServiceSearchBar size="hero" />
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {[
              { l: 'Birthday cake', t: 'CAKE_DESIGNER' },
              { l: 'Griha pravesh puja', t: 'PANDIT' },
              { l: 'Bridal makeup', t: 'MAKEUP_ARTIST' },
              { l: 'Wedding venue', t: 'VENUE' },
              { l: 'Wardrobe carpenter', t: 'CARPENTER' },
              { l: 'Tent house', t: 'TENT_HOUSE' },
            ].map(p => (
              <PopularSearch key={p.l} label={p.l} type={p.t} />
            ))}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Tick /> KYC-verified partners</span>
            <span className="inline-flex items-center gap-1.5"><Tick /> Secure payments</span>
            <span className="inline-flex items-center gap-1.5"><Tick /> Real reviews from customers</span>
          </div>
        </div>
      </section>

      <ServiceGroups />

      {/* Local vendors directory — all verified service-listing vendors */}
      <LocalVendors heading="Local vendors on BhramanKaro" sub="Verified independent partners across cakes, decor, pandits, performers and more." />

      {/* Stats */}
      <section className="bg-white border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <div className="text-3xl md:text-4xl font-bold text-orange-500 mb-1">{s.value}</div>
                <div className="text-sm text-gray-500">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 pt-14">
        <EnquiryForm />
      </div>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <h2 className="text-2xl md:text-3xl font-bold text-center text-slate-900 mb-12">How It Works</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {steps.map((step) => (
            <div key={step.num} className="text-center">
              <div className="w-12 h-12 rounded-full bg-orange-100 text-orange-600 font-bold text-lg flex items-center justify-center mx-auto mb-4">
                {step.num}
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">{step.title}</h3>
              <p className="text-sm text-gray-500">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust Badges */}
      <section className="bg-white border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="flex flex-wrap items-center justify-center gap-8 md:gap-16 text-gray-400">
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
              <span>Verified Professionals</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
              <span>Secure & Encrypted</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Timely Delivery</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
              </svg>
              <span>Dedicated Support</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
