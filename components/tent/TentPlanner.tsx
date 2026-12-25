'use client';

/** Pick the function and the guests: shows what to ask for, and sends both with the call-back request. */
import { useState } from 'react';
import EnquiryForm from '@/components/EnquiryForm';
import { EVENTS, GUESTS, SQFT_PER_GUEST, type EventId, type Lang } from '@/lib/tents';

const T = {
  en: { h: 'What are you planning?', guests: 'About how many guests?', tent: 'Tent to ask for', need: 'Usually needed', space: (n: string) => `Space: about ${n} sq ft`, hint: 'For guests who sit and eat. The stage and kitchen are extra.', form: (e: string, c: string) => `${e} in ${c}: get a call back` },
  hi: { h: 'क्या कार्यक्रम है?', guests: 'करीब कितने मेहमान?', tent: 'कौन सा टेंट पूछें', need: 'आम तौर पर क्या लगता है', space: (n: string) => `जगह: करीब ${n} वर्ग फुट`, hint: 'बैठकर खाने वाले मेहमानों के लिए। स्टेज और रसोई की जगह अलग।', form: (e: string, c: string) => `${c}, ${e}: कॉल मँगवाइए` },
};

export default function TentPlanner({ lang, city, cityEn, events }: { lang: Lang; city: string; cityEn: string; events: EventId[] }) {
  const [event, setEvent] = useState<EventId>(events[0]);
  const [guests, setGuests] = useState(250);
  const t = T[lang], e = EVENTS[event];
  const pill = (on: boolean) => `min-h-11 rounded-full border-2 px-4 font-semibold ${on ? 'border-[var(--deep)] bg-[var(--deep)] text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-[var(--deep)]'}`;
  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div>
        <h2 className="text-2xl font-extrabold text-gray-900">{t.h}</h2>
        <div role="group" aria-label={t.h} className="mt-3 flex flex-wrap gap-2">
          {events.map(id => <button key={id} type="button" aria-pressed={event === id} onClick={() => setEvent(id)} className={pill(event === id)}>{EVENTS[id][lang]}</button>)}
        </div>
        <h3 className="mt-6 font-bold text-gray-900">{t.guests}</h3>
        <div role="group" aria-label={t.guests} className="mt-2 flex flex-wrap gap-2">
          {GUESTS.map(n => <button key={n} type="button" aria-pressed={guests === n} onClick={() => setGuests(n)} className={pill(guests === n)}>{n.toLocaleString('en-IN')}</button>)}
        </div>
        <div aria-live="polite" className="mt-6 border-l-4 border-[var(--deep)] pl-5">
          <p className="text-gray-700">{t.tent}</p>
          <p className="text-xl font-bold text-gray-900">{e.tent[lang]}</p>
          <p className="mt-2 font-semibold text-gray-900">{t.space((guests * SQFT_PER_GUEST).toLocaleString('en-IN'))}</p>
          <p className="text-sm text-gray-600">{t.hint}</p>
          <p className="mt-4 text-gray-700">{t.need}</p>
          <ul className="mt-1 grid list-disc gap-x-6 gap-y-1 pl-5 text-gray-900 sm:grid-cols-2">{e.need[lang].map(x => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      <EnquiryForm need="TENT_HOUSE" city={cityEn} lang={lang} title={t.form(e[lang], city)} note={`${e.en}, about ${guests} guests`} />
    </div>
  );
}
