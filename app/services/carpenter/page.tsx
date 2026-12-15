import type { Metadata } from 'next';
import HomeServiceLanding from '../_HomeServiceLanding';

export const metadata: Metadata = {
  title: 'Carpenters near you: wardrobes, kitchens, furniture & repairs | BhramanKaro',
  description: 'Book a verified local carpenter. Free site visit request, final price after measuring, pay a 10% advance only when you accept.',
};

export default function CarpenterPage() {
  return (
    <HomeServiceLanding
      types={['CARPENTER']}
      eyebrow="Carpentry · Furniture · Repairs"
      title="A carpenter who measures before he quotes"
      subtitle="Wardrobes, modular kitchens, beds, TV units, doors and small repairs, by verified local carpenters. Send a free request; pay only after you see the final price."
      chips={['✓ Free request', '✓ Site visit & measurement', '✓ 10% advance, balance after the work']}
      heroPhoto="https://images.pexels.com/photos/18947392/pexels-photo-18947392.jpeg?auto=compress&cs=tinysrgb&w=1600"
      joinHref="/vendor/onboard/carpenter"
      joinLabel="Are you a carpenter? Join BhramanKaro"
      faq={[
        { q: 'Do I pay anything to send a request?', a: 'No. The carpenter visits, measures and sends you the final price. You pay a 10% advance only if you accept it.' },
        { q: 'Why is the price shown as "from"?', a: 'Carpentry depends on sizes, material and finish. The listed price is a starting point; the quote after the visit is the real price, with what it covers written down.' },
        { q: 'Who buys the material?', a: 'Most carpenters quote with material included. Their quote note says which board, laminate and hardware they will use. Ask them to change it before you accept.' },
        { q: 'When do I pay the rest?', a: 'The balance is paid after the work is done, from My bookings.' },
      ]}
    />
  );
}
