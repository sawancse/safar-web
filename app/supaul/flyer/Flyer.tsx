'use client';

/** A5 flyer with a QR code for one shop: /supaul/flyer?shop=Ram Mithai. Prints one A5, or two on an A4 sheet to cut. */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { TEAM_PHONE, shareCode, trackedLink } from '@/lib/supaul';

const ITEMS = [['tent', 'टेंट'], ['hall', 'मैरिज हॉल'], ['decor', 'सजावट'], ['car', 'गाड़ी'], ['puja', 'पंडित जी'], ['makeup', 'मेकअप']];

function Sheet({ qr }: { qr: string }) {
  return (
    <div lang="hi" className="flex h-[210mm] w-[148mm] flex-none flex-col overflow-hidden bg-[#FFC22E] text-center text-[#5B0F24]">
      <div className="flex h-[17mm] flex-none items-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {[0, 1].map(i => <img key={i} src="/supaul/garland.svg" alt="" className="h-[11.1mm] w-[74mm] max-w-none" />)}
      </div>
      <p className="px-[8mm] text-[11.5mm] font-extrabold leading-[1.28]">शादी की पूरी तैयारी,<br />एक ही जगह</p>
      <p className="mt-[1.5mm] text-[5.2mm] font-semibold leading-snug text-[#3d0a18]">सुपौल और त्रिवेणीगंज के स्थानीय वेंडर</p>
      <div className="mt-[4mm] grid grid-cols-6 gap-[1.5mm] px-[8mm]">
        {ITEMS.map(([id, label]) => (
          <div key={id} className="flex flex-col items-center justify-end">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/supaul/${id}.svg`} alt="" className="w-[20mm]" />
            <span className="mt-[1mm] whitespace-nowrap text-[4mm] font-bold">{label}</span>
          </div>
        ))}
      </div>
      <div className="mt-[5mm] flex flex-1 flex-col items-center bg-[#5B0F24] pt-[6mm] text-white">
        <p className="text-[7mm] font-extrabold leading-tight">फोन से स्कैन कीजिए, दाम देखिए</p>
        <div className="mt-[4mm] h-[62mm] w-[62mm] rounded-[3mm] bg-white p-[4mm]" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="mt-[3.5mm] text-[5.6mm] font-bold leading-tight">bhramankaro.com/supaul</p>
        <p className="mt-[2mm] text-[5mm] leading-tight">कॉल या WhatsApp: <strong className="text-[6.4mm]">{TEAM_PHONE.slice(0, 5)} {TEAM_PHONE.slice(5)}</strong></p>
        <p className="mb-[5mm] mt-auto text-[4.4mm] font-bold">BhramanKaro</p>
      </div>
    </div>
  );
}

export default function Flyer() {
  const [shop, setShop] = useState(useSearchParams().get('shop') ?? '');
  const [two, setTwo] = useState(true);
  const [qr, setQr] = useState('');
  const link = trackedLink('flyer', shop, 'flyer').replace(/-flyer$/, '');
  const ready = shareCode(shop) !== '';

  useEffect(() => {
    let on = true;
    QRCode.toString(link, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#1b0512', light: '#ffffff' } }).then(s => { if (on) setQr(s); });
    return () => { on = false; };
  }, [link]);

  return (
    <div className="bg-gray-100 pb-10 print:bg-white print:pb-0">
      <style>{`@media print {
        @page { size: ${two ? 'A4 landscape' : 'A5 portrait'}; margin: 0; }
        html, body, * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        nav, header, footer { display: none !important; }
      }`}</style>
      <div className="mx-auto max-w-3xl px-4 py-6 leading-relaxed print:hidden" lang="hi">
        <h1 className="text-3xl font-extrabold text-gray-900">दुकान के लिए पर्चा</h1>
        <p className="text-gray-700">दुकान का नाम लिखिए। हर दुकान का QR कोड अलग बनता है, इसलिए पता चलेगा कि ग्राहक कहाँ से आया।</p>
        <label htmlFor="shop" className="mt-4 block font-bold text-gray-900">दुकान का नाम, अंग्रेज़ी में
          <input id="shop" value={shop} onChange={e => setShop(e.target.value)} maxLength={40} placeholder="Ram Mithai Triveniganj" autoComplete="off"
            className="mt-1 w-full rounded-xl border border-gray-400 bg-white px-3 py-2.5 text-base font-normal" />
        </label>
        <p className="mt-1 text-sm text-gray-700">{ready ? <>एडमिन में दिखेगा: <strong>flyer · {shareCode(shop)}</strong></> : 'नाम लिखने के बाद छाप सकते हैं।'}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => window.print()} disabled={!ready || !qr}
            className="min-h-12 rounded-xl bg-[#003B95] px-6 font-bold text-white hover:bg-[#002b6e] disabled:opacity-50">छापिए या PDF बनाइए</button>
          <label className="inline-flex min-h-11 items-center gap-2 text-gray-900"><input type="checkbox" checked={two} onChange={e => setTwo(e.target.checked)} className="h-5 w-5" />A4 कागज़ पर 2 पर्चे</label>
        </div>
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <div className="mx-auto flex w-fit print:mx-0">
          <Sheet qr={qr} />{two && <Sheet qr={qr} />}
        </div>
      </div>
    </div>
  );
}
