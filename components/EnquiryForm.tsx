'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { sendEnquiry } from '@/lib/api';
import { ENQUIRY_TEXT, HINDI_NEEDS } from '@/lib/enquiry-text';
import { POPULAR_CITIES } from '@/lib/service-search';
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

/** 'Whitefield, Bangalore' or 'Bangalore, 560087' → city and area, for the two boxes. */
const splitPlace = (raw: string): [city: string, area: string] => {
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
  const at = parts.findLastIndex(p => !/\d/.test(p));
  return at < 0 ? [raw.trim(), ''] : [parts[at], parts.filter((_, i) => i !== at).join(', ')];
};

/** "Tell us what you need": BhramanKaro staff call the customer back. The request is not sent to a vendor. */
export default function EnquiryForm({ need = '', city: startCity = '', date: startDate = '', listingId, vendorName, title, intro, note, lang = 'en' }: {
  need?: string; city?: string; date?: string; listingId?: string; vendorName?: string; title?: string; intro?: string; note?: string; lang?: 'en' | 'hi';
}) {
  const id = useId();
  const t = ENQUIRY_TEXT[lang];
  const needs = lang === 'hi' ? Object.entries(HINDI_NEEDS) : NEEDS;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [type, setType] = useState(NEEDS.some(([v]) => v === need) ? need : '');
  const [city, setCity] = useState(() => splitPlace(startCity)[0]);
  // On a vendor's page the start city is the vendor's: their area is not the customer's
  const [area, setArea] = useState(() => (listingId ? '' : splitPlace(startCity)[1]));
  const [date, setDate] = useState(startDate);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const mobile = tenDigits(phone);
    const problem = !name.trim() ? t.noName
      : !/^[6-9]\d{9}$/.test(mobile) ? t.noPhone
        : email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? t.badEmail
        : !type ? t.noNeed
          : !city.trim() ? t.noCity : '';
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await sendEnquiry({
        name, phone: mobile, email: email.trim() || undefined, serviceType: type, city, area: area.trim() || undefined, eventDate: date || undefined, message: [note, message.trim()].filter(Boolean).join('. ').slice(0, 500) || undefined,
        listingId, page: window.location.pathname, ...campaign(),
      });
      track('generate_lead', { service_type: type, from: listingId ? 'vendor_page' : window.location.pathname.split('/')[1] || 'form' });
      setDone(true);
    } catch (err: any) {
      setError((lang === 'en' && err?.message) || t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="enquiry" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:p-6">
      {done ? (
        <div role="status">
          <h2 id={`${id}-t`} className="text-lg font-bold text-gray-900">{t.thanks}</h2>
          <p className="mt-1 text-sm text-gray-700">{t.next(tenDigits(phone))}</p>
        </div>
      ) : (
        <form onSubmit={submit} onChange={() => setError('')} noValidate>
          <h2 id={`${id}-t`} className="text-lg font-bold text-gray-900">{title ?? t.title}</h2>
          <p className="mt-1 text-sm text-gray-700">
            {vendorName ? <>Questions about {vendorName}, or not sure what to book? Our team will help. It&apos;s free.</>
              : intro ?? t.intro}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={label}>{t.name}
              <input className={field} value={name} onChange={e => setName(e.target.value)} maxLength={120} autoComplete="name" />
            </label>
            <label className={label}>{t.phone}
              <input className={field} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={20}
                value={phone} onChange={e => setPhone(e.target.value)} />
            </label>
            <label className={label}>{t.email} <span className="font-normal text-gray-600">{t.moreHint}</span>
              <input className={field} type="email" inputMode="email" autoComplete="email" maxLength={160}
                value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            <label className={label}>{t.need}
              <select className={field} value={type} onChange={e => setType(e.target.value)}>
                <option value="">{t.choose}</option>
                {needs.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className={label}>{t.city}
              <input className={field} value={city} onChange={e => setCity(e.target.value)} maxLength={80} placeholder={t.cityHint} list={`${id}-c`} autoComplete="address-level2" />
              <datalist id={`${id}-c`}>{POPULAR_CITIES.map(c => <option key={c} value={c} />)}</datalist>
            </label>
            <label className={label}>{t.area} <span className="font-normal text-gray-600">{t.moreHint}</span>
              <input className={field} value={area} onChange={e => setArea(e.target.value)} maxLength={80} />
            </label>
            <label className={label}>{t.date} <span className="font-normal text-gray-600">{t.dateHint}</span>
              <input className={field} type="date" min={todayIST()} value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className={label}>{t.more} <span className="font-normal text-gray-600">{t.moreHint}</span>
              <input className={field} value={message} onChange={e => setMessage(e.target.value)} maxLength={500} />
            </label>
          </div>
          {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy}
            className="mt-4 w-full rounded-xl bg-[#003B95] px-6 py-3 text-sm font-semibold text-white hover:bg-[#002b6e] disabled:opacity-60 sm:w-auto">
            {busy ? t.sending : t.send}
          </button>
          <p className="mt-3 text-xs text-gray-600">
            {t.privacy} <Link href="/privacy" className="underline">{t.privacyLink}</Link>
          </p>
        </form>
      )}
    </section>
  );
}
