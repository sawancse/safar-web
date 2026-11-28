'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';

type Listing = {
  id: string;
  businessName: string;
  status: string;
  homeCity?: string;
  homePincode?: string;
  cities?: string[];
  servicePincodes?: string[];
  deliveryRadiusKm?: number;
  outstationCapable?: boolean;
  hasPendingChanges?: boolean;
  pendingChanges?: string;
};

const PIN_RE = /^[1-9][0-9]{5}$/;

/** Split on commas, spaces, newlines; trim; drop blanks; de-dupe (case-insensitive). */
function splitList(raw: string): string[] {
  const seen = new Map<string, string>();
  raw.split(/[,\n]+/).map(s => s.trim()).filter(Boolean).forEach(s => {
    if (!seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
  });
  return Array.from(seen.values());
}

function splitPins(raw: string): string[] {
  return Array.from(new Set(raw.split(/[\s,]+/).map(s => s.trim()).filter(Boolean)));
}

export default function VendorServiceAreaPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listingId = String(params?.id ?? '');

  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [homeCity, setHomeCity] = useState('');
  const [homePincode, setHomePincode] = useState('');
  const [citiesText, setCitiesText] = useState('');
  const [pinsText, setPinsText] = useState('');
  const [radius, setRadius] = useState('');
  const [outstation, setOutstation] = useState(false);

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  function hydrate(l: Listing) {
    setListing(l);
    setHomeCity(l.homeCity ?? '');
    setHomePincode(l.homePincode ?? '');
    setCitiesText((l.cities ?? []).join(', '));
    setPinsText((l.servicePincodes ?? []).join(', '));
    setRadius(l.deliveryRadiusKm != null ? String(l.deliveryRadiusKm) : '');
    setOutstation(!!l.outstationCapable);
  }

  async function load() {
    setLoading(true); setError(null);
    try {
      const mine = await api.getMyServiceListings(token());
      const l = (mine || []).find((x: Listing) => x.id === listingId);
      if (!l) throw new Error('Listing not found in your account');
      hydrate(l);
    } catch (e: any) {
      setError(e?.message || 'Failed to load listing');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!localStorage.getItem('access_token')) {
      router.push(`/auth?next=/vendor/listings/${listingId}/service-area`);
      return;
    }
    load();
    /* eslint-disable-next-line */
  }, [listingId]);

  const pins = splitPins(pinsText);
  const badPins = pins.filter(p => !PIN_RE.test(p));
  const cities = splitList(citiesText);
  const locked = listing?.status === 'PENDING_REVIEW' || listing?.status === 'SUSPENDED';
  const isLive = listing?.status === 'VERIFIED' || listing?.status === 'PAUSED';

  async function save() {
    if (!listing) return;
    if (!homeCity.trim()) { setError('Home city is required'); return; }
    if (homePincode.trim() && !PIN_RE.test(homePincode.trim())) { setError('Home pincode must be 6 digits'); return; }
    if (badPins.length) { setError(`Invalid pincode(s): ${badPins.join(', ')}`); return; }
    if (radius && (Number.isNaN(Number(radius)) || Number(radius) < 0)) { setError('Radius must be a positive number'); return; }

    // Only send home city / pincode when they actually changed — on a live listing
    // they go to admin re-review, so resending unchanged values would trigger a needless review.
    const body: Record<string, any> = {
      cities,
      servicePincodes: pins,
      deliveryRadiusKm: radius ? Math.round(Number(radius)) : 0,
      outstationCapable: outstation,
    };
    const materialChanged: string[] = [];
    if (homeCity.trim() !== (listing.homeCity ?? '')) { body.homeCity = homeCity.trim(); materialChanged.push('home city'); }
    if (homePincode.trim() !== (listing.homePincode ?? '')) { body.homePincode = homePincode.trim(); materialChanged.push('home pincode'); }

    setSaving(true); setError(null); setNotice(null);
    try {
      const saved = await api.updateServiceListing(listing.id, body, token());
      hydrate(saved);
      setNotice(isLive && materialChanged.length
        ? `Saved. Your ${materialChanged.join(' & ')} change is sent to BhramanKaro for review — everything else is live now.`
        : 'Saved — your service area is updated.');
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="max-w-2xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <Link href="/vendor/dashboard" className="text-sm text-orange-600 hover:underline">← Vendor dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900 mt-2">Service area</h1>
      {listing && <p className="text-sm text-gray-500 mb-6">{listing.businessName}</p>}

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {listing && locked && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {listing.status === 'PENDING_REVIEW'
            ? 'Your listing is awaiting review — you can change the service area once it is approved.'
            : 'This listing is suspended — contact support to make changes.'}
        </div>
      )}

      {listing?.hasPendingChanges && (
        <div className="mb-4 rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm text-pink-800">
          Some changes are waiting for admin approval. Customers still see the current values until then.
        </div>
      )}

      {listing && (
        <fieldset disabled={locked || saving} className="space-y-6">
          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Base location</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Home city *</span>
                <input value={homeCity} onChange={e => setHomeCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="Bangalore" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Home pincode</span>
                <input value={homePincode} onChange={e => setHomePincode(e.target.value)} inputMode="numeric" maxLength={6}
                  className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="560087" />
              </label>
            </div>
            {isLive && (
              <p className="text-xs text-gray-500">Changing home city or pincode on a live listing needs a quick admin review.</p>
            )}
          </section>

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Where you deliver</h2>

            <label className="block">
              <span className="text-sm font-medium text-gray-700">Other cities you serve</span>
              <input value={citiesText} onChange={e => setCitiesText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="Mysore, Hosur" />
              <span className="text-xs text-gray-500">Comma-separated. Your home city is always included.</span>
            </label>

            <label className="block">
              <span className="text-sm font-medium text-gray-700">Only these pincodes (optional)</span>
              <textarea value={pinsText} onChange={e => setPinsText(e.target.value)} rows={3}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-mono" placeholder="560087, 560037, 560066" />
              <span className="text-xs text-gray-500">
                Leave empty to serve your whole city. If you add pincodes, customers outside them will see “doesn’t deliver here”.
              </span>
              {pins.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pins.map(p => (
                    <span key={p} className={`text-xs px-2 py-0.5 rounded-full border ${PIN_RE.test(p) ? 'bg-orange-50 border-orange-200 text-orange-800' : 'bg-red-50 border-red-300 text-red-700'}`}>
                      {p}
                    </span>
                  ))}
                </div>
              )}
            </label>

            <label className="block max-w-xs">
              <span className="text-sm font-medium text-gray-700">Delivery radius (km)</span>
              <input value={radius} onChange={e => setRadius(e.target.value)} inputMode="numeric"
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="10" />
              <span className="text-xs text-gray-500">Shown to customers as a guide.</span>
            </label>

            <label className="flex items-center gap-3">
              <input type="checkbox" checked={outstation} onChange={e => setOutstation(e.target.checked)} className="h-4 w-4" />
              <span className="text-sm text-gray-700">I can travel outstation on request (customers outside my area can still enquire)</span>
            </label>
          </section>

          <div className="flex gap-3">
            <button onClick={save} disabled={locked || saving}
              className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold text-sm">
              {saving ? 'Saving…' : 'Save service area'}
            </button>
            <button onClick={() => listing && hydrate(listing)} type="button" disabled={saving}
              className="px-5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-700">
              Reset
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
