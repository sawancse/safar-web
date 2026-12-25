'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { sendEnquiry } from '@/lib/api';
import { campaign, track } from '@/lib/track';

const NEEDS: [string, string][] = [
  ['DRIVER_HIRE', 'Car or driver'], ['PANDIT', 'Pandit'], ['DECORATOR', 'Decorator'], ['TENT_HOUSE', 'Tent house'],
  ['VENUE', 'Marriage hall or venue'], ['MEHENDI', 'Mehndi artist'], ['MAKEUP_ARTIST', 'Makeup artist'], ['CAKE_DESIGNER', 'Cake'],
  ['COOK', 'Cook or caterer'], ['SINGER', 'Singer or band'], ['PHOTOGRAPHER', 'Photographer'], ['DJ', 'DJ'],
  ['STAFF_HIRE', 'Event staff'], ['APPLIANCE_RENTAL', 'Appliances on rent'], ['CARPENTER', 'Carpenter'],
  ['INTERIOR_DESIGNER', 'Interior designer'], ['STAY', 'PG, hotel or stay'], ['OTHER', 'Something else'],
];
const field = 'mt-1 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm text-gray-900 focus:border-[#003B95] focus:outline-none focus:ring-1 focus:ring-[#003B95]';
const label = 'block text-sm font-medium text-gray-800';

const tenDigits = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  return d.length > 10 ? d.replace(/^(0?91|0)(?=\d{10}$)/, '') : d;
};
const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** "Tell us what you need": BhramanKaro staff call the customer back. The request is not sent to a vendor. */
export default function EnquiryForm({ need = '', city: startCity = '', listingId, vendorName, title }: {
  need?: string; city?: string; listingId?: string; vendorName?: string; title?: string;
}) {
  const id = useId();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState(NEEDS.some(([v]) => v === need) ? need : '');
  const [city, setCity] = useState(startCity);
  const [date, setDate] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const mobile = tenDigits(phone);
    const problem = !name.trim() ? 'Please enter your name'
      : !/^[6-9]\d{9}$/.test(mobile) ? 'Please enter a 10-digit Indian mobile number'
        : !type ? 'Please choose what you need'
          : !city.trim() ? 'Please enter your city or area' : '';
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await sendEnquiry({
        name, phone: mobile, serviceType: type, city, eventDate: date || undefined, message: message || undefined,
        listingId, page: window.location.pathname, ...campaign(),
      });
      track('generate_lead', { service_type: type, from: listingId ? 'vendor_page' : 'form' });
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="enquiry" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:p-6">
      {done ? (
        <div role="status">
          <h2 id={`${id}-t`} className="text-lg font-bold text-gray-900">Thank you, we have your request</h2>
          <p className="mt-1 text-sm text-gray-700">Our team will call or WhatsApp you on {tenDigits(phone)}. You don&apos;t pay anything for this.</p>
        </div>
      ) : (
        <form onSubmit={submit} onChange={() => setError('')} noValidate>
          <h2 id={`${id}-t`} className="text-lg font-bold text-gray-900">{title ?? 'Tell us what you need, we’ll call you'}</h2>
          <p className="mt-1 text-sm text-gray-700">
            {vendorName ? <>Questions about {vendorName}, or not sure what to book? Our team will help. It&apos;s free.</>
              : <>Our team will help you find the right person and price. It&apos;s free.</>}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={label}>Your name
              <input className={field} value={name} onChange={e => setName(e.target.value)} maxLength={120} autoComplete="name" />
            </label>
            <label className={label}>Mobile number
              <input className={field} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={20}
                value={phone} onChange={e => setPhone(e.target.value)} />
            </label>
            <label className={label}>What do you need?
              <select className={field} value={type} onChange={e => setType(e.target.value)}>
                <option value="">Choose one</option>
                {NEEDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className={label}>City or area
              <input className={field} value={city} onChange={e => setCity(e.target.value)} maxLength={80} />
            </label>
            <label className={label}>Date <span className="font-normal text-gray-600">(if you know it)</span>
              <input className={field} type="date" min={todayIST()} value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className={label}>Anything else? <span className="font-normal text-gray-600">(optional)</span>
              <input className={field} value={message} onChange={e => setMessage(e.target.value)} maxLength={500} />
            </label>
          </div>
          {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy}
            className="mt-4 w-full rounded-xl bg-[#003B95] px-6 py-3 text-sm font-semibold text-white hover:bg-[#002b6e] disabled:opacity-60 sm:w-auto">
            {busy ? 'Sending…' : 'Ask for a call back'}
          </button>
          <p className="mt-3 text-xs text-gray-600">
            We use your number only to call or WhatsApp you about this request. <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </form>
      )}
    </section>
  );
}
