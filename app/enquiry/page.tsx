import type { Metadata } from 'next';
import EnquiryForm from '@/components/EnquiryForm';

export const metadata: Metadata = {
  title: 'Send an enquiry | BhramanKaro',
  description: 'Need a hotel, appliances on rent, a driver, pandit, decorator or cook? Tell us what you need and our team will call you back.',
  alternates: { canonical: 'https://bhramankaro.com/enquiry' },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Call-back form on its own page, for the menu and for sharing. /enquiry?need=STAY&city=Goa fills it in. */
export default async function EnquiryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return (
    <div className="min-h-screen bg-white">
      <section className="bg-[#003B95] text-white py-10 sm:py-14">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h1 className="text-3xl sm:text-4xl font-bold">Send an enquiry</h1>
          <p className="mt-3 text-white/90">Hotels, appliances on rent, drivers, pandits, decorators, cooks and more. You don&apos;t need to log in.</p>
        </div>
      </section>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <EnquiryForm need={one(q.need)} city={one(q.city).slice(0, 80)} />
      </div>
    </div>
  );
}
