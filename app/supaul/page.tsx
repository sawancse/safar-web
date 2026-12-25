import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import EnquiryForm from '@/components/EnquiryForm';
import SupaulActions from '@/components/SupaulActions';
import { SITE, apiGet, citySlug, fromPrice, jsonLd, storefrontUrl, vendorCities, type PublicItem } from '@/lib/service-seo';
import { GROUPS, priceLabel, type LocalListing } from '@/lib/supaul';

const title = 'सुपौल और त्रिवेणीगंज में शादी का टेंट, गाड़ी, पंडित, सजावट';
const description = 'सुपौल और त्रिवेणीगंज के टेंट हाउस, मैरिज हॉल, गाड़ी, पंडित जी, सजावट और मेकअप के दाम एक जगह देखिए। अपनी ज़रूरत बताइए, हम आपको कॉल करेंगे।';

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: '/supaul' },
  openGraph: { type: 'website', locale: 'hi_IN', url: '/supaul', siteName: 'BhramanKaro', title, description, images: [{ url: '/supaul/og.jpg', width: 1200, height: 630, alt: 'शादी की पूरी तैयारी, एक ही जगह' }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/supaul/og.jpg'] },
};

type Card = { l: LocalListing; price: string | null };

async function localVendors(): Promise<Card[]> {
  const all = await apiGet<LocalListing[]>('/api/v1/services/listings', 600).catch(() => [] as LocalListing[]);
  const here = all.filter(l => l.status === 'VERIFIED' && vendorCities(l).some(c => ['supaul', 'triveniganj'].includes(citySlug(c))));
  return Promise.all(here.map(async l => {
    const items = await apiGet<PublicItem[]>(`/api/v1/services/listings/${l.id}/items`, 600).catch(() => [] as PublicItem[]);
    return { l: { ...l, businessName: l.businessName.trim() }, price: priceLabel(l, fromPrice(items ?? [])) };
  }));
}

export default async function SupaulPage() {
  await connection();   // build machines can't reach the API: load vendors when the page is opened
  const cards = await localVendors();
  const groups = GROUPS.map(g => ({
    ...g, cards: cards.filter(c => g.types.includes(c.l.serviceType)).sort((a, b) => Number(!!b.l.heroImageUrl) - Number(!!a.l.heroImageUrl)),
  })).filter(g => g.cards.length > 0);
  const list = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: title, url: `${SITE}/supaul`,
    itemListElement: cards.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.l.businessName, url: `${SITE}${storefrontUrl(c.l)}` })),
  };

  return (
    <div lang="hi" className="overflow-x-clip leading-relaxed">
      {cards.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(list) }} />}

      <header className="bg-[#FFC22E] text-[#5B0F24]">
        <div aria-hidden className="h-14 bg-[url(/supaul/garland.svg)] bg-[length:373px_56px] bg-repeat-x sm:h-[75px] sm:bg-[length:500px_75px]" />
        <div className="mx-auto grid max-w-6xl items-end gap-x-8 px-4 md:grid-cols-[1.05fr_1fr]">
          <div className="pb-6 pt-5 md:pb-16">
            <h1 className="text-balance text-[2.35rem] font-extrabold leading-[1.25] sm:text-5xl sm:leading-[1.25]">शादी की पूरी तैयारी, एक ही जगह</h1>
            <p className="mt-3 max-w-lg text-lg text-[#3d0a18]">
              सुपौल और त्रिवेणीगंज के {cards.length > 0 ? `${cards.length} स्थानीय वेंडर` : 'स्थानीय वेंडर'}। दाम देखिए, या अपनी ज़रूरत बताइए और हम आपको कॉल करेंगे।
            </p>
            <div className="mt-5"><SupaulActions /></div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/supaul/tent.svg" alt="" width={600} height={450} className="mx-auto w-full max-w-[26rem] md:max-w-none" />
        </div>
      </header>

      {groups.length > 0 && (
        <nav aria-label="सेवाएँ" className="border-b border-gray-200 bg-white">
          <ul className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3">
            {groups.map(g => (
              <li key={g.id} className="flex-none">
                <a href={`#${g.id}`} className="inline-flex min-h-11 items-center rounded-full border border-[#5B0F24]/30 px-4 font-semibold text-[#5B0F24] hover:bg-[#FFF4DC]">{g.title}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mx-auto max-w-6xl px-4">
        {groups.map(g => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-t`} className="scroll-mt-20 pt-10">
            <h2 id={`${g.id}-t`} className="text-2xl font-extrabold text-gray-900">{g.title}</h2>
            <p className="text-gray-700">{g.line}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.cards.map(({ l, price }) => (
                <Link key={l.id} href={storefrontUrl(l)} className="group flex items-stretch overflow-hidden rounded-xl border border-gray-200 bg-white hover:border-[#5B0F24]">
                  <span className="relative flex h-28 w-28 flex-none items-center justify-center bg-[#FFF4DC] sm:h-32 sm:w-32">
                    {l.heroImageUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={l.heroImageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={`/supaul/${g.id === 'more' ? 'tent' : g.id}.svg`} alt="" className="w-24" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col p-3">
                    <span className="font-bold leading-snug text-gray-900 group-hover:text-[#5B0F24]">{l.businessName}</span>
                    <span className="text-sm text-gray-600">
                      {l.homeCity?.trim().toLowerCase() === 'supaul' ? 'सुपौल' : 'त्रिवेणीगंज'}
                      {l.ratingCount && l.avgRating ? ` · ★ ${Number(l.avgRating).toFixed(1)} (${l.ratingCount})` : ''}
                    </span>
                    <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2 pt-2">
                      <span className="text-lg font-extrabold text-gray-900">{price ?? <span className="text-base font-semibold">दाम पूछिए</span>}</span>
                      <span className="font-semibold text-[#003B95]">देखिए →</span>
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {groups.length > 0 && <p className="mt-4 text-sm text-gray-600">दाम वेंडर ने खुद दिए हैं। आपके काम और तारीख के हिसाब से आखिरी दाम बदल सकता है।</p>}

        <section aria-labelledby="how" className="mt-12">
          <h2 id="how" className="text-2xl font-extrabold text-gray-900">कैसे होता है</h2>
          <ol className="mt-3 grid gap-4 text-gray-800 sm:grid-cols-3">
            <li><strong className="block text-lg">ज़रूरत बताइए</strong>नीचे नाम, नंबर और तारीख भरिए।</li>
            <li><strong className="block text-lg">हम कॉल करेंगे</strong>आपकी तारीख पर कौन खाली है और दाम क्या है, यह बताएँगे।</li>
            <li><strong className="block text-lg">पसंद आए तो बुक कीजिए</strong>एडवांस UPI या कार्ड से ऑनलाइन दीजिए।</li>
          </ol>
        </section>

        <div className="mt-8"><EnquiryForm city="" lang="hi" /></div>
      </div>
    </div>
  );
}
