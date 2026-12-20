'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { SESSIONS, VenuePricing, VenueSession, estimateVenue, rupees } from '@/lib/venue';

// Form state keeps rupees / counts as strings; converted on save.
type PkgForm = { id: string; name: string; type: 'VEG' | 'NON_VEG'; plate: string; includes: string };
type ExtraForm = { id: string; name: string; price: string; includes: string };
type SpaceForm = { name: string; kind: string; seated: string; floating: string };

const input = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
const toPaise = (s: string) => Math.round((Number(s) || 0) * 100);
const toRs = (p?: number | null) => (p == null ? '' : String(p / 100));
const digits = (v: string) => v.replace(/[^0-9.]/g, '');
const newId = () => `p${Math.random().toString(36).slice(2, 7)}`;

const SPACE_KINDS = [
  { value: 'INDOOR', label: 'Indoor hall' },
  { value: 'OUTDOOR', label: 'Lawn / outdoor' },
  { value: 'POOLSIDE', label: 'Poolside' },
  { value: 'TERRACE', label: 'Terrace' },
];

const EXTRA_IDEAS = ['Tent / shamiana', 'Stage & mandap', 'Flower decoration', 'Lighting', 'DJ & sound', 'Generator'];

const STARTER_PACKAGES: PkgForm[] = [
  { id: 'veg-std', name: 'Standard Veg', type: 'VEG', plate: '800', includes: 'Welcome drink, 2 starters, 4 main course, 2 desserts' },
  { id: 'nonveg-std', name: 'Standard Non-veg', type: 'NON_VEG', plate: '1100', includes: 'Welcome drink, 3 starters, 5 main course, 2 desserts' },
];

export default function VenuePricingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listingId = String(params?.id ?? '');
  const [listing, setListing] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [sessions, setSessions] = useState<Record<VenueSession, boolean>>({ LUNCH: true, DINNER: true, FULL_DAY: false });
  const [rental, setRental] = useState<Record<VenueSession, string>>({ LUNCH: '0', DINNER: '0', FULL_DAY: '0' });
  const [minGuests, setMinGuests] = useState('100');
  const [maxGuests, setMaxGuests] = useState('500');
  const [packages, setPackages] = useState<PkgForm[]>(STARTER_PACKAGES);
  const [cateringOptional, setCateringOptional] = useState(false);
  const [spaces, setSpaces] = useState<SpaceForm[]>([{ name: 'Main hall', kind: 'INDOOR', seated: '300', floating: '500' }]);
  const [extras, setExtras] = useState<ExtraForm[]>([]);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  function hydrate(l: any) {
    setListing(l);
    setPhotos(l.venue?.photos ?? []);
    const p: VenuePricing | null | undefined = l.venue?.pricing;
    if (!p) return;
    setSessions({ LUNCH: p.sessions.includes('LUNCH'), DINNER: p.sessions.includes('DINNER'), FULL_DAY: p.sessions.includes('FULL_DAY') });
    setRental({ LUNCH: toRs(p.rentalPaise?.LUNCH ?? 0), DINNER: toRs(p.rentalPaise?.DINNER ?? 0), FULL_DAY: toRs(p.rentalPaise?.FULL_DAY ?? 0) });
    setMinGuests(String(p.minGuests));
    setMaxGuests(String(p.maxGuests));
    setPackages(p.packages.map(x => ({ id: x.id, name: x.name, type: x.type, plate: toRs(x.perPlatePaise), includes: x.includes ?? '' })));
    setCateringOptional(!!p.cateringOptional);
    setSpaces(p.spaces.map(s => ({ name: s.name, kind: s.kind, seated: String(s.seated), floating: String(s.floating) })));
    setExtras((p.extras ?? []).map(x => ({ id: x.id, name: x.name, price: toRs(x.pricePaise), includes: x.includes ?? '' })));
    setNotes(p.notes ?? '');
  }

  useEffect(() => {
    if (!localStorage.getItem('access_token')) { router.push(`/auth?next=/vendor/listings/${listingId}/venue`); return; }
    (async () => {
      try {
        const mine = await api.getMyServiceListings(token());
        const l = (mine || []).find((x: any) => x.id === listingId);
        if (!l) { setError('Listing not found'); return; }
        if (l.serviceType !== 'VENUE') { setError('This page is only for venues'); return; }
        hydrate(l);
      } catch (e: any) {
        setError(e?.message || 'Could not load your venue');
      } finally {
        setLoading(false);
      }
    })();
    /* eslint-disable-next-line */
  }, [listingId]);

  function pricing(): VenuePricing {
    const chosen = SESSIONS.map(s => s.key).filter(k => sessions[k]);
    return {
      sessions: chosen,
      rentalPaise: Object.fromEntries(chosen.map(k => [k, toPaise(rental[k])])),
      minGuests: Number(minGuests) || 0,
      maxGuests: Number(maxGuests) || 0,
      packages: packages.map(p => ({ id: p.id, name: p.name.trim(), type: p.type, perPlatePaise: toPaise(p.plate), ...(p.includes.trim() ? { includes: p.includes.trim() } : {}) })),
      cateringOptional,
      spaces: spaces.filter(s => s.name.trim()).map(s => ({ name: s.name.trim(), kind: s.kind, seated: Number(s.seated) || 0, floating: Number(s.floating) || 0 })),
      extras: extras.filter(x => x.name.trim() || x.price).map(x => ({ id: x.id, name: x.name.trim(), pricePaise: toPaise(x.price), ...(x.includes.trim() ? { includes: x.includes.trim() } : {}) })),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
  }

  async function save() {
    setSaving(true); setError(null); setNotice(null);
    try {
      const saved = await api.setVenuePricing(listingId, pricing(), token());
      hydrate(saved);
      setNotice('Saved. Customers see these prices on your venue page right away.');
    } catch (e: any) {
      setError(e?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true); setError(null);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, 20 - photos.length)) {
        if (!f.type.startsWith('image/')) continue;
        urls.push(await api.uploadGenericFile(f, 'venue-photos', token()));
      }
      await savePhotos([...photos, ...urls]);
    } catch (e: any) {
      setError(e?.message || 'Photo upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function savePhotos(next: string[]) {
    await api.updateServiceListing(listingId, { typeAttributes: { photos: next } }, token());
    setPhotos(next);
  }

  // Sample: dinner (or first session) for the larger of 300 or the minimum guarantee, cheapest veg package.
  let sample: { label: string; total: number; food: number; rental: number; billable: number } | null = null;
  try {
    const p = pricing();
    const s = p.sessions.includes('DINNER') ? 'DINNER' : p.sessions[0];
    const veg = [...p.packages].filter(x => x.type === 'VEG').sort((a, b) => a.perPlatePaise - b.perPlatePaise)[0] ?? p.packages[0];
    const guests = Math.min(Math.max(300, p.minGuests), p.maxGuests || 300);
    if (s && (veg || p.cateringOptional)) {
      const e = estimateVenue(p, s, guests, veg?.id ?? null);
      sample = { label: `${guests} guests · ${SESSIONS.find(x => x.key === s)?.label} · ${veg?.name ?? 'venue only'}`, total: e.total, food: e.food, rental: e.rental, billable: e.billable };
    }
  } catch { /* incomplete form */ }

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-10 text-sm text-gray-500">Loading…</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 pb-28">
      <Link href="/vendor/dashboard" className="text-sm text-orange-500 hover:underline">← My listings</Link>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900 mt-1">Menus &amp; pricing</h1>
      <p className="text-sm text-gray-500 mb-6">
        {listing?.businessName ? <><span className="font-medium text-gray-700">{listing.businessName}</span> · </> : null}
        Customers see your per-plate menus and pick a date and session. You confirm every request (and can revise the quote) before they pay the advance.
      </p>

      {error && <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">{error}</div>}
      {notice && <div className="mb-4 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg px-3 py-2">{notice}</div>}

      {listing && <>
        {/* Photos */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <h2 className="font-semibold text-gray-900">Photos</h2>
          <p className="text-xs text-gray-500 mb-3">Halls, lawns, decor setups, dining area, rooms. The first photo is the cover. Up to 20.</p>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {photos.map((u, i) => (
              <div key={u} className="relative group aspect-square rounded-lg overflow-hidden border bg-gray-100">
                <img src={u} alt="" className="w-full h-full object-cover" />
                {i === 0 && <span className="absolute top-1 left-1 text-[10px] bg-black/60 text-white rounded px-1.5">Cover</span>}
                <div className="absolute inset-x-0 bottom-0 flex justify-between p-1 opacity-0 group-hover:opacity-100 transition">
                  {i > 0
                    ? <button type="button" onClick={() => savePhotos([u, ...photos.filter(x => x !== u)])} className="text-[10px] bg-white/90 rounded px-1.5">Make cover</button>
                    : <span />}
                  <button type="button" onClick={() => savePhotos(photos.filter(x => x !== u))} className="text-[10px] bg-white/90 text-red-600 rounded px-1.5">Remove</button>
                </div>
              </div>
            ))}
            {photos.length < 20 && (
              <label className="aspect-square rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-xs text-gray-500 cursor-pointer hover:border-orange-400">
                <span className="text-2xl">＋</span>{uploading ? 'Uploading…' : 'Add photos'}
                <input type="file" accept="image/*" multiple className="hidden" disabled={uploading} onChange={e => addPhotos(e.target.files)} />
              </label>
            )}
          </div>
        </section>

        {/* Sessions + rental */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <h2 className="font-semibold text-gray-900">Sessions &amp; venue rental</h2>
          <p className="text-xs text-gray-500 mb-3">Which slots you book, and the venue charge for each on top of food. Put 0 if food covers it.</p>
          <div className="space-y-2">
            {SESSIONS.map(s => (
              <div key={s.key} className="flex items-center gap-3">
                <label className="flex items-center gap-2 w-40 shrink-0 text-sm">
                  <input type="checkbox" checked={sessions[s.key]} onChange={e => setSessions(v => ({ ...v, [s.key]: e.target.checked }))} />
                  <span className="font-medium">{s.label}</span>
                </label>
                <span className="text-xs text-gray-400 w-36 hidden sm:block">{s.hint}</span>
                <div className="relative flex-1 max-w-[12rem]">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 mt-0.5 text-sm text-gray-400">₹</span>
                  <input value={rental[s.key]} disabled={!sessions[s.key]} inputMode="numeric"
                    onChange={e => setRental(v => ({ ...v, [s.key]: digits(e.target.value) }))}
                    className={`${input} pl-7 disabled:bg-gray-50 disabled:text-gray-300`} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Guests */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <h2 className="font-semibold text-gray-900">Guests</h2>
          <div className="grid grid-cols-2 gap-3 mt-2">
            <label className="block">
              <span className="text-xs font-medium text-gray-600">Minimum guarantee (plates billed)</span>
              <input value={minGuests} onChange={e => setMinGuests(digits(e.target.value))} inputMode="numeric" className={input} />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-gray-600">Maximum guests</span>
              <input value={maxGuests} onChange={e => setMaxGuests(digits(e.target.value))} inputMode="numeric" className={input} />
            </label>
          </div>
          <p className="text-[11px] text-gray-400 mt-2">Smaller events are billed for the minimum number of plates.</p>
        </section>

        {/* Packages */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Menu packages (per plate)</h2>
            <button type="button" disabled={packages.length >= 12}
              onClick={() => setPackages(v => [...v, { id: newId(), name: '', type: 'VEG', plate: '', includes: '' }])}
              className="text-sm font-semibold text-orange-600 hover:underline disabled:opacity-40">+ Add package</button>
          </div>
          <p className="text-xs text-gray-500 mb-3">E.g. Silver Veg ₹850, Gold Veg ₹1,100, Royal Non-veg ₹1,450. Customers pick one when they ask for a date.</p>
          <div className="space-y-3">
            {packages.map((p, i) => (
              <div key={p.id} className="border border-gray-200 rounded-xl p-3">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_9rem_8rem_auto] gap-2 items-end">
                  <label className="block">
                    <span className="text-xs font-medium text-gray-600">Name</span>
                    <input value={p.name} maxLength={60} placeholder="Gold Veg"
                      onChange={e => setPackages(v => v.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} className={input} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-gray-600">Type</span>
                    <select value={p.type} onChange={e => setPackages(v => v.map((x, j) => j === i ? { ...x, type: e.target.value as any } : x))} className={input}>
                      <option value="VEG">🟢 Veg</option>
                      <option value="NON_VEG">🔴 Non-veg</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-gray-600">₹ per plate</span>
                    <input value={p.plate} inputMode="numeric" placeholder="1100"
                      onChange={e => setPackages(v => v.map((x, j) => j === i ? { ...x, plate: digits(e.target.value) } : x))} className={input} />
                  </label>
                  <button type="button" onClick={() => setPackages(v => v.filter((_, j) => j !== i))}
                    className="text-xs text-red-600 hover:underline pb-2.5">Remove</button>
                </div>
                <label className="block mt-2">
                  <span className="text-xs font-medium text-gray-600">What&apos;s included</span>
                  <textarea value={p.includes} maxLength={400} rows={2} placeholder="Welcome drink, 3 starters, 5 main course, live counter, 2 desserts"
                    onChange={e => setPackages(v => v.map((x, j) => j === i ? { ...x, includes: e.target.value } : x))} className={input} />
                </label>
              </div>
            ))}
          </div>
          <label className="flex items-start gap-2 mt-4 text-sm">
            <input type="checkbox" className="mt-0.5" checked={cateringOptional || packages.length === 0}
              disabled={packages.length === 0} onChange={e => setCateringOptional(e.target.checked)} />
            <span>Customers can book the venue without your catering (venue rental only)</span>
          </label>
        </section>

        {/* Extras */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <h2 className="font-semibold text-gray-900">Tent, decoration &amp; other extras</h2>
          <p className="text-xs text-gray-500 mb-3">One price per event, on top of food and rental. Customers tick what they want and see the cost right away.</p>
          <div className="space-y-3">
            {extras.map((x, i) => (
              <div key={x.id} className="border border-gray-200 rounded-xl p-3">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_10rem_auto] gap-2 items-end">
                  <label className="block">
                    <span className="text-xs font-medium text-gray-600">Name</span>
                    <input value={x.name} maxLength={60} placeholder="Waterproof tent 40×60 ft"
                      onChange={e => setExtras(v => v.map((y, j) => j === i ? { ...y, name: e.target.value } : y))} className={input} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-gray-600">₹ per event</span>
                    <input value={x.price} inputMode="numeric" placeholder="50000"
                      onChange={e => setExtras(v => v.map((y, j) => j === i ? { ...y, price: digits(e.target.value) } : y))} className={input} />
                  </label>
                  <button type="button" onClick={() => setExtras(v => v.filter((_, j) => j !== i))}
                    className="text-xs text-red-600 hover:underline pb-2.5">Remove</button>
                </div>
                <label className="block mt-2">
                  <span className="text-xs font-medium text-gray-600">What&apos;s included (optional)</span>
                  <input value={x.includes} maxLength={400} placeholder="Side walls, carpet, 200 chairs, setup and removal"
                    onChange={e => setExtras(v => v.map((y, j) => j === i ? { ...y, includes: e.target.value } : y))} className={input} />
                </label>
              </div>
            ))}
          </div>
          {extras.length < 12 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {EXTRA_IDEAS.filter(n => !extras.some(x => x.name === n)).map(n => (
                <button key={n} type="button" onClick={() => setExtras(v => [...v, { id: newId(), name: n, price: '', includes: '' }])}
                  className="text-xs font-medium border border-gray-300 rounded-full px-3 py-1.5 text-gray-700 hover:border-orange-400">+ {n}</button>
              ))}
              <button type="button" onClick={() => setExtras(v => [...v, { id: newId(), name: '', price: '', includes: '' }])}
                className="text-xs font-semibold text-orange-600 px-2 py-1.5 hover:underline">+ Something else</button>
            </div>
          )}
        </section>

        {/* Spaces */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Spaces</h2>
            <button type="button" disabled={spaces.length >= 10}
              onClick={() => setSpaces(v => [...v, { name: '', kind: 'INDOOR', seated: '', floating: '' }])}
              className="text-sm font-semibold text-orange-600 hover:underline disabled:opacity-40">+ Add space</button>
          </div>
          <p className="text-xs text-gray-500 mb-3">Halls and lawns, with seated and floating (standing) capacity.</p>
          <div className="space-y-2">
            {spaces.map((s, i) => (
              <div key={i} className="grid grid-cols-2 sm:grid-cols-[1fr_9rem_6rem_6rem_auto] gap-2 items-end">
                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-xs font-medium text-gray-600">Name</span>
                  <input value={s.name} maxLength={60} placeholder="Grand ballroom"
                    onChange={e => setSpaces(v => v.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} className={input} />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-600">Kind</span>
                  <select value={s.kind} onChange={e => setSpaces(v => v.map((x, j) => j === i ? { ...x, kind: e.target.value } : x))} className={input}>
                    {SPACE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-600">Seated</span>
                  <input value={s.seated} inputMode="numeric" onChange={e => setSpaces(v => v.map((x, j) => j === i ? { ...x, seated: digits(e.target.value) } : x))} className={input} />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-600">Floating</span>
                  <input value={s.floating} inputMode="numeric" onChange={e => setSpaces(v => v.map((x, j) => j === i ? { ...x, floating: digits(e.target.value) } : x))} className={input} />
                </label>
                <button type="button" onClick={() => setSpaces(v => v.filter((_, j) => j !== i))} className="text-xs text-red-600 hover:underline pb-2.5">Remove</button>
              </div>
            ))}
          </div>
        </section>

        {/* Notes */}
        <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
          <h2 className="font-semibold text-gray-900">Terms customers should know</h2>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={3}
            placeholder="Prices exclude 18% GST. Decor from our panel only. Music until 10:30 pm. Extra hour ₹15,000."
            className={input} />
        </section>

        {sample && (
          <section className="bg-orange-50 border border-orange-200 rounded-2xl p-5 mb-5 text-sm">
            <h2 className="font-semibold text-gray-900 mb-1">What a customer would see</h2>
            <p className="text-gray-600">{sample.label}</p>
            <p className="mt-1">
              Food {rupees(sample.food)}{sample.billable > 0 && sample.food > 0 ? ` (${sample.billable} plates)` : ''} + rental {rupees(sample.rental)} = <span className="font-bold">{rupees(sample.total)}</span>
            </p>
          </section>
        )}
      </>}

      {listing && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 p-3">
          <div className="max-w-3xl mx-auto flex items-center gap-3">
            <Link href={`/vendor/listings/${listingId}/availability`} className="text-sm text-orange-600 hover:underline mr-auto">Block dates →</Link>
            <button onClick={save} disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold">
              {saving ? 'Saving…' : 'Save menus & pricing'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
