'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { ImageField } from '@/components/vendor/OnboardingWizard';

type Listing = {
  id: string;
  businessName: string;
  vendorSlug?: string;
  status: string;
  heroImageUrl?: string;
  tagline?: string;
  aboutMd?: string;
  foundedYear?: number;
  bookingMode?: BookingMode;
  pendingChanges?: string;
};

/** A new name waiting for admin approval, if any. */
function pendingName(l: Listing | null): string | null {
  try { return JSON.parse(l?.pendingChanges || '{}').businessName ?? null; } catch { return null; }
}

type BookingMode = 'PAY_ADVANCE' | 'REQUEST_FIRST';

const BOOKING_MODES: { value: BookingMode; title: string; desc: string }[] = [
  { value: 'PAY_ADVANCE', title: 'Instant booking: customer pays 10% upfront',
    desc: 'Customers pay the advance at checkout. You accept within 12 hours of payment.' },
  { value: 'REQUEST_FIRST', title: 'Booking request: you accept first, then they pay',
    desc: 'Customers send a request at your listed prices. You review it, keep or change the price, and accept. They then get a payment link for the 10% advance. Requests you don\'t answer within 12 hours are closed.' },
];

const THIS_YEAR = new Date().getFullYear();

/**
 * Storefront profile: the vendor edits what customers see at the top of their
 * storefront (name, hero photo, tagline, about, founded year). On a live listing a
 * new name waits for admin approval; everything else applies immediately.
 */
export default function VendorStorefrontProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listingId = String(params?.id ?? '');

  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [hero, setHero] = useState('');
  const [tagline, setTagline] = useState('');
  const [about, setAbout] = useState('');
  const [founded, setFounded] = useState('');
  const [bookingMode, setBookingMode] = useState<BookingMode>('PAY_ADVANCE');

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  function hydrate(l: Listing) {
    setListing(l);
    setName(pendingName(l) ?? l.businessName ?? '');
    setHero(l.heroImageUrl ?? '');
    setTagline(l.tagline ?? '');
    setAbout(l.aboutMd ?? '');
    setFounded(l.foundedYear != null ? String(l.foundedYear) : '');
    setBookingMode(l.bookingMode ?? 'PAY_ADVANCE');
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
      router.push(`/auth?next=/vendor/listings/${listingId}/profile`);
      return;
    }
    load();
    /* eslint-disable-next-line */
  }, [listingId]);

  const locked = listing?.status === 'PENDING_REVIEW' || listing?.status === 'SUSPENDED';
  const isLive = listing?.status === 'VERIFIED' || listing?.status === 'PAUSED';

  async function save() {
    if (!listing) return;
    const yr = founded.trim();
    if (yr && (!/^\d{4}$/.test(yr) || Number(yr) < 1900 || Number(yr) > THIS_YEAR)) {
      setError(`Founded year must be between 1900 and ${THIS_YEAR}`);
      return;
    }
    if (tagline.length > 120) { setError('Tagline must be 120 characters or less'); return; }

    // Send only what changed. Empty string clears a text field (null would be ignored by the API).
    const body: Record<string, any> = {};
    const newName = name.trim().replace(/\s+/g, ' ');
    const nameChanged = newName !== (pendingName(listing) ?? listing.businessName ?? '').trim();
    if (nameChanged && newName.length < 3) { setError('Business name must be at least 3 characters'); return; }
    if (nameChanged) body.businessName = newName;
    if (hero !== (listing.heroImageUrl ?? '')) body.heroImageUrl = hero;
    if (tagline.trim() !== (listing.tagline ?? '')) body.tagline = tagline.trim();
    if (about.trim() !== (listing.aboutMd ?? '')) body.aboutMd = about.trim();
    if (yr && Number(yr) !== listing.foundedYear) body.foundedYear = Number(yr);
    if (bookingMode !== (listing.bookingMode ?? 'PAY_ADVANCE')) body.bookingMode = bookingMode;
    if (Object.keys(body).length === 0) { setNotice('Nothing to save — no changes.'); return; }

    setSaving(true); setError(null); setNotice(null);
    try {
      const saved = await api.updateServiceListing(listing.id, body, token());
      hydrate(saved);
      setNotice(!isLive ? 'Saved.' : nameChanged && pendingName(saved)
        ? 'Saved. Your new name is waiting for our approval; customers see the current name until then.'
        : 'Saved. Customers see it on your page within about 5 minutes.');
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
      <h1 className="text-2xl font-bold text-gray-900 mt-2">Storefront profile</h1>
      {listing && (
        <p className="text-sm text-gray-500 mb-6">
          {listing.businessName}
          {isLive && listing.vendorSlug && (
            <> · <Link href={`/services/storefront/${listing.vendorSlug}`} target="_blank" className="text-orange-600 hover:underline">View storefront ↗</Link></>
          )}
        </p>
      )}

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {listing && locked && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {listing.status === 'PENDING_REVIEW'
            ? 'Your listing is awaiting review — you can edit your storefront once it is approved.'
            : 'This listing is suspended — contact support to make changes.'}
        </div>
      )}

      {listing && (
        <fieldset disabled={locked || saving} className="space-y-6">
          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <h2 className="font-semibold text-gray-900">Hero photo</h2>
            <p className="text-xs text-gray-500">
              The big banner at the top of your storefront. Use a wide landscape photo (about 1600×600 or larger) — it is cropped to fill the banner.
            </p>
            {hero && (
              <div className="h-40 sm:h-48 rounded-xl overflow-hidden bg-gray-100 border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hero} alt="Hero preview" className="w-full h-full object-cover" />
              </div>
            )}
            <ImageField value={hero} onChange={setHero} placeholder="JPG / PNG, under 10 MB" />
          </section>

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">About your business</h2>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Business name</span>
              <input value={name} onChange={e => setName(e.target.value)} maxLength={100}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="Name customers know you by" />
              <span className="text-xs text-gray-500">
                {pendingName(listing)
                  ? <>“{pendingName(listing)}” is waiting for approval. Customers still see “{listing.businessName}”.</>
                  : isLive ? 'The heading of your page. We check a new name before it goes live. Your page link and QR code stay the same.' : 'The heading of your page.'}
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Tagline</span>
              <input value={tagline} onChange={e => setTagline(e.target.value)} maxLength={120}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="Weddings & events that people remember" />
              <span className="text-xs text-gray-500">{tagline.length}/120</span>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">About</span>
              <textarea value={about} onChange={e => setAbout(e.target.value)} rows={6}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="Tell customers who you are, what you do and what makes you different." />
            </label>
            <label className="block max-w-xs">
              <span className="text-sm font-medium text-gray-700">Founded year</span>
              <input value={founded} onChange={e => setFounded(e.target.value)} inputMode="numeric" maxLength={4}
                className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" placeholder="2015" />
            </label>
          </section>

          <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <h2 className="font-semibold text-gray-900">How customers book you</h2>
            <div className="space-y-2">
              {BOOKING_MODES.map(m => (
                <label key={m.value}
                  className={`flex gap-3 rounded-xl border p-3 cursor-pointer ${bookingMode === m.value ? 'border-orange-400 bg-orange-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                  <input type="radio" name="bookingMode" value={m.value} checked={bookingMode === m.value}
                    onChange={() => setBookingMode(m.value)} className="mt-1 accent-orange-500" />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{m.title}</span>
                    <span className="block text-xs text-gray-500 mt-0.5">{m.desc}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-gray-500">Applies to new bookings only. Bookings already placed keep their flow.</p>
          </section>

          <div className="flex gap-3">
            <button onClick={save} disabled={locked || saving}
              className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold text-sm">
              {saving ? 'Saving…' : 'Save storefront'}
            </button>
            <button onClick={() => { listing && hydrate(listing); setNotice(null); setError(null); }} type="button" disabled={saving}
              className="px-5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-700">
              Reset
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
