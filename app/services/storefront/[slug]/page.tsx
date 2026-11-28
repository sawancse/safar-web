'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { readCart, writeCart, MAX_QTY, rupees, type StorefrontCart } from '@/lib/storefront-cart';

type Listing = {
  id: string;
  serviceType: string;
  businessName: string;
  vendorSlug: string;
  heroImageUrl?: string;
  tagline?: string;
  aboutMd?: string;
  status: string;
  homeCity?: string;
  cities?: string[];
  pricingPattern?: string;
  trustTier?: string;
  avgRating?: number;
  ratingCount?: number;
  completedBookingsCount?: number;
  cancellationPolicy?: string;
  outstationCapable?: boolean;
  servicePincodes?: string[];
  deliveryRadiusKm?: number;
};

type Coverage = { status: 'SERVED' | 'ON_REQUEST' | 'NOT_SERVED' | 'NEED_LOCATION'; served: boolean; message: string };

const COVERAGE_STYLE: Record<Coverage['status'], { icon: string; cls: string }> = {
  SERVED:        { icon: '✓', cls: 'bg-green-50 border-green-200 text-green-800' },
  ON_REQUEST:    { icon: '↗', cls: 'bg-amber-50 border-amber-200 text-amber-800' },
  NOT_SERVED:    { icon: '✗', cls: 'bg-red-50 border-red-200 text-red-700' },
  NEED_LOCATION: { icon: 'ℹ', cls: 'bg-gray-50 border-gray-200 text-gray-700' },
};

const LOC_KEY = 'bk_customer_location';

/** Customer enters pincode/city → asks the backend whether this vendor serves them. */
function CoverageCheck({ listingId }: { listingId: string }) {
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [result, setResult] = useState<Coverage | null>(null);
  const [checking, setChecking] = useState(false);

  async function check(pin = pincode, c = city) {
    if (!pin.trim() && !c.trim()) return;
    setChecking(true);
    try {
      const r = await api.checkServiceListingCoverage(listingId, { pincode: pin.trim(), city: c.trim() });
      setResult(r);
      try { localStorage.setItem(LOC_KEY, JSON.stringify({ pincode: pin.trim(), city: c.trim() })); } catch { /* ignore */ }
    } catch {
      setResult({ status: 'NEED_LOCATION', served: false, message: 'Could not check right now — please try again' });
    } finally {
      setChecking(false);
    }
  }

  // Re-use the location the customer typed on a previous storefront.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOC_KEY) || 'null');
      if (saved && (saved.pincode || saved.city)) {
        setPincode(saved.pincode || ''); setCity(saved.city || '');
        check(saved.pincode || '', saved.city || '');
      }
    } catch { /* ignore */ }
    /* eslint-disable-next-line */
  }, [listingId]);

  const style = result ? COVERAGE_STYLE[result.status] : null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-8">
      <p className="text-sm font-semibold text-gray-900 mb-2">Do they deliver to you?</p>
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); check(); }}>
        <input value={pincode} onChange={e => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric" placeholder="Pincode"
          className="w-32 rounded-xl border border-gray-300 px-3 py-2 text-sm" />
        <input value={city} onChange={e => setCity(e.target.value)} placeholder="City"
          className="flex-1 min-w-[140px] rounded-xl border border-gray-300 px-3 py-2 text-sm" />
        <button type="submit" disabled={checking || (!pincode && !city.trim())}
          className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold text-sm">
          {checking ? 'Checking…' : 'Check'}
        </button>
      </form>
      {result && style && (
        <div className={`mt-3 rounded-xl border px-3 py-2 text-sm ${style.cls}`}>
          <span className="font-bold mr-1">{style.icon}</span>{result.message}
        </div>
      )}
    </div>
  );
}

type Item = {
  id: string;
  title: string;
  heroPhotoUrl?: string;
  photos?: string[];
  descriptionMd?: string;
  basePricePaise: number;
  options?: Record<string, any>;
  occasionTags?: string[];
  leadTimeHours?: number;
  status: string;
};

const TYPE_EMOJI: Record<string, string> = {
  CAKE_DESIGNER: '🎂', SINGER: '🎤', PANDIT: '🪔', DECORATOR: '🌸',
  STAFF_HIRE: '🧑‍🍳', COOK: '👨‍🍳', APPLIANCE_RENTAL: '🍳',
};

const TRUST_BADGE: Record<string, { label: string; class: string }> = {
  LISTED:         { label: 'Listed',          class: 'bg-gray-100 text-gray-700' },
  SAFAR_VERIFIED: { label: '✓ BhramanKaro Verified', class: 'bg-blue-100 text-blue-800' },
  TOP_RATED:      { label: '★ Top Rated',      class: 'bg-amber-100 text-amber-800' },
};

export default function StorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? '');
  const [listing, setListing] = useState<Listing | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useState<StorefrontCart>({});

  // Restore this vendor's cart once the listing id is known.
  useEffect(() => { if (listing?.id) setCart(readCart(listing.id)); }, [listing?.id]);

  function setQty(itemId: string, qty: number) {
    if (!listing) return;
    const next = { ...cart, [itemId]: Math.max(0, Math.min(MAX_QTY, qty)) };
    if (next[itemId] === 0) delete next[itemId];
    setCart(next);
    writeCart(listing.id, next);
  }

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    (async () => {
      try {
        const l = await api.getServiceListingBySlug(slug);
        if (cancelled) return;
        setListing(l);
        const items = await api.getServiceListingItems(l.id).catch(() => []);
        if (!cancelled) setItems(items || []);
        const rv = await api.getServiceListingReviews(l.id).catch(() => []);
        if (!cancelled) setReviews(rv || []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Vendor not found');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;
  }

  if (error || !listing) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Vendor not found</h1>
        <p className="text-gray-500 mb-6">{error || 'This storefront isn\'t available.'}</p>
        <Link href="/services" className="text-orange-500 hover:underline">← Back to services</Link>
      </div>
    );
  }

  const trust = TRUST_BADGE[listing.trustTier ?? 'LISTED'] ?? TRUST_BADGE.LISTED;
  const isRental = listing.serviceType === 'APPLIANCE_RENTAL';
  const bookable = listing.status === 'VERIFIED';
  const cartLines = items.filter(i => cart[i.id] > 0);
  const cartCount = cartLines.reduce((n, i) => n + cart[i.id], 0);
  const cartPaise = cartLines.reduce((n, i) => n + i.basePricePaise * cart[i.id], 0);
  const bookHref = `/services/storefront/${listing.vendorSlug}/book`;

  return (
    <div className={`max-w-5xl mx-auto px-4 py-8 ${cartCount > 0 ? 'pb-28' : ''}`}>
      {/* Hero */}
      {listing.heroImageUrl && (
        <div className="rounded-3xl overflow-hidden bg-gray-100 mb-6 aspect-[16/7]">
          <img src={listing.heroImageUrl} alt={listing.businessName}
            className="w-full h-full object-cover"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        </div>
      )}

      <div className="flex items-start gap-4 mb-8 flex-wrap">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center shrink-0">
          <span className="text-3xl">{TYPE_EMOJI[listing.serviceType] ?? '•'}</span>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">{listing.businessName}</h1>
          {listing.tagline && <p className="text-base text-gray-600 mt-1">{listing.tagline}</p>}

          {/* Trust stack — Practo pattern */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${trust.class}`}>{trust.label}</span>
            {listing.ratingCount !== undefined && listing.ratingCount > 0 && (
              <span className="text-xs text-gray-700">★ {listing.avgRating?.toFixed(1)} ({listing.ratingCount} reviews)</span>
            )}
            {listing.completedBookingsCount !== undefined && listing.completedBookingsCount > 0 && (
              <span className="text-xs text-gray-700">· {listing.completedBookingsCount} completed bookings</span>
            )}
            {listing.homeCity && <span className="text-xs text-gray-700">· {listing.homeCity}</span>}
            {listing.outstationCapable && <span className="text-xs text-green-700">· travels outstation</span>}
          </div>
        </div>
      </div>

      <CoverageCheck listingId={listing.id} />

      {/* About */}
      {listing.aboutMd && (
        <section className="mb-10">
          <h2 className="text-lg font-bold text-gray-900 mb-2">About</h2>
          <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">{listing.aboutMd}</p>
        </section>
      )}

      {/* Items grid (Etsy shop pattern) */}
      <section className="mb-10">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          {items.length > 0 ? `What ${listing.businessName} offers` : 'Direct booking'}
        </h2>

        {items.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 text-center">
            <p className="text-sm text-gray-600 mb-3">
              {listing.businessName} works on a quote basis. Get in touch to discuss your requirements.
            </p>
            <a href={`mailto:contact@bhramankaro.com?subject=${encodeURIComponent(`Quote request: ${listing.businessName} (${listing.vendorSlug})`)}&body=${encodeURIComponent('Event date:\nCity / pincode:\nWhat you need:\n')}`}
              className="inline-block px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm">
              Request a quote
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {items.map(item => (
              <div key={item.id} id={`item-${item.id}`} className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition">
                {item.heroPhotoUrl && (
                  <div className="aspect-square bg-gray-100">
                    <img src={item.heroPhotoUrl} alt={item.title}
                      className="w-full h-full object-cover"
                      onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                  </div>
                )}
                <div className="p-4">
                  <h3 className="font-semibold text-gray-900 text-sm line-clamp-2">{item.title}</h3>
                  {item.descriptionMd && (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{item.descriptionMd}</p>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-bold text-gray-900">
                      ₹{(item.basePricePaise / 100).toLocaleString('en-IN')}
                      {isRental && <span className="text-xs font-normal text-gray-500">/day</span>}
                    </span>
                    {!!item.leadTimeHours && (
                      <span className="text-[11px] text-gray-500">{item.leadTimeHours}h notice</span>
                    )}
                  </div>
                  {bookable && (
                    cart[item.id] > 0 ? (
                      <div className="mt-3 flex items-center justify-between rounded-xl border border-orange-300 bg-orange-50">
                        <button onClick={() => setQty(item.id, cart[item.id] - 1)} aria-label={`Remove one ${item.title}`}
                          className="px-3 py-1.5 text-orange-700 font-bold">−</button>
                        <span className="text-sm font-semibold text-orange-800">{cart[item.id]} added</span>
                        <button onClick={() => setQty(item.id, cart[item.id] + 1)} aria-label={`Add one more ${item.title}`}
                          disabled={cart[item.id] >= MAX_QTY}
                          className="px-3 py-1.5 text-orange-700 font-bold disabled:opacity-40">+</button>
                      </div>
                    ) : (
                      <button onClick={() => setQty(item.id, 1)}
                        className="mt-3 w-full rounded-xl border border-orange-500 text-orange-600 hover:bg-orange-50 py-1.5 text-sm font-semibold">
                        Add
                      </button>
                    )
                  )}
                  {item.occasionTags && item.occasionTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.occasionTags.slice(0, 3).map(t => (
                        <span key={t} className="text-[10px] bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded-full">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="mb-12">
          <h2 className="text-lg font-bold text-gray-900 mb-4">
            Reviews ({listing.ratingCount && listing.ratingCount > reviews.length ? listing.ratingCount : reviews.length})
          </h2>
          <div className="space-y-3">
            {reviews.map((r, i) => (
              <div key={i} className="bg-white border border-gray-200 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-sm font-bold text-orange-600">
                      {(r.reviewerName || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{r.reviewerName || 'Verified customer'}</p>
                      {(r.eventType || r.date) && (
                        <p className="text-[11px] text-gray-400">{[r.eventType, r.date].filter(Boolean).join(' · ')}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-amber-500 text-sm" aria-label={`${r.rating} out of 5`}>
                    {'★'.repeat(Math.max(0, Math.min(5, r.rating)))}{'☆'.repeat(Math.max(0, 5 - r.rating))}
                  </div>
                </div>
                {r.comment && r.comment.trim()
                  ? <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{r.comment}</p>
                  : <p className="text-xs text-gray-400 italic mt-2">No written comment</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Coverage + policy */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-12">
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-2">Service area</h3>
          <p className="text-sm text-gray-700">
            {Array.from(new Set([listing.homeCity, ...(listing.cities ?? [])].filter(Boolean))).join(', ') || 'Local only'}
          </p>
          {listing.servicePincodes && listing.servicePincodes.length > 0 && (
            <p className="text-xs text-gray-500 mt-1">
              Pincodes: {listing.servicePincodes.slice(0, 12).join(', ')}
              {listing.servicePincodes.length > 12 && ` +${listing.servicePincodes.length - 12} more`}
            </p>
          )}
          {!!listing.deliveryRadiusKm && listing.deliveryRadiusKm > 0 && (
            <p className="text-xs text-gray-500 mt-1">Delivers up to ~{listing.deliveryRadiusKm} km from base</p>
          )}
          {listing.outstationCapable && (
            <p className="text-xs text-green-700 mt-1">✓ Available for outstation events</p>
          )}
        </div>
        {listing.cancellationPolicy && (
          <div className="bg-white border border-gray-200 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-gray-900 mb-2">Cancellation</h3>
            <p className="text-sm text-gray-700">{listing.cancellationPolicy}</p>
          </div>
        )}
      </section>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">
                {cartCount} item{cartCount > 1 ? 's' : ''} · {rupees(cartPaise)}{isRental ? '/day' : ''}
              </p>
              <p className="text-[11px] text-gray-500">Booked directly with {listing.businessName}</p>
            </div>
            <Link href={bookHref}
              className="shrink-0 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm">
              Continue to book →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
