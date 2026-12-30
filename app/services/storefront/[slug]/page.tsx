import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { cache } from 'react';
import StorefrontClient, { type Item, type Listing } from './StorefrontClient';
import {
  SITE, SERVICE_TYPES, NotFoundError, apiGet, cityPageUrl, clip, fromPrice, inr, jsonLd, sameAsName,
  vendorCities, type PublicItem, type PublicListing,
} from '@/lib/service-seo';
import { withoutYouTubeLinks, youTubeVideos } from '@/lib/youtube';

/*
 * Server wrapper for a vendor storefront: loads the vendor on the server so search engines and
 * link previews (WhatsApp, Instagram, Google) see the name, photo, packages and prices, then hands
 * the same data to the interactive page. If the API is unreachable the page still renders and the
 * client loads the data itself (never a 404 for a temporary outage).
 */

export const revalidate = 300;

type Loaded = { listing: PublicListing; items: PublicItem[]; reviews: any[] } | null;

const load = cache(async (slug: string): Promise<Loaded | 'missing'> => {
  try {
    const listing = await apiGet<PublicListing>(`/api/v1/services/listings/by-slug/${encodeURIComponent(slug)}`);
    const [items, reviews] = await Promise.all([
      apiGet<PublicItem[]>(`/api/v1/services/listings/${listing.id}/items`).catch(() => [] as PublicItem[]),
      apiGet<any[]>(`/api/v1/services/listings/${listing.id}/reviews`).catch(() => [] as any[]),
    ]);
    return { listing: { ...listing, businessName: listing.businessName.trim() }, items: items ?? [], reviews: reviews ?? [] };
  } catch (e) {
    return e instanceof NotFoundError ? 'missing' : null;
  }
});

function describe(l: PublicListing, items: PublicItem[]) {
  const t = SERVICE_TYPES[l.serviceType];
  const label = t?.label ?? 'Service';
  const cities = vendorCities(l);
  const where = cities[0] ?? '';
  const price = fromPrice(items);
  const about = withoutYouTubeLinks(l.aboutMd);
  const own = [l.tagline, about].find(x => !sameAsName(x, l.businessName)) ?? '';
  const facts = [
    `${label}${where ? ` in ${where}` : ''}${cities.length > 1 ? ` (also ${cities.slice(1, 4).join(', ')})` : ''}`,
    t ? `for ${t.occasions}` : '',
  ].filter(Boolean).join(' ');
  const tail = [
    price ? `Packages from ${inr(price)}.` : '',
    'Check your date and book online on BhramanKaro.',
  ].filter(Boolean).join(' ');
  const description = clip(`${own ? clip(own, 90) + ' · ' : ''}${facts}. ${tail}`, 160);
  const title = `${l.businessName} – ${label}${where ? ` in ${where}` : ''}`;
  return { title, description, label, cities, price };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (data === 'missing') return { title: 'Vendor not found', robots: { index: false } };
  if (!data) return { title: 'Book local services', alternates: { canonical: `/services/storefront/${slug}` } };
  const { listing: l, items } = data;
  const { title, description } = describe(l, items);
  const url = `/services/storefront/${l.vendorSlug}`;
  const image = l.heroImageUrl || items.find(i => i.heroPhotoUrl)?.heroPhotoUrl || undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: l.status === 'VERIFIED' ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: 'website',
      url,
      siteName: 'BhramanKaro',
      title,
      description,
      images: image ? [{ url: image, alt: l.businessName }] : undefined,
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
  };
}

export default async function StorefrontServerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await load(slug);
  if (data === 'missing') notFound();
  if (!data) return <StorefrontClient />;   // API down: client loads it

  const { listing: l, items, reviews } = data;
  if (l.serviceType === 'COOK' && l.cook?.chefProfileId) redirect(`/cooks/${l.cook.chefProfileId}`);   // cooks are booked on their own page
  if (l.serviceType === 'VENUE') permanentRedirect(`/services/venues/${l.vendorSlug}`);

  const { description, label, cities, price } = describe(l, items);
  const t = SERVICE_TYPES[l.serviceType];
  const url = `${SITE}/services/storefront/${l.vendorSlug}`;
  const videos = youTubeVideos(l.aboutMd);
  const cityLinks = t ? cities.map(c => ({ city: c, href: cityPageUrl(l.serviceType, c)! })).filter(x => x.href) : [];

  const business: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': l.serviceType === 'SINGER' ? ['LocalBusiness', 'PerformingGroup'] : 'LocalBusiness',
    '@id': `${url}#business`,
    name: l.businessName,
    description,
    url,
    image: [l.heroImageUrl, ...items.map(i => i.heroPhotoUrl)].filter(Boolean).slice(0, 6),
    address: { '@type': 'PostalAddress', addressLocality: cities[0], postalCode: l.homePincode || undefined, addressCountry: 'IN' },
    areaServed: cities.map(c => ({ '@type': 'City', name: c })),
    priceRange: price ? `From ${inr(price)}` : undefined,
    makesOffer: items.filter(i => i.basePricePaise > 0).slice(0, 10).map(i => ({
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: Math.round(i.basePricePaise / 100),
      url,
      itemOffered: { '@type': 'Service', name: i.title, serviceType: label },
    })),
    subjectOf: videos.map(v => ({
      '@type': 'VideoObject',
      name: `${l.businessName} – video`,
      embedUrl: `https://www.youtube.com/embed/${v.id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      contentUrl: `https://www.youtube.com/watch?v=${v.id}`,
    })),
  };
  // Only real ratings from completed bookings, never made-up ones.
  if (l.ratingCount && l.ratingCount > 0 && l.avgRating) {
    business.aggregateRating = { '@type': 'AggregateRating', ratingValue: Number(l.avgRating).toFixed(1), reviewCount: l.ratingCount, bestRating: 5 };
  }
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Services', item: `${SITE}/services` },
      ...(cityLinks[0] ? [{ '@type': 'ListItem', position: 2, name: `${t!.plural} in ${cityLinks[0].city}`, item: `${SITE}${cityLinks[0].href}` }] : []),
      { '@type': 'ListItem', position: cityLinks[0] ? 3 : 2, name: l.businessName, item: url },
    ],
  };

  return (
    <>
      {l.status === 'VERIFIED' && (
        <>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(business) }} />
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbs) }} />
        </>
      )}
      <StorefrontClient initial={{ listing: l as unknown as Listing, items: items as unknown as Item[], reviews }} />
      {cityLinks.length > 0 && (
        <nav aria-label={`More ${t!.plural.toLowerCase()}`} className="max-w-5xl mx-auto px-4 pb-12 -mt-4">
          <p className="text-sm font-semibold text-gray-900 mb-2">More {t!.plural.toLowerCase()} near you</p>
          <div className="flex flex-wrap gap-2">
            {cityLinks.map(c => (
              <Link key={c.href} href={c.href}
                className="text-sm px-3 py-1.5 rounded-full border border-gray-200 text-gray-700 hover:border-orange-400 hover:text-orange-600">
                {t!.plural} in {c.city}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
