import type { Metadata } from 'next';
import Link from 'next/link';
import TentArt from '@/components/tent/TentArt';
import { cityName } from '@/lib/service-seo';
import { TENT_CITIES } from '@/lib/tents';

const title = 'Tents for weddings and functions, city by city';
const description = 'Pick your city to see tent houses, what each function needs, and ask for a call back. Bihar, Kolkata, Bangalore, Hyderabad, Chennai and Delhi.';
export const metadata: Metadata = { title, description, alternates: { canonical: '/tent' }, openGraph: { type: 'website', url: '/tent', siteName: 'BhramanKaro', title, description, images: [{ url: '/tent/triveniganj.jpg', width: 1200, height: 630 }] } };

export default function TentIndex() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="max-w-2xl text-balance text-4xl font-extrabold leading-tight text-gray-900">{title}</h1>
      <p className="mt-2 max-w-2xl text-lg text-gray-700">Pick your city. You’ll see any tent houses we have there and what to ask for, and our team can call you back.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TENT_CITIES.map(c => (
          <li key={c.slug}>
            <Link href={`/tent/${c.slug}`} style={{ background: c.bg, color: c.ink }} className="block h-full rounded-2xl p-5 outline-offset-4 hover:underline">
              <span lang={c.lang} className="text-2xl font-extrabold">{c.name}</span>{c.lang === 'hi' && <span className="ml-2">{cityName(c.slug)}</span>}
              <TentArt city={c} className="mt-2 block h-auto w-full" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
