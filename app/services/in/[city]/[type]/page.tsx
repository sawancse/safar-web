import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import {
  SITE, SERVICE_TYPES, apiGet, cityName, cityPageUrl, citySlug, clip, fromPrice, inr, jsonLd, sameAsName,
  storefrontUrl, typeByPath, vendorCities, verifiedListings, type PublicItem, type PublicListing,
} from '@/lib/service-seo';
import { withoutYouTubeLinks } from '@/lib/youtube';
import { tentCity } from '@/lib/tents';
import EnquiryForm from '@/components/EnquiryForm';

/*
 * City page for one kind of vendor, e.g. /services/in/lucknow/singers — what someone searching
 * "singer for wedding in Lucknow" should land on. Server-rendered from verified vendors only;
 * pages with no vendor yet are kept out of search results (noindex) and point to the category.
 */

export const revalidate = 1800;

type Card = { l: PublicListing; from: number | null };

const load = cache(async (cityParam: string, typePath: string) => {
  const type = typeByPath(typePath);
  if (!type) return null;
  const city = cityName(cityParam);
  const key = citySlug(cityParam);
  let listings: PublicListing[] = [];
  let ok = true;
  try {
    listings = await apiGet<PublicListing[]>(
      `/api/v1/services/listings?serviceType=${type}&city=${encodeURIComponent(city)}`, 1800);
  } catch {
    ok = false;
  }
  // The API matches the city loosely; keep only vendors that really list this city.
  listings = listings
    .filter(l => l.status === 'VERIFIED' && vendorCities(l).some(c => citySlug(c) === key))
    .map(l => ({ ...l, businessName: l.businessName.trim() }));
  const cards: Card[] = await Promise.all(listings.slice(0, 30).map(async l => {
    const items = await apiGet<PublicItem[]>(`/api/v1/services/listings/${l.id}/items`, 1800).catch(() => [] as PublicItem[]);
    return { l, from: fromPrice(items ?? []) };
  }));
  cards.sort((a, b) => (Number(b.l.avgRating ?? 0) * (b.l.ratingCount ?? 0)) - (Number(a.l.avgRating ?? 0) * (a.l.ratingCount ?? 0)));
  return { type, city, key, cards, ok };
});

export async function generateMetadata({ params }: { params: Promise<{ city: string; type: string }> }): Promise<Metadata> {
  const { city: c, type: tp } = await params;
  const data = await load(c, tp);
  if (!data) return { title: 'Not found', robots: { index: false } };
  const t = SERVICE_TYPES[data.type];
  const n = data.cards.length;
  const prices = data.cards.map(x => x.from).filter((p): p is number => p != null);
  const title = `${t.plural} in ${data.city} – compare & book online`;
  const description = clip(
    `${n === 1 ? `A verified ${t.label.toLowerCase()}` : n > 1 ? `${n} verified ${t.plural.toLowerCase()}` : t.plural} in ${data.city} for ${t.occasions}. `
    + `${prices.length ? `Packages from ${inr(Math.min(...prices))}. ` : ''}See photos, videos and prices, check your date and book on BhramanKaro.`, 160);
  const url = `/services/in/${data.key}/${t.path}`;
  const image = data.cards.find(x => x.l.heroImageUrl)?.l.heroImageUrl ?? undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: n > 0 ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { type: 'website', url, siteName: 'BhramanKaro', title, description, images: image ? [{ url: image }] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description },
  };
}

export default async function CityServicePage({ params }: { params: Promise<{ city: string; type: string }> }) {
  const { city: c, type: tp } = await params;
  const data = await load(c, tp);
  if (!data) notFound();
  const { type, city, key, cards, ok } = data;
  const tent = type === 'TENT_HOUSE' && tentCity(key);
  if (tent) permanentRedirect(`/tent/${tent.slug}`);
  const t = SERVICE_TYPES[type];
  const url = `${SITE}/services/in/${key}/${t.path}`;

  // Other kinds of vendor in the same city, for "also in Lucknow" links.
  const all = await verifiedListings();
  const otherTypes = Object.keys(SERVICE_TYPES)
    .filter(ty => ty !== type && all.some(l => l.serviceType === ty && vendorCities(l).some(x => citySlug(x) === key)));

  const list = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${t.plural} in ${city}`,
    url,
    itemListElement: cards.map((x, i) => ({
      '@type': 'ListItem', position: i + 1, name: x.l.businessName, url: `${SITE}${storefrontUrl(x.l)}`,
    })),
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Services', item: `${SITE}/services` },
      { '@type': 'ListItem', position: 2, name: `${t.plural} in ${city}`, item: url },
    ],
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {cards.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(list) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbs) }} />

      <nav aria-label="Breadcrumb" className="text-xs text-gray-500 mb-3">
        <Link href="/services" className="hover:text-orange-600">Services</Link>
        <span className="mx-1.5">›</span>
        <span className="text-gray-700">{t.plural} in {city}</span>
      </nav>

      <h1 className="text-3xl font-bold tracking-tight text-gray-900">{t.plural} in {city}</h1>
      <p className="text-gray-600 mt-2 max-w-3xl">
        {cards.length > 0
          ? <>Book {cards.length === 1 ? 'a verified' : `one of ${cards.length} verified`} {t.label.toLowerCase()}{cards.length === 1 ? '' : 's'} in {city} for {t.occasions}. Compare photos, videos and package prices, check your date and book online on BhramanKaro.</>
          : ok
            ? <>We don&apos;t have a verified {t.label.toLowerCase()} in {city} yet. Tell us what you need below and we&apos;ll look for one.</>
            : <>We couldn&apos;t load {t.plural.toLowerCase()} right now. Please try again in a minute.</>}
      </p>

      {cards.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-6">
          {cards.map(({ l, from }) => {
            const about = [l.tagline, withoutYouTubeLinks(l.aboutMd)]
              .find(x => !sameAsName(x, l.businessName));
            const serves = vendorCities(l);
            return (
              <Link key={l.id} href={storefrontUrl(l)}
                className="group bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition">
                <div className="aspect-[4/3] bg-gray-100 overflow-hidden">
                  {l.heroImageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={l.heroImageUrl} alt={`${l.businessName}, ${t.label.toLowerCase()} in ${city}`} loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition" />
                    : <div className="w-full h-full flex items-center justify-center text-4xl">🎉</div>}
                </div>
                <div className="p-4">
                  <h2 className="font-semibold text-gray-900 group-hover:text-orange-600">{l.businessName}</h2>
                  {about && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{clip(about, 140)}</p>}
                  <p className="text-xs text-gray-600 mt-2">
                    {l.ratingCount && l.ratingCount > 0 && l.avgRating
                      ? <>★ {Number(l.avgRating).toFixed(1)} ({l.ratingCount}) · </>
                      : <span className="text-blue-700">New · </span>}
                    {serves.slice(0, 3).join(', ')}{l.outstationCapable ? ' · travels outstation' : ''}
                  </p>
                  <p className="mt-3 text-sm">
                    {from ? <><span className="text-gray-500">From </span><span className="font-bold text-gray-900">{inr(from)}</span></> : <span className="text-gray-500">Price on request</span>}
                    <span className="float-right text-orange-600 font-semibold">View & book →</span>
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="mt-6">
          <Link href="/services" className="inline-block px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm">
            See all services
          </Link>
        </div>
      )}

      <div className="mt-10">
        <EnquiryForm need={type} city={city}
          title={cards.length > 0 ? undefined : `Need a ${t.label.toLowerCase()} in ${city}? We’ll look for one`} />
      </div>

      {otherTypes.length > 0 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold text-gray-900 mb-2">Also in {city}</h2>
          <div className="flex flex-wrap gap-2">
            {otherTypes.map(ty => {
              const href = cityPageUrl(ty, city);
              return href && (
                <Link key={ty} href={href}
                  className="text-sm px-3 py-1.5 rounded-full border border-gray-200 text-gray-700 hover:border-orange-400 hover:text-orange-600">
                  {SERVICE_TYPES[ty].plural}
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
