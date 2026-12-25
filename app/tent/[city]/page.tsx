import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache, type CSSProperties } from 'react';
import TentArt from '@/components/tent/TentArt';
import TentPlanner from '@/components/tent/TentPlanner';
import { SITE, apiGet, cityName, fromPrice, inr, jsonLd, storefrontUrl, vendorCities, type PublicItem, type PublicListing } from '@/lib/service-seo';
import { TEAM_PHONE } from '@/lib/supaul';
import { TENT_CITIES, tentCity, tentCityFor } from '@/lib/tents';

const T = {
  en: { call: 'Get a call back', ask: 'Ask on WhatsApp', here: (c: string) => `Tent houses that serve ${c}`, own: 'Prices are set by the tent house. The final price depends on your date and size.', price: 'Ask for price', from: (p: string) => `From ${p}`, view: 'View',
    none: (c: string) => `We don’t have a tent house listed in ${c} yet`, noneLine: 'Send your date and guest count. Our team will look for one and call you. You only pay after you agree on a price.',
    run: (c: string) => `Run a tent house in ${c}?`, runLine: 'List your packages free and get booking requests from this page.', reg: 'Register your tent house', other: 'Tents in other cities', all: 'All tent pages',
    wa: (c: string) => `Hello, I need a tent in ${c}.` },
  hi: { call: 'कॉल मँगवाइए', ask: 'WhatsApp पर पूछिए', here: (c: string) => `${c} में काम करने वाले टेंट हाउस`, own: 'दाम टेंट हाउस ने खुद दिए हैं। तारीख और साइज़ के हिसाब से आखिरी दाम बदल सकता है।', price: 'दाम पूछिए', from: (p: string) => `${p} से`, view: 'देखिए',
    none: (c: string) => `${c} में अभी कोई टेंट हाउस हमारे साथ नहीं है`, noneLine: 'अपनी तारीख और मेहमानों की गिनती भेजिए। हमारी टीम टेंट हाउस ढूँढकर कॉल करेगी। दाम पसंद आने के बाद ही पैसे दीजिए।',
    run: (c: string) => `${c} में आपका टेंट हाउस है?`, runLine: 'अपने पैकेज मुफ़्त में लगाइए और इस पेज से बुकिंग की पूछताछ पाइए।', reg: 'अपना टेंट हाउस जोड़िए', other: 'दूसरे शहरों के टेंट', all: 'सभी टेंट पेज',
    wa: (c: string) => `नमस्ते, मुझे ${c} में टेंट चाहिए।` },
};

const load = cache(async (param: string) => {
  const c = tentCity(param.toLowerCase());
  if (!c) return null;
  await connection();   // build machines can't reach the API
  const all = await apiGet<PublicListing[]>('/api/v1/services/listings?serviceType=TENT_HOUSE', 600).catch(() => null);
  const here = (all ?? []).filter(l => l.status === 'VERIFIED' && l.serviceType === 'TENT_HOUSE' && vendorCities(l).some(x => tentCityFor(x)?.slug === c.slug));
  const vendors = await Promise.all(here.map(async l => ({
    l, from: fromPrice(await apiGet<PublicItem[]>(`/api/v1/services/listings/${l.id}/items`, 600).catch(() => [] as PublicItem[])),
  })));
  return { c, vendors, ok: all !== null };
});

type Props = { params: Promise<{ city: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).city);
  if (!data) return { title: 'Not found', robots: { index: false } };
  const { c, vendors } = data, url = `/tent/${c.slug}`, images = [{ url: `/tent/${c.slug}.jpg`, width: 1200, height: 630, alt: c.h1 }];
  return {
    title: c.h1, description: c.line, alternates: { canonical: url },
    // Search engines only get pages with a real tent house on them
    robots: { index: vendors.length > 0, follow: true },
    openGraph: { type: 'website', locale: c.lang === 'hi' ? 'hi_IN' : 'en_IN', url, siteName: 'BhramanKaro', title: c.h1, description: c.line, images },
    twitter: { card: 'summary_large_image', title: c.h1, description: c.line, images: images.map(i => i.url) },
  };
}

export default async function TentCityPage({ params }: Props) {
  const slug = (await params).city, data = await load(slug);
  if (!data) notFound();
  const { c, vendors, ok } = data, t = T[c.lang];
  if (slug !== c.slug) permanentRedirect(`/tent/${c.slug}`);
  const onDark = !['#5B0F24', '#4A2A00', '#123D33', '#3B1240', '#1C3B1A'].includes(c.ink);
  const vars = { '--bg': c.bg, '--ink': c.ink, '--deep': onDark ? c.bg : c.ink } as CSSProperties;
  const list = { '@context': 'https://schema.org', '@type': 'ItemList', name: c.h1, url: `${SITE}/tent/${c.slug}`,
    itemListElement: vendors.map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: v.l.businessName.trim(), url: `${SITE}${storefrontUrl(v.l)}` })) };

  const words = (
    <div className={c.layout === 'stage' ? 'mx-auto max-w-3xl text-center' : 'max-w-xl'}>
      <h1 className="text-balance text-[2.3rem] font-extrabold leading-[1.22] sm:text-5xl sm:leading-[1.2]">{c.h1}</h1>
      <p className="mt-3 text-lg">{c.line}</p>
      <div data-actions className={`mt-5 flex flex-wrap gap-3 ${c.layout === 'stage' ? 'justify-center' : ''}`}>
        <a href="#enquiry" className="inline-flex min-h-12 items-center rounded-xl bg-[var(--ink)] px-5 text-lg font-bold text-[var(--bg)]">{t.call}</a>
        <a href={`https://wa.me/91${TEAM_PHONE}?text=${encodeURIComponent(t.wa(c.name))}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center rounded-xl border-2 border-[var(--ink)] px-5 text-lg font-bold">{t.ask}</a>
      </div>
    </div>
  );
  const art = (cls: string) => <TentArt city={c} className={`block h-auto w-full ${cls}`} />;

  return (
    <div lang={c.lang} style={vars} className="overflow-x-clip leading-relaxed">
      {vendors.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(list) }} />}
      <header data-hero className="bg-[var(--bg)] text-[var(--ink)]">
        {c.layout === 'split' && <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-8 md:grid-cols-2 md:py-14">{words}{art('')}</div>}
        {c.layout === 'left' && <div className="mx-auto grid max-w-6xl items-center gap-x-10 gap-y-4 px-4 py-8 md:grid-cols-[1.2fr_1fr] md:py-14">{art('order-last md:order-first')}{words}</div>}
        {c.layout === 'stage' && <div className="px-4 pt-10 md:pt-14">{words}{art('mx-auto mt-4 max-w-3xl')}</div>}
        {c.layout === 'band' && <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">{art('mx-auto max-w-2xl')}<div className="mt-4 md:mx-auto md:max-w-2xl">{words}</div></div>}
      </header>

      <div className="mx-auto max-w-6xl px-4">
        <section aria-labelledby="houses" className="pt-10">
          {vendors.length > 0 ? <>
            <h2 id="houses" className="text-2xl font-extrabold text-gray-900">{t.here(c.name)}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {vendors.map(({ l, from }) => (
                <Link key={l.id} href={storefrontUrl(l)} className="group overflow-hidden rounded-xl border border-gray-200 bg-white hover:border-[var(--deep)]">
                  {l.heroImageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={l.heroImageUrl} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                    : <span className="block bg-[var(--bg)] p-3"><TentArt city={c} className="mx-auto h-auto w-full max-w-64" /></span>}
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3 p-4">
                    <span className="w-full text-lg font-bold text-gray-900">{l.businessName.trim()}</span>
                    <span className="font-extrabold text-gray-900">{from ? t.from(inr(from)) : t.price}</span>
                    <span className="font-semibold text-[#003B95]">{t.view} →</span>
                  </span>
                </Link>
              ))}
            </div>
            <p className="mt-3 text-sm text-gray-600">{t.own}</p>
          </> : ok && <>
            <h2 id="houses" className="text-2xl font-extrabold text-gray-900">{t.none(c.name)}</h2>
            <p className="mt-1 max-w-2xl text-lg text-gray-700">{t.noneLine}</p>
          </>}
        </section>

        <div className="pt-12"><TentPlanner lang={c.lang} city={c.name} cityEn={cityName(c.slug)} events={c.events} /></div>
      </div>

      <section className="mt-14 bg-[var(--bg)] text-[var(--ink)]">
        <div className="mx-auto grid max-w-6xl gap-2 px-4 py-10 md:grid-cols-[1fr_1.6fr] md:gap-10">
          <h2 className="text-balance text-3xl font-extrabold leading-tight">{c.tipTitle}</h2>
          <p className="text-lg">{c.tip}</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="text-2xl font-extrabold text-gray-900">{t.run(c.name)}</h2>
        <p className="mt-1 text-gray-700">{t.runLine}</p>
        <Link href="/vendor/onboard/tent-house" className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-[var(--deep)] px-5 font-bold text-white">{t.reg}</Link>
        <nav aria-label={t.other} className="mt-10 border-t border-gray-200 pt-6">
          <h2 className="font-bold text-gray-900">{t.other}</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5">
            {TENT_CITIES.filter(x => x.slug !== c.slug).map(x => <li key={x.slug}><Link href={`/tent/${x.slug}`} lang={x.lang} className="inline-flex min-h-11 items-center text-[#003B95] underline underline-offset-4">{x.name}</Link></li>)}
            <li><Link href="/tent" className="inline-flex min-h-11 items-center font-semibold text-[#003B95] underline underline-offset-4">{t.all}</Link></li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
