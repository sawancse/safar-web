'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { sendWhatsAppConsent } from '@/lib/api';

// Must match WhatsAppConsentService.CONSENT_TEXTS. To change the wording, add a new version in both places.
const CONSENT_VERSION = 'v1';
const CONSENT_TEXT = 'I agree to receive WhatsApp messages from BhramanKaro about listing my business, bookings and offers on this number. I can stop any time by replying STOP.';

const CATEGORIES = [
  ['pg', 'PG / hostel'], ['stay', 'Hotel, villa or home stay'], ['venue', 'Marriage hall or venue'],
  ['tent', 'Tent house'], ['decorate', 'Decorator'], ['mehndi', 'Mehndi artist'], ['makeup', 'Makeup artist'],
  ['cook', 'Cook or caterer'], ['photo', 'Photographer'], ['driver', 'Driver or driver agency'], ['rental', 'Appliance or event rental'], ['other', 'Something else'],
];

// Answered by a person in the WhatsApp app. Not 6360639012: that one is on the WhatsApp API and has no inbox.
const WHATSAPP_NUMBER = '917367034295';
const chatUrl = (name: string, category: string) => {
  const type = CATEGORIES.find(([c]) => c === category && c !== 'other')?.[1];
  const text = `Hi BhramanKaro, this is ${name.trim()}${type ? ` (${type})` : ''}. I just signed up for WhatsApp updates.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
};

// Where each type signs up; anything else goes to the page that lists every type.
const LIST_AT: Record<string, string> = {
  pg: '/host/new', stay: '/host/new', venue: '/vendor/onboard/venue', tent: '/vendor/onboard/tent-house',
  decorate: '/vendor/onboard/decor', mehndi: '/vendor/onboard/mehndi', makeup: '/vendor/onboard/makeup-artist',
  cook: '/vendor/onboard/cook', driver: '/vendor/onboard/driver-hire', rental: '/vendor/onboard/appliance-rental',
};

const field = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#003B95]';

/** "+91 98765 43210", "098765 43210" and "98765 43210" all become 9876543210. */
function tenDigits(raw: string) {
  const d = raw.replace(/\D/g, '');
  return d.length > 10 ? d.replace(/^(0?91|0)(?=\d{10}$)/, '') : d;
}

export default function WhatsAppOptInForm({ initialStop, initialCategory, source }: {
  initialStop: boolean; initialCategory: string; source: string;
}) {
  const [stop, setStop] = useState(initialStop);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES.some(([c]) => c === initialCategory) ? initialCategory : '');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<'in' | 'out' | null>(null);

  const switchTo = (s: boolean) => { setStop(s); setError(''); setDone(null); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const mobile = tenDigits(phone);
    if (!/^[6-9]\d{9}$/.test(mobile)) { setError('Please enter a 10-digit Indian mobile number'); return; }
    if (!stop && !name.trim()) { setError('Please enter your name or business name'); return; }
    if (!stop && !/^[^\s@,]+@[^\s@,]+\.[a-z]{2,}$/i.test(email.trim())) { setError('Please enter a valid email address'); return; }
    if (!stop && !category) { setError('Please choose your type of business'); return; }
    if (!stop && !city.trim()) { setError('Please enter your city'); return; }
    if (!stop && !/^[1-9]\d{5}$/.test(pincode)) { setError('Please enter a 6-digit PIN code'); return; }
    if (!stop && !agree) { setError('Please tick the box to agree to WhatsApp messages'); return; }
    setBusy(true);
    setError('');
    try {
      await sendWhatsAppConsent(stop
        ? { action: 'opt-out', phone: mobile, source }
        : { action: 'opt-in', phone: mobile, name, email: email.trim(), category, city, pincode, consentVersion: CONSENT_VERSION, source });
      setDone(stop ? 'out' : 'in');
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div role="status" className="bg-white border border-gray-200 rounded-xl p-6">
        <h2 className="text-xl font-bold text-gray-900">{done === 'in' ? 'You\u2019re signed up' : 'Messages stopped'}</h2>
        <p className="mt-2 text-gray-600">
          {done === 'in'
            ? 'We\u2019ll message you on WhatsApp when we have something useful for your business.'
            : 'We won\u2019t send WhatsApp updates to this number. Messages about a booking you make may still be sent.'}
        </p>
        {done === 'in' && (
          <div className="mt-5 flex flex-col sm:flex-row gap-3 text-center">
          <a href={chatUrl(name, category)} target="_blank" rel="noopener noreferrer"
            className="bg-[#128C4A] text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-[#0e6f3b]">
            Message us on WhatsApp
          </a>
          <Link href={LIST_AT[category] ?? '/become-a-partner'}
            className="bg-[#003B95] text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-[#002d73]">
            List your business now
          </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="bg-white border border-gray-200 rounded-xl p-5 sm:p-6 space-y-5">
      <h2 className="text-xl font-bold text-gray-900">{stop ? 'Stop WhatsApp messages' : 'Sign up'}</h2>
      {!stop && (
        <label className="block text-sm font-medium text-gray-700">Your name or business name
          <input className={field} value={name} onChange={e => setName(e.target.value)} maxLength={120} autoComplete="organization" />
        </label>
      )}
      <label className="block text-sm font-medium text-gray-700">WhatsApp number
        <input className={field} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={20}
          value={phone} onChange={e => setPhone(e.target.value)} />
      </label>
      {!stop && (
        <>
          <label className="block text-sm font-medium text-gray-700">Email address
            <input className={field} type="email" autoComplete="email" autoCapitalize="none" placeholder="name@gmail.com" maxLength={160}
              value={email} onChange={e => setEmail(e.target.value)} aria-describedby="email-why" />
            <span id="email-why" className="mt-1 block font-normal text-gray-500">Needed to create your BhramanKaro account.</span>
          </label>
          <label className="block text-sm font-medium text-gray-700">Type of business
            <select className={field} value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">Choose one</option>
              {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm font-medium text-gray-700">City
              <input className={field} value={city} onChange={e => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" />
            </label>
            <label className="block text-sm font-medium text-gray-700">PIN code
              <input className={field} inputMode="numeric" autoComplete="postal-code" placeholder="500081"
                value={pincode} onChange={e => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </label>
          </div>
          <label className="flex items-start gap-3 text-sm text-gray-700">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#003B95]" checked={agree} onChange={e => setAgree(e.target.checked)} />
            <span>{CONSENT_TEXT}</span>
          </label>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <button type="submit" disabled={busy}
        className="w-full bg-[#003B95] text-white font-semibold py-3 rounded-lg hover:bg-[#002d73] disabled:opacity-60">
        {busy ? 'Saving\u2026' : stop ? 'Stop messages' : 'Get updates on WhatsApp'}
      </button>
      <p className="text-sm text-gray-500">
        {stop ? 'Changed your mind? ' : 'Already signed up? '}
        <button type="button" onClick={() => switchTo(!stop)} className="text-[#003B95] font-medium underline">
          {stop ? 'Sign up for updates' : 'Stop messages'}
        </button>
        {' · '}<Link href="/privacy" className="text-[#003B95] underline">Privacy Notice</Link>
      </p>
    </form>
  );
}
