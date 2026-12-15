import type { Metadata } from 'next';
import HomeServiceLanding from '../_HomeServiceLanding';

// Home interiors now run on the services storefront (V44 INTERIOR_DESIGNER + CARPENTER):
// customers pick a verified partner, request a site visit and get a quote. The older
// consultation / project flow (listing-service /interiors) had no designers and is retired here;
// existing project pages under /services/interiors/[id] still work.

export const metadata: Metadata = {
  title: 'Home interiors: designers & carpenters near you | BhramanKaro',
  description: 'Modular kitchens, wardrobes and full-home interiors by verified local designers and carpenters. Free site visit request, pay a 10% advance only after you accept the quote.',
};

export default function InteriorsPage() {
  return (
    <HomeServiceLanding
      types={['INTERIOR_DESIGNER', 'CARPENTER']}
      eyebrow="Home interiors"
      title="Interiors, designed and built by people near you"
      subtitle="Full-home interiors, modular kitchens and wardrobes from verified local designers and carpenters. They visit, measure and quote before you pay anything."
      chips={['✓ Free site visit request', '✓ Written quote: sizes, material, finish', '✓ 10% advance to start']}
      heroPhoto="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=1600&auto=format&fit=crop&q=70"
      joinHref="/vendor/onboard/interior-designer"
      joinLabel="Are you a designer? Join BhramanKaro"
      faq={[
        { q: 'Designer or carpenter: whom should I book?', a: 'For a full home, a kitchen layout or a look you want designed, book an interior designer. For specific furniture, such as a wardrobe or TV unit where you know what you want, a carpenter is usually quicker and cheaper.' },
        { q: 'Do I pay for the site visit?', a: 'Sending a request is free. Some partners list a small visit fee as an item; it shows on their page before you send the request.' },
        { q: 'How much do I pay upfront?', a: 'A 10% advance after you accept the quote. The balance is paid after the work is done.' },
        { q: 'What if the quote is too high?', a: 'You don’t have to accept it. Nothing is charged until you pay the advance, and you can ask another partner.' },
      ]}
    />
  );
}
