import Link from 'next/link';

export const metadata = { title: 'Contact Us | BhramanKaro' };

const EMAIL = 'contact@bhramankaro.com';

const topics = [
  { title: 'Bookings & payments', desc: 'Changes, cancellations, refunds or payment issues with a stay, cook or service booking.', subject: 'Booking help' },
  { title: 'Partners & vendors', desc: 'Listing your property or service, KYC verification, payouts and storefront questions.', subject: 'Partner support' },
  { title: 'Account & login', desc: 'Trouble signing in, OTP not received, or updating your profile details.', subject: 'Account help' },
  { title: 'Anything else', desc: 'Feedback, partnerships, press or general questions.', subject: 'General enquiry' },
];

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white">
      <section className="bg-[#003B95] text-white py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <h1 className="text-3xl sm:text-4xl font-bold">Contact Us</h1>
          <p className="mt-3 text-white/80 text-lg">We usually reply within 24 hours.</p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <section className="border rounded-xl p-6 bg-blue-50">
          <h2 className="text-xl font-bold text-gray-900">Email us</h2>
          <p className="text-gray-600 mt-1">
            Write to{' '}
            <a href={`mailto:${EMAIL}`} className="text-[#003B95] font-medium hover:underline">{EMAIL}</a>
            . Include your booking reference (if any) so we can help faster.
          </p>
        </section>

        <section className="border rounded-xl p-6">
          <h2 className="text-xl font-bold text-gray-900">Looking for a hotel, appliances or a service?</h2>
          <p className="text-gray-600 mt-1">
            <Link href="/enquiry" className="text-[#003B95] font-medium hover:underline">Send an enquiry</Link> and our team will call you back.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">What do you need help with?</h2>
          <div className="grid sm:grid-cols-2 gap-6">
            {topics.map(t => (
              <a
                key={t.title}
                href={`mailto:${EMAIL}?subject=${encodeURIComponent(t.subject)}`}
                className="border rounded-xl p-5 hover:border-[#003B95] hover:shadow-sm transition"
              >
                <h3 className="font-bold text-gray-900">{t.title}</h3>
                <p className="text-sm text-gray-600 mt-1">{t.desc}</p>
                <p className="text-sm text-[#003B95] mt-3 font-medium">Email us →</p>
              </a>
            ))}
          </div>
        </section>

        <section className="text-gray-600">
          Looking for quick answers? Visit the{' '}
          <Link href="/help" className="text-[#003B95] hover:underline">Help Centre</Link>.
        </section>
      </div>
    </div>
  );
}
