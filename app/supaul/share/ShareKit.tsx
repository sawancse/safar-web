'use client';

/** Ready posts for WhatsApp status and Facebook, and the flyer. Every link carries who shared it, so admin shows what works. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { shareCode, trackedLink } from '@/lib/supaul';

const POSTS: { id: string; title: string; text: string }[] = [
  { id: 'all', title: 'पूरी शादी', text: 'शादी, पूजा या जन्मदिन की तैयारी कर रहे हैं?\nटेंट, मैरिज हॉल, गाड़ी, पंडित जी, सजावट और मेकअप, सुपौल और त्रिवेणीगंज में सब एक जगह।\nदाम देखिए या अपना नंबर दीजिए, टीम कॉल करेगी:' },
  { id: 'tent', title: 'टेंट हाउस', text: 'सुपौल और त्रिवेणीगंज में शादी का टेंट ₹50,000 से।\nफोटो और दाम देखिए, अपनी तारीख के लिए अभी पूछिए:' },
  { id: 'car', title: 'गाड़ी और ड्राइवर', text: 'बारात, विदाई या बाहर जाना हो? Scorpio और Swift, ड्राइवर के साथ, ₹10 प्रति किमी से।\nअपनी तारीख के लिए यहाँ पूछिए:' },
  { id: 'puja', title: 'पंडित जी', text: 'गृह प्रवेश या घर में पूजा है? पंडित जी यहाँ से बुक कीजिए, पूजा ₹2,000 से।' },
  { id: 'decor', title: 'सजावट', text: 'जन्मदिन, गृह प्रवेश या शादी की सजावट। जन्मदिन की सजावट ₹2,500 से।\nफोटो और दाम यहाँ देखिए:' },
  { id: 'makeup', title: 'मेकअप', text: 'शादी या पार्टी के लिए मेकअप, त्रिवेणीगंज में ₹2,000 से।\nयहाँ देखिए और बुक कीजिए:' },
];
const SIZES = [['status', 'WhatsApp स्टेटस'], ['post', 'Facebook / Instagram']] as const;
type Size = (typeof SIZES)[number][0];
const button = 'inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-4 font-bold';

export default function ShareKit() {
  const [who, setWho] = useState('');
  const [size, setSize] = useState<Size>('status');
  const [note, setNote] = useState('');
  useEffect(() => { try { setWho(localStorage.getItem('bk_share_who') ?? ''); } catch { /* storage blocked */ } }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3500); return () => clearTimeout(t); }, [note]);

  const source = size === 'status' ? 'whatsapp' : 'facebook';
  const message = (p: (typeof POSTS)[number]) => `${p.text}\n${trackedLink(source, who, p.id)}`;
  const missingCode = who.trim() !== '' && !shareCode(who);

  function saveWho(v: string) {
    setWho(v);
    try { localStorage.setItem('bk_share_who', v); } catch { /* storage blocked */ }
  }
  async function copy(p: (typeof POSTS)[number]) {
    try { await navigator.clipboard.writeText(message(p)); setNote('मैसेज कॉपी हो गया'); }
    catch { setNote('कॉपी नहीं हुआ। मैसेज को दबाकर चुनिए।'); }
  }
  async function share(p: (typeof POSTS)[number]) {
    const src = `/supaul/${size}-${p.id}.jpg`;
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `bhramankaro-${p.id}.jpg`, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) {
        // Some apps drop the text when an image is sent: it is on the clipboard too
        try { await navigator.clipboard.writeText(message(p)); } catch { /* not allowed */ }
        await navigator.share({ files: [file], text: message(p) });
        return;
      }
      const a = document.createElement('a');
      a.href = src; a.download = file.name; a.click();
      await copy(p);
      setNote('फोटो डाउनलोड हुई और मैसेज कॉपी हो गया');
    } catch (e: any) {
      if (e?.name !== 'AbortError') setNote('शेयर नहीं हुआ। फोटो को दबाकर सेव कीजिए।');
    }
  }

  return (
    <div lang="hi" className="mx-auto max-w-6xl px-4 py-8 leading-relaxed">
      <h1 className="text-3xl font-extrabold text-gray-900">शेयर किट: सुपौल और त्रिवेणीगंज</h1>
      <p className="mt-1 max-w-2xl text-gray-700">फोटो और मैसेज अपने स्टेटस, ग्रुप या Facebook पर लगाइए। आपके लिंक से आई हर ज़रूरत पर आपका नाम दिखेगा।</p>

      <div className="mt-6 grid gap-5 rounded-2xl bg-[#FFC22E] p-5 text-[#3d0a18] md:grid-cols-2">
        <label className="block font-bold" htmlFor="who">आपका या दुकान का नाम, अंग्रेज़ी में
          <input id="who" value={who} onChange={e => saveWho(e.target.value)} maxLength={40} placeholder="Bimal Tent" autoComplete="off"
            className="mt-1 w-full rounded-xl border border-[#5B0F24]/40 bg-white px-3 py-2.5 text-base font-normal text-gray-900" />
          {missingCode && <span className="mt-1 block text-sm font-normal">नाम अंग्रेज़ी अक्षरों में लिखिए, ताकि लिंक में आ सके।</span>}
        </label>
        <fieldset>
          <legend className="font-bold">कहाँ लगाना है?</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {SIZES.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={size === v} onClick={() => setSize(v)}
                className={`min-h-11 rounded-xl border px-4 font-bold ${size === v ? 'border-[#5B0F24] bg-[#5B0F24] text-white' : 'border-[#5B0F24]/40 bg-white'}`}>{l}</button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {POSTS.map(p => (
          <article key={p.id} className="flex flex-col">
            <h2 className="text-xl font-extrabold text-gray-900">{p.title}</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/supaul/${size}-${p.id}.jpg`} alt={`${p.title} का पोस्ट`} loading="lazy" width={1080} height={size === 'status' ? 1920 : 1080} className="mt-2 h-auto w-full rounded-xl" />
            <p className="mt-3 whitespace-pre-line text-gray-800 [overflow-wrap:anywhere]">{message(p)}</p>
            <div className="mt-auto flex gap-2 pt-3">
              <button type="button" onClick={() => share(p)} className={`${button} bg-[#003B95] text-white hover:bg-[#002b6e]`}>फोटो शेयर</button>
              <button type="button" onClick={() => copy(p)} className={`${button} border border-gray-400 text-gray-900 hover:bg-gray-50`}>मैसेज कॉपी</button>
            </div>
          </article>
        ))}
      </div>

      <section className="mt-12 rounded-2xl bg-[#5B0F24] p-6 text-white">
        <h2 className="text-2xl font-extrabold">दुकान के लिए पर्चा</h2>
        <p className="mt-1 max-w-xl">हर दुकान का अपना QR कोड बनाइए और छापिए। कौन सी दुकान से ग्राहक आया, यह पता चलेगा।</p>
        <Link href={`/supaul/flyer${shareCode(who) ? `?shop=${encodeURIComponent(who.trim())}` : ''}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#FFC22E] px-5 font-bold text-[#3d0a18]">पर्चा बनाइए</Link>
      </section>
      <div role="status" className={note ? 'fixed inset-x-4 bottom-6 z-[70] mx-auto max-w-sm rounded-xl bg-gray-900 px-4 py-3 text-center font-semibold text-white' : 'sr-only'}>{note}</div>
    </div>
  );
}
