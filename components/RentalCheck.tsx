'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Rental, type RentalClaimLine, type RentalOwner } from '@/lib/api';
import { shrinkPhoto } from '@/lib/shrink-photo';

type Stage = 'DELIVERY' | 'RETURN';
type Problem = { itemKey: string; kind: string; amount: string; note: string };

const KINDS: [string, string, string][] = [
  ['BROKEN', 'Broken or damaged', 'टूटा या खराब'], ['NOT_WORKING', 'Not working', 'नहीं चल रहा'],
  ['DIRTY', 'Very dirty', 'बहुत गंदा'], ['MISSING', 'Missing piece', 'सामान कम है'],
];
const kindLabel = (kind: string) => KINDS.find(k => k[0] === kind)?.[1] ?? kind;
const rupees = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;
const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const button = 'rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50';

/**
 * Photos of rented appliances at delivery and return, "all fine" or a damage claim, and the customer's answer.
 * The server says what this person may do now. `hindi` adds Hindi for the vendor's job link.
 */
export default function RentalCheck({ owner, viewer, hindi = false, onSettled }: {
  owner: RentalOwner; viewer: 'vendor' | 'customer'; hindi?: boolean; onSettled?: () => void;
}) {
  const [rental, setRental] = useState<Rental | null>(null);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [disagree, setDisagree] = useState<string | null>(null);
  const t = (en: string, hi: string) => (hindi ? `${hi} / ${en}` : en);
  const ownerKey = 'token' in owner ? owner.token : owner.bookingId;

  const load = useCallback(async () => {
    try {
      setRental(await api.getRental(owner));
      setError('');
    } catch (e: any) {
      if (e?.status === 404) setGone(true);
      else setError(e?.message || 'Could not load the photos');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey]);

  // Photo links work for 15 minutes, so an open page gets new ones in time.
  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 10 * 60_000);
    return () => clearInterval(timer);
  }, [load]);

  async function run(action: () => Promise<Rental>, settles = false): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      setRental(await action());
      if (settles) onSettled?.();
      return true;
    } catch (e: any) {
      setError(e?.message || t('Could not save. Please try again.', 'सेव नहीं हुआ, फिर कोशिश करें'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (gone) return null;
  if (!rental) {
    return error ? (
      <div className="mt-4 mb-4 rounded-2xl border bg-white p-4 text-sm text-red-600" role="alert">
        {error} <button type="button" onClick={load} className="underline font-semibold">{t('Try again', 'फिर कोशिश करें')}</button>
      </div>
    ) : null;
  }

  const { claim } = rental;
  const mine = viewer === 'vendor' ? 'VENDOR' : 'CUSTOMER';
  const quiet = !rental.photos.length && !rental.canAddDelivery && !rental.canAddReturn && !rental.canReturn && !claim;
  if (quiet) {
    return rental.depositPaise > 0 && ['UNPAID', 'HELD'].includes(rental.depositStatus ?? '') ? (
      <div className="mt-4 mb-4 rounded-2xl border bg-white p-4 text-sm text-gray-600">
        <b className="text-gray-900">{t('Photos at delivery and return', 'डिलीवरी और वापसी की फोटो')}</b>
        <p>{t('Photos of the appliances can be added here from the day before delivery.', 'डिलीवरी से एक दिन पहले यहाँ फोटो डाल सकते हैं।')}</p>
      </div>
    ) : null;
  }
  const vendorHas = (stage: Stage, key: string) => rental.photos.some(p => p.stage === stage && p.side === 'VENDOR' && p.itemKey === key);
  const missingDelivery = rental.items.filter(i => !vendorHas('DELIVERY', i.key));

  function report() {
    const lines: RentalClaimLine[] = (problems ?? []).map(p => ({ itemKey: p.itemKey, kind: p.kind, amountPaise: Math.round(Number(p.amount || 0) * 100), note: p.note.trim() }));
    const total = lines.reduce((s, l) => s + l.amountPaise, 0);
    if (!lines.length || lines.some(l => !(l.amountPaise >= 100) || l.note.length < 5)) {
      setError(t('Enter an amount and a few words for each problem.', 'हर नुकसान की रकम और कुछ शब्द लिखें'));
      return;
    }
    if (total > rental!.depositPaise) {
      setError(t(`The total can't be more than the deposit of ${rupees(rental!.depositPaise)}.`, `कुल रकम ${rupees(rental!.depositPaise)} से ज़्यादा नहीं हो सकती`));
      return;
    }
    if (!confirm(t(`Ask for ${rupees(total)}? You can't change the photos after this. The customer answers first.`, `${rupees(total)} माँगें? इसके बाद फोटो नहीं बदलेंगी।`))) return;
    run(() => api.confirmRentalReturn(owner, { allFine: false, lines }), true).then(ok => { if (ok) setProblems(null); });
  }

  function allFine() {
    if (!confirm(t(`Everything came back fine? The full deposit of ${rupees(rental!.depositPaise)} goes back to the customer. This can't be undone.`,
      `सब सामान ठीक वापस मिला? पूरा डिपॉज़िट ${rupees(rental!.depositPaise)} ग्राहक को वापस जाएगा।`))) return;
    run(() => api.confirmRentalReturn(owner, { allFine: true, lines: [] }), true);
  }

  function agree() {
    if (!confirm(`Agree that the vendor keeps ${rupees(claim!.amountPaise)}? ${rupees(rental!.depositPaise - claim!.amountPaise)} is refunded to you. This can't be undone.`)) return;
    run(() => api.answerRentalClaim(rental!.bookingId, { agree: true }), true);
  }

  return (
    <section className="mt-4 mb-4 rounded-2xl border border-gray-200 bg-white p-4 text-gray-900" aria-label="Appliance photos">
      <h2 className="font-bold">{t('Photos of the appliances', 'सामान की फोटो')}</h2>
      <p className="mt-1 text-sm text-gray-600">
        {viewer === 'vendor'
          ? t('Take photos before you hand over the items. Without them you can\u2019t claim damage.', 'सामान देने से पहले फोटो लें। बिना फोटो नुकसान नहीं माँग सकते।')
          : 'Check the delivery photos before you give the start code. You can add your own.'}
      </p>

      {rental.items.map(item => (
        <div key={item.key} className="mt-4 border-t pt-4">
          <h3 className="font-semibold">{item.label}{item.qty > 1 ? ` × ${item.qty}` : ''}</h3>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <Photos rental={rental} item={item} stage="DELIVERY" mine={mine} owner={owner} t={t} onChange={setRental} />
            {(rental.canAddReturn || rental.photos.some(p => p.stage === 'RETURN')) && <Photos rental={rental} item={item} stage="RETURN" mine={mine} owner={owner} t={t} onChange={setRental} />}
          </div>
        </div>
      ))}

      {viewer === 'vendor' && rental.canAddDelivery && <DeliveryNote key={String(rental.working) + rental.deliveryNote} rental={rental} t={t} busy={busy}
        save={d => run(() => api.saveRentalDelivery(owner, d))} />}
      {!(viewer === 'vendor' && rental.canAddDelivery) && (rental.working || rental.deliveryNote) && (
        <p className="mt-4 text-sm text-gray-700">
          {rental.working && t('Shown working at delivery.', 'डिलीवरी पर चलाकर दिखाया।')}{rental.deliveryNote && <> {t('Note at delivery', 'डिलीवरी का नोट')}: “{rental.deliveryNote}”</>}
        </p>
      )}

      {rental.canReturn && !problems && (
        <div className="mt-5 border-t pt-4">
          <h3 className="font-semibold">{t('Items came back?', 'सामान वापस मिल गया?')}</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={busy} onClick={allFine} className={`${button} bg-green-600 text-white`}>{t('All fine, refund the deposit', 'सब ठीक है')}</button>
            <button type="button" disabled={busy} onClick={() => setProblems([{ itemKey: rental.items[0].key, kind: 'BROKEN', amount: '', note: '' }])}
              className={`${button} border border-gray-300 bg-white`}>{t('Report damage', 'नुकसान बताएँ')}</button>
          </div>
        </div>
      )}

      {rental.canReturn && problems && (
        <div className="mt-5 border-t pt-4">
          <h3 className="font-semibold">{t('What is wrong?', 'क्या नुकसान है?')}</h3>
          <p className="text-sm text-gray-600">{t('Add return photos of the damage above first.', 'पहले ऊपर वापसी में नुकसान की फोटो डालें।')}</p>
          {missingDelivery.length > 0 && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
              {t('No delivery photos, so only a missing piece can be claimed:', 'डिलीवरी की फोटो नहीं है, सिर्फ़ कम सामान माँग सकते हैं:')} {missingDelivery.map(i => i.label).join(', ')}
            </p>
          )}
          {problems.map((p, i) => {
            const set = (part: Partial<Problem>) => setProblems(all => all!.map((x, n) => (n === i ? { ...x, ...part } : x)));
            return (
              <div key={i} className="mt-3 grid gap-2 rounded-xl bg-gray-50 p-3 sm:grid-cols-2">
                <select aria-label="Item" value={p.itemKey} onChange={e => set({ itemKey: e.target.value })} className="min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5">
                  {rental.items.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}
                </select>
                <select aria-label="Problem" value={p.kind} onChange={e => set({ kind: e.target.value })} className="min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5">
                  {KINDS.map(([k, en, hi]) => <option key={k} value={k}>{t(en, hi)}</option>)}
                </select>
                <input aria-label="Amount in rupees" inputMode="numeric" value={p.amount} onChange={e => set({ amount: e.target.value.replace(/\D/g, '').slice(0, 7) })}
                  placeholder={t('Repair cost ₹', 'मरम्मत का खर्च ₹')} className="min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5" />
                <input aria-label="What happened" value={p.note} maxLength={300} onChange={e => set({ note: e.target.value })}
                  placeholder={t('What happened', 'क्या हुआ')} className="min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5" />
                {problems.length > 1 && <button type="button" onClick={() => setProblems(all => all!.filter((_, n) => n !== i))} className="py-1 text-left text-sm text-red-600 underline">{t('Remove', 'हटाएँ')}</button>}
              </div>
            );
          })}
          <button type="button" onClick={() => setProblems(all => [...all!, { itemKey: rental.items[0].key, kind: 'MISSING', amount: '', note: '' }])} className="mt-2 py-2 text-sm font-semibold text-blue-700">
            + {t('Another problem', 'एक और नुकसान')}
          </button>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={busy} onClick={report} className={`${button} bg-orange-600 text-white`}>{t('Send to the customer', 'ग्राहक को भेजें')}</button>
            <button type="button" disabled={busy} onClick={() => { setProblems(null); setError(''); }} className={`${button} border border-gray-300 bg-white`}>{t('Cancel', 'रद्द करें')}</button>
          </div>
        </div>
      )}

      {claim && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <h3 className="font-semibold">{t(`Damage reported: ${rupees(claim.amountPaise)}`, `नुकसान बताया: ${rupees(claim.amountPaise)}`)}</h3>
          <ul className="mt-1 text-sm">
            {claim.lines.map((l, i) => <li key={i}>{l.label}: {kindLabel(l.kind)}, {rupees(l.amountPaise)}. “{l.note}”</li>)}
          </ul>
          {claim.customerNote && <p className="mt-2 text-sm">{t('Customer', 'ग्राहक')}: “{claim.customerNote}”</p>}
          <p className="mt-2 text-sm font-medium">
            {claim.status === 'WAITING' && (viewer === 'customer' ? `Please answer by ${time(claim.answerBy)}.` : t(`The customer can answer until ${time(claim.answerBy)}.`, `ग्राहक ${time(claim.answerBy)} तक जवाब दे सकता है।`))}
            {['DISPUTED', 'NO_ANSWER'].includes(claim.status) && t('BhramanKaro is looking at both sides and will decide.', 'BhramanKaro दोनों तरफ देखकर फैसला करेगा।')}
            {claim.status === 'AGREED' && t(`Agreed. The vendor gets ${rupees(claim.amountPaise)}.`, `ग्राहक मान गया। आपको ${rupees(claim.amountPaise)} मिलेंगे।`)}
            {claim.status === 'DECIDED' && <>{t(`BhramanKaro decided: the vendor gets ${rupees(claim.decidedPaise ?? 0)}.`, `फैसला: वेंडर को ${rupees(claim.decidedPaise ?? 0)}।`)} “{claim.decidedNote}”</>}
          </p>
          {rental.canAnswer && (
            disagree === null ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button type="button" disabled={busy} onClick={agree} className={`${button} bg-green-600 text-white`}>Agree to {rupees(claim.amountPaise)}</button>
                {claim.status !== 'DISPUTED' && <button type="button" disabled={busy} onClick={() => setDisagree('')} className={`${button} border border-gray-300 bg-white`}>Disagree</button>}
              </div>
            ) : (
              <div className="mt-3">
                <label className="text-sm font-medium" htmlFor="why">Why do you disagree? You can also add your own return photos above.</label>
                <textarea id="why" rows={3} maxLength={500} value={disagree} onChange={e => setDisagree(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <button type="button" disabled={busy || disagree.trim().length < 5} className={`${button} bg-orange-600 text-white`}
                    onClick={() => run(() => api.answerRentalClaim(rental.bookingId, { agree: false, note: disagree.trim() })).then(ok => { if (ok) setDisagree(null); })}>Send to BhramanKaro</button>
                  <button type="button" onClick={() => setDisagree(null)} className={`${button} border border-gray-300 bg-white`}>Back</button>
                </div>
              </div>
            )
          )}
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
      <p className="mt-4 text-xs text-gray-500">{t('Only the customer, the vendor and BhramanKaro can see these photos.', 'ये फोटो सिर्फ़ ग्राहक, वेंडर और BhramanKaro देख सकते हैं।')}</p>
    </section>
  );
}

/** One item at one time: everybody's photos, and a button that takes several at once. */
function Photos({ rental, item, stage, mine, owner, t, onChange }: {
  rental: Rental; item: Rental['items'][number]; stage: Stage; mine: string; owner: RentalOwner;
  t: (en: string, hi: string) => string; onChange: (r: Rental) => void;
}) {
  const [progress, setProgress] = useState('');
  const [failed, setFailed] = useState<File[]>([]);
  const [why, setWhy] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const shown = rental.photos.filter(p => p.stage === stage && p.itemKey === item.key);
  const left = rental.maxPhotos - shown.filter(p => p.side === mine).length;
  const canAdd = stage === 'DELIVERY' ? rental.canAddDelivery : rental.canAddReturn;

  async function upload(files: File[]) {
    const now = files.slice(0, left), lost: File[] = [];
    let reason = files.length > left ? t(`Only ${left} more fit here.`, `यहाँ सिर्फ़ ${left} और फोटो आ सकती हैं।`) : '';
    setFailed([]);
    setWhy('');
    for (let i = 0; i < now.length; i++) {
      setProgress(`${i + 1} / ${now.length}`);
      try {
        onChange(await api.addRentalPhoto(owner, stage, item.key, await shrinkPhoto(now[i])));
      } catch (e: any) {
        lost.push(now[i]);
        reason = e?.message || t('Check your internet.', 'इंटरनेट देखें।');
      }
    }
    setProgress('');
    setFailed(lost);
    setWhy(reason);
    if (input.current) input.current.value = '';
  }

  async function remove(id: string) {
    setWhy('');
    try { onChange(await api.removeRentalPhoto(owner, id)); } catch (e: any) { setWhy(e?.message || 'Could not remove the photo'); }
  }

  return (
    <div>
      <p className="text-sm font-medium text-gray-700">{stage === 'DELIVERY' ? t('At delivery', 'डिलीवरी पर') : t('At return', 'वापसी पर')}</p>
      {shown.length === 0 && !canAdd && <p className="text-sm text-gray-500">{t('No photos', 'कोई फोटो नहीं')}</p>}
      <ul className="mt-1 grid grid-cols-3 gap-2">
        {shown.map(p => (
          <li key={p.id} className="relative min-w-0">
            {p.url ? (
              <a href={p.url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`${item.label}, ${stage === 'DELIVERY' ? 'delivery' : 'return'}`} className="aspect-square w-full rounded-lg border object-cover" />
              </a>
            ) : <span className="flex aspect-square items-center justify-center rounded-lg border bg-gray-50 text-xs text-gray-500">Photo saved</span>}
            <span className="block truncate text-[11px] text-gray-500">{p.side === 'VENDOR' ? t('Vendor', 'वेंडर') : t('Customer', 'ग्राहक')}</span>
            <span className="block text-[11px] leading-tight text-gray-500">{time(p.at)}</span>
            {p.removable && <button type="button" onClick={() => remove(p.id)} aria-label="Remove photo" className="absolute right-0 top-0 h-8 w-8 rounded-bl-lg rounded-tr-lg bg-black/60 text-white">×</button>}
          </li>
        ))}
      </ul>
      {canAdd && left > 0 && (
        <label className={`mt-2 block cursor-pointer rounded-xl border border-dashed border-gray-400 px-3 py-3 text-center text-sm font-semibold focus-within:ring-2 ${progress ? 'opacity-60' : ''}`}>
          {progress ? t(`Uploading ${progress}`, `अपलोड हो रही है ${progress}`) : <>📷 {t('Add photos', 'फोटो डालें')}</>}
          <span className="block text-xs font-normal text-gray-500">{t(`You can choose several, ${left} left`, `एक साथ कई चुनें, ${left} बाकी`)}</span>
          <input ref={input} type="file" accept="image/*" multiple disabled={!!progress} className="sr-only" aria-label={`${stage === 'DELIVERY' ? 'Delivery' : 'Return'} photos of ${item.label}`}
            onChange={e => { const f = Array.from(e.target.files ?? []); if (f.length) upload(f); }} />
        </label>
      )}
      {(why || failed.length > 0) && (
        <p className="mt-1 text-sm text-red-600" role="alert">
          {failed.length > 0 && t(`${failed.length} not uploaded.`, `${failed.length} फोटो अपलोड नहीं हुई।`)} {why}{' '}
          {failed.length > 0 && <button type="button" className="font-semibold underline" onClick={() => upload(failed)}>{t('Try again', 'फिर कोशिश करें')}</button>}
        </p>
      )}
    </div>
  );
}

function DeliveryNote({ rental, busy, save, t }: {
  rental: Rental; busy: boolean; save: (d: { working: boolean; note: string }) => void; t: (en: string, hi: string) => string;
}) {
  const [working, setWorking] = useState(rental.working);
  const [note, setNote] = useState(rental.deliveryNote ?? '');
  const changed = working !== rental.working || note.trim() !== (rental.deliveryNote ?? '');
  return (
    <div className="mt-4 border-t pt-4">
      <label className="flex items-start gap-3 text-sm font-medium">
        <input type="checkbox" checked={working} onChange={e => setWorking(e.target.checked)} className="mt-0.5 h-5 w-5" />
        {t('I switched everything on in front of the customer and it works', 'मैंने ग्राहक के सामने सब चलाकर दिखाया, सब चल रहा है')}
      </label>
      <label className="mt-3 block text-sm font-medium">{t('Old scratches or marks', 'पुराने निशान या खरोंच')}
        <textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal" />
      </label>
      <button type="button" disabled={busy || !changed} onClick={() => save({ working, note: note.trim() })} className={`${button} mt-2 w-full bg-gray-900 text-white sm:w-auto`}>
        {changed ? t('Save', 'सेव करें') : t('Saved', 'सेव है')}
      </button>
    </div>
  );
}
