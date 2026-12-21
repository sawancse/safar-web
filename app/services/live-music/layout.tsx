import type { Metadata } from 'next';
import Link from 'next/link';
import { cityPageUrl, vendorCities, verifiedListings } from '@/lib/service-seo';

export const metadata: Metadata = {
  title: 'Book live singers & bands for weddings, sangeet & parties',
  description:
    'Book a live singer or band for your wedding, sangeet, birthday or corporate event. Bollywood, Sufi, ghazal, folk and more. See videos and prices, check your date and book online on BhramanKaro.',
  alternates: { canonical: '/services/live-music' },
  openGraph: {
    type: 'website',
    url: '/services/live-music',
    siteName: 'BhramanKaro',
    title: 'Book live singers & bands | BhramanKaro',
    description: 'Live singers and bands for weddings, sangeet, parties and corporate events. See videos and prices and book online.',
  },
};

export const revalidate = 3600;

/** Server-rendered "singers by city" links under the live music pages (crawlable). */
export default async function LiveMusicLayout({ children }: { children: React.ReactNode }) {
  const singers = (await verifiedListings()).filter(l => l.serviceType === 'SINGER');
  const cities = new Map<string, string>();
  for (const l of singers) for (const c of vendorCities(l)) {
    const u = cityPageUrl('SINGER', c);
    if (u && !cities.has(u)) cities.set(u, c);
  }
  return (
    <>
      {children}
      {cities.size > 0 && (
        <nav aria-label="Live singers by city" className="max-w-6xl mx-auto px-4 py-8">
          <p className="text-sm font-semibold text-gray-900 mb-2">Live singers &amp; bands by city</p>
          <div className="flex flex-wrap gap-2">
            {Array.from(cities).map(([href, city]) => (
              <Link key={href} href={href}
                className="text-sm px-3 py-1.5 rounded-full border border-gray-200 text-gray-700 hover:border-orange-400 hover:text-orange-600">
                Singers in {city}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
