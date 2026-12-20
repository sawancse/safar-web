import type { Metadata } from 'next';
import WhatsAppOptInForm from './WhatsAppOptInForm';

export const metadata: Metadata = {
  title: 'Get BhramanKaro updates on WhatsApp',
  description: 'PG owners, hosts, venues and event vendors: get listing help, booking tips and offers from BhramanKaro on WhatsApp. Stop any time.',
  alternates: { canonical: 'https://bhramankaro.com/whatsapp' },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function WhatsAppPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  return (
    <div className="min-h-screen bg-gray-50">
      <section className="bg-[#003B95] text-white py-10 sm:py-14">
        <div className="max-w-xl mx-auto px-4 sm:px-6">
          <h1 className="text-2xl sm:text-3xl font-bold">Get BhramanKaro updates on WhatsApp</h1>
          <p className="mt-3 text-white/85">For PG owners, hosts, venues and event vendors.</p>
        </div>
      </section>
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-8">
        <WhatsAppOptInForm initialStop={one(q.stop) === '1'} initialCategory={one(q.type)} source={one(q.src)} />
      </div>
    </div>
  );
}
