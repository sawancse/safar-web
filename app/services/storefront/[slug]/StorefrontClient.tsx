'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import ReviewsSection from "@/components/reviews/ReviewsSection";
import { Stars } from "@/components/reviews/Stars";
import { isSiteVisitType } from '@/lib/site-visit';
import { DEFAULT_SIZE, isMeasured, maxQty, perSuffix, priceUnitFor, qtyLabel } from '@/lib/price-unit';
import SizeInput from '@/components/SizeInput';
import { readCart, writeCart, MAX_QTY, rupees, type StorefrontCart } from '@/lib/storefront-cart';
import { carRateLine, currentOffer, offerDates, type RateCard } from '@/lib/driver-rates';
import PhotoStrip from '@/components/PhotoStrip';
import EnquiryForm from '@/components/EnquiryForm';
import StorefrontSuggestions from '@/components/StorefrontSuggestions';
import { youTubeVideos, withoutYouTubeLinks } from '@/lib/youtube';
import { LINK_META, STANDARD_GENRES, bookingConfig, initials, itemPhotos, lineupSummary, readArtists, readIncludes, readLinks, readVideos } from '@/lib/item-extras';

export type Listing = {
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

export type Item = {
  id: string;
  title: string;
  heroPhotoUrl?: string;
  photos?: string[];
  descriptionMd?: string;
  basePricePaise: number;
  options?: Record<string, any>;
  occasionTags?: string[];
  leadTimeHours?: number;
  depositPaise?: number | null;
  status: string;
};

/** Full item view: photo gallery, description, what's included, vendor links. */
/** Driver partners: their rate card instead of an item grid, and a quote request. */
function DriverRatesSection({ listing }: { listing: any }) {
  const card: RateCard | null = listing.driverRates ?? null;
  const quoteHref = `/services/driver-hire/partner/${listing.vendorSlug}`;
  const offer = currentOffer(card);
  return (
    <section className="mb-10">
      {offer && (
        <div className="mb-6 rounded-2xl border border-green-200 bg-green-50 p-4 flex items-start gap-3">
          <span className="shrink-0 rounded-lg bg-green-700 text-white text-sm font-bold px-2.5 py-1">{offer.percentOff}% off</span>
          <div>
            <p className="font-semibold text-green-900">{offer.title}</p>
            <p className="text-sm text-green-800">For trips {offerDates(offer)}. Taken off your estimate automatically.</p>
          </div>
        </div>
      )}
      {!!card?.photos?.length && (
        <div className="mb-8">
          <h2 className="text-lg font-bold text-gray-900 mb-3">Photos</h2>
          <PhotoStrip photos={card.photos} alt={listing.businessName} />
        </div>
      )}
      <h2 className="text-lg font-bold text-gray-900 mb-4">Rates</h2>
      {!card ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 text-center text-sm text-gray-600">
          {listing.businessName} hasn&apos;t published rates yet.
        </div>
      ) : (
        <div className="space-y-3">
          {card.driverOnly && (
            <div className="bg-white border border-gray-200 rounded-2xl p-4">
              <p className="font-semibold text-gray-900">🔑 Driver for your car</p>
              <p className="text-sm text-gray-600 mt-1">
                {rupees(card.driverOnly.hourlyBasePaise)} for {card.driverOnly.baseHours} hrs, then {rupees(card.driverOnly.extraHourPaise)}/hr
                {card.driverOnly.nightChargePaise > 0 && <> · night charge {rupees(card.driverOnly.nightChargePaise)}</>}
                {card.driverOnly.outstationDayPaise > 0 && <> · outstation {rupees(card.driverOnly.outstationDayPaise)}/day + {rupees(card.driverOnly.nightAllowancePaise)}/night</>}
              </p>
            </div>
          )}
          {card.cars.map(c => (
            <div key={c.id} className="bg-white border border-gray-200 rounded-2xl p-4">
              <p className="font-semibold text-gray-900">🚘 {c.name} <span className="text-xs font-normal text-gray-500">· {c.seats} seats · {c.ac ? 'AC' : 'Non-AC'} · {c.fuelType.toLowerCase()}</span></p>
              <p className="text-sm text-gray-600 mt-1">{carRateLine(c)}</p>
              {!!c.photos?.length && <div className="mt-3"><PhotoStrip photos={c.photos} alt={c.name} /></div>}
            </div>
          ))}
          <p className="text-xs text-gray-500">Tolls, parking and state permits extra at actuals. GST: 18% driver only, 5% car with driver. Final bill uses the odometer.</p>
          {card.terms && <p className="text-xs text-gray-500 whitespace-pre-line">{card.terms}</p>}
          <Link href={quoteHref} className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm">
            Get a quote →
          </Link>
        </div>
      )}
    </section>
  );
}

function ItemDetail({ item, isRental, serviceType, onClose, footer }: {
  item: Item; isRental: boolean; serviceType: string; onClose: () => void; footer?: React.ReactNode;
}) {
  const cfg = bookingConfig(item.options, serviceType);
  const allGenres = cfg.genres === STANDARD_GENRES;
  const photos = itemPhotos(item);
  const links = readLinks(item.options);
  const includes = readIncludes(item.options);
  const artists = readArtists(item.options);
  const videos = readVideos(item.options);
  const [idx, setIdx] = useState(0);
  const go = (d: number) => setIdx(i => (photos.length ? (i + d + photos.length) % photos.length : 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    /* eslint-disable-next-line */
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}
      role="dialog" aria-modal="true" aria-label={item.title}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl" onClick={e => e.stopPropagation()}>
        {photos.length > 0 && (
          <div className="relative bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[idx]} alt={`${item.title} — photo ${idx + 1}`} className="w-full max-h-[55vh] object-contain mx-auto" />
            {photos.length > 1 && (
              <>
                <button onClick={() => go(-1)} aria-label="Previous photo"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-gray-800 font-bold">‹</button>
                <button onClick={() => go(1)} aria-label="Next photo"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-gray-800 font-bold">›</button>
                <span className="absolute bottom-2 right-3 text-xs bg-black/60 text-white px-2 py-0.5 rounded-full">{idx + 1}/{photos.length}</span>
              </>
            )}
            <button onClick={onClose} aria-label="Close"
              className="absolute top-2 right-2 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-gray-800 text-lg">✕</button>
          </div>
        )}
        {photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-4 pt-3">
            {photos.map((p, i) => (
              <button key={p} onClick={() => setIdx(i)} aria-label={`Show photo ${i + 1}`}
                className={`shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 ${i === idx ? 'border-orange-500' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg font-bold text-gray-900">{item.title}</h3>
            {photos.length === 0 && (
              <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700 text-lg">✕</button>
            )}
          </div>
          <p className="mt-1 text-lg font-bold text-gray-900">
            {isSiteVisitType(serviceType) && <span className="text-sm font-normal text-gray-500">from </span>}
            ₹{(item.basePricePaise / 100).toLocaleString('en-IN')}
            {isRental && <span className="text-sm font-normal text-gray-500">/day</span>}
            {perSuffix(priceUnitFor(item.options, serviceType)) && (
              <span className="text-sm font-normal text-gray-500">{perSuffix(priceUnitFor(item.options, serviceType))}</span>
            )}
            {!!item.leadTimeHours && <span className="ml-2 text-xs font-normal text-gray-500">· {item.leadTimeHours}h notice</span>}
          </p>
          {isRental && !!item.depositPaise && (
            <p className="mt-1 text-xs text-emerald-700">
              + ₹{(item.depositPaise / 100).toLocaleString('en-IN')} refundable deposit, held by BhramanKaro and returned after the rental
            </p>
          )}

          {item.descriptionMd && (
            <p className="mt-3 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{item.descriptionMd}</p>
          )}

          {videos.length > 0 && (
            <div className="mt-5">
              <p className="text-sm font-semibold text-gray-900 mb-2">Videos</p>
              <div className="space-y-3">
                {videos.map((v, i) => (
                  <video key={v.url} src={v.url} controls preload="metadata" playsInline
                    aria-label={`${item.title} — video ${i + 1}`}
                    className="w-full max-h-[60vh] rounded-xl bg-black" />
                ))}
              </div>
            </div>
          )}

          {artists.length > 0 && (
            <div className="mt-5">
              <p className="text-sm font-semibold text-gray-900 mb-3">Artists</p>
              <div className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1">
                {artists.map((a, i) => {
                  const avatar = (
                    <>
                      <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center ring-2 ring-white shadow">
                        {a.photoUrl
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={a.photoUrl} alt={a.name} className="w-full h-full object-cover" />
                          : <span className="text-lg font-bold text-orange-700">{initials(a.name)}</span>}
                      </div>
                      <p className="mt-2 text-xs font-semibold text-gray-900 line-clamp-2">{a.name}</p>
                      {a.role && <p className="text-[11px] text-gray-500 line-clamp-1">{a.role}</p>}
                    </>
                  );
                  return a.link ? (
                    <a key={i} href={a.link} target="_blank" rel="noopener noreferrer nofollow ugc"
                      className="shrink-0 w-24 text-center hover:opacity-80" title={`${a.name} — view profile`}>
                      {avatar}
                    </a>
                  ) : (
                    <div key={i} className="shrink-0 w-24 text-center">{avatar}</div>
                  );
                })}
              </div>
            </div>
          )}

          {cfg.enabled && (
            <div className="mt-4 rounded-xl bg-orange-50/60 border border-orange-100 px-4 py-3 space-y-1 text-sm text-gray-700">
              {cfg.genres.length > 0 && (
                <p>🎵 <span className="font-semibold">Genres:</span> {allGenres ? 'Any — you choose at booking' : cfg.genres.join(', ')}</p>
              )}
              {cfg.soundMode === 'CHOICE' && (
                <p>🔊 <span className="font-semibold">Sound equipment:</span> optional{cfg.soundWithPricePaise > 0 ? ` (+₹${(cfg.soundWithPricePaise / 100).toLocaleString('en-IN')})` : ', no extra charge'}</p>
              )}
              {cfg.soundMode === 'INCLUDED' && <p>🔊 <span className="font-semibold">Sound equipment:</span> included</p>}
              {cfg.soundMode === 'NONE' && <p>🔊 <span className="font-semibold">Sound equipment:</span> not provided — arrange at venue</p>}
              {(cfg.arrivalTime || cfg.songRequests) && (
                <p className="text-xs text-gray-500">
                  At booking you {[cfg.arrivalTime && 'set the arrival time', cfg.songRequests && 'can send song requests'].filter(Boolean).join(' and ')}.
                </p>
              )}
            </div>
          )}

          {includes.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-gray-900 mb-1">What&apos;s included</p>
              <ul className="space-y-1">
                {includes.map((s, i) => (
                  <li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-green-600">✓</span>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {links.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-gray-900 mb-2">See their work</p>
              <div className="flex flex-wrap gap-2">
                {links.map((l, i) => (
                  <a key={i} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc"
                    className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full border border-gray-300 hover:border-orange-400 hover:bg-orange-50 text-gray-800">
                    <span>{LINK_META[l.type].icon}</span>{LINK_META[l.type].label} ↗
                  </a>
                ))}
              </div>
            </div>
          )}

          {item.occasionTags && item.occasionTags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1">
              {item.occasionTags.map(t => (
                <span key={t} className="text-[11px] bg-orange-50 text-orange-700 px-2 py-0.5 rounded-full">{t}</span>
              ))}
            </div>
          )}

          {footer && <div className="mt-5">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

const TYPE_EMOJI: Record<string, string> = {
  CAKE_DESIGNER: '🎂', SINGER: '🎤', PANDIT: '🪔', DECORATOR: '🌸',
  STAFF_HIRE: '🧑‍🍳', COOK: '👨‍🍳', APPLIANCE_RENTAL: '🍳', DRIVER_HIRE: '🚗', VENUE: '🏛️', TENT_HOUSE: '⛺', MEHENDI: '🌿', MAKEUP_ARTIST: '💄', CARPENTER: '🪚', INTERIOR_DESIGNER: '🛋️',
};

const TRUST_BADGE: Record<string, { label: string; class: string }> = {
  LISTED:         { label: 'Listed',          class: 'bg-gray-100 text-gray-700' },
  SAFAR_VERIFIED: { label: '✓ BhramanKaro Verified', class: 'bg-blue-100 text-blue-800' },
  TOP_RATED:      { label: '★ Top Rated',      class: 'bg-amber-100 text-amber-800' },
};

/** `initial`: the vendor, packages and reviews loaded on the server (so the page is readable without JS). */
export default function StorefrontPage({ initial }: { initial?: { listing: Listing; items: Item[]; reviews: any[] } }) {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? '');
  const [listing, setListing] = useState<Listing | null>(initial?.listing ?? null);
  const [items, setItems] = useState<Item[]>(initial?.items ?? []);
  const [reviews, setReviews] = useState<any[]>(initial?.reviews ?? []);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useState<StorefrontCart>({});
  const [openItemId, setOpenItemId] = useState<string | null>(null);

  // Restore this vendor's cart once the listing id is known.
  useEffect(() => { if (listing?.id) setCart(readCart(listing.id)); }, [listing?.id]);

  function setQty(itemId: string, qty: number) {
    if (!listing) return;
    const it = items.find(i => i.id === itemId);
    const cap = it ? maxQty(priceUnitFor(it.options, listing.serviceType)) : MAX_QTY;
    const next = { ...cart, [itemId]: Math.max(0, Math.min(cap, qty)) };
    if (next[itemId] === 0) delete next[itemId];
    setCart(next);
    writeCart(listing.id, next);
  }

  useEffect(() => {
    if (!slug) return;
    if (initial) {
      const wanted = new URLSearchParams(window.location.search).get('item');
      const known = !!wanted && initial.items.some(i => i.id === wanted);
      if (known) setOpenItemId(wanted);
      // The server copy can be some minutes old. Swap in the latest, so a vendor sees an edit on the
      // next refresh; anything that fails to load keeps the server copy.
      let gone = false;
      const id = initial.listing.id;
      Promise.allSettled([api.getServiceListingBySlug(slug), api.getServiceListingItems(id), api.getServiceListingReviews(id)])
        .then(([l, it, rv]) => {
          if (gone) return;
          if (l.status === 'fulfilled' && l.value?.id === id) setListing({ ...l.value, businessName: String(l.value.businessName ?? '').trim() });
          if (it.status === 'fulfilled' && Array.isArray(it.value)) {
            setItems(it.value);
            if (wanted && !known && it.value.some((i: Item) => i.id === wanted)) setOpenItemId(wanted);
          }
          if (rv.status === 'fulfilled' && Array.isArray(rv.value)) setReviews(rv.value);
        });
      return () => { gone = true; };
    }
    let cancelled = false;
    (async () => {
      try {
        const l = await api.getServiceListingBySlug(slug);
        if (cancelled) return;
        // Venues have their own page (menus, session calendar, date request).
        if (l?.serviceType === 'VENUE') { window.location.replace(`/services/venues/${l.vendorSlug}`); return; }
        setListing(l);
        const items = await api.getServiceListingItems(l.id).catch(() => []);
        if (cancelled) return;
        setItems(items || []);
        // ?item=<id> (from "You may also like" on another storefront) opens that item.
        const wanted = new URLSearchParams(window.location.search).get('item');
        setOpenItemId(wanted && (items || []).some((i: Item) => i.id === wanted) ? wanted : null);
        const rv = await api.getServiceListingReviews(l.id).catch(() => []);
        if (!cancelled) setReviews(rv || []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Vendor not found');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const siteVisit = isSiteVisitType(listing.serviceType);   // carpenter / interiors: priced after a visit
  const bookable = listing.status === 'VERIFIED';
  const aboutVideos = youTubeVideos(listing.aboutMd);
  const aboutText = withoutYouTubeLinks(listing.aboutMd);
  const cartLines = items.filter(i => cart[i.id] > 0);
  const unitOf = (i: Item) => priceUnitFor(i.options, listing.serviceType);
  // A per-sq-ft line holds an area, so it counts as one item, not 120.
  const cartCount = cartLines.reduce((n, i) => n + (isMeasured(unitOf(i)) ? 1 : cart[i.id]), 0);
  const cartPaise = cartLines.reduce((n, i) => n + i.basePricePaise * cart[i.id], 0);
  const bookHref = `/services/storefront/${listing.vendorSlug}/book`;
  const openItem = items.find(i => i.id === openItemId) ?? null;

  const cartControl = (item: Item) => {
    if (!bookable) return false;
    const u = unitOf(item);
    if (isMeasured(u)) {
      return cart[item.id] > 0 ? (
        <div className="mt-3 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2">
          <div className="flex items-center gap-2 text-sm text-orange-800">
            <span className="shrink-0">Approx.</span>
            <SizeInput value={cart[item.id]} unit={u} onChange={n => setQty(item.id, n)} label={`Approximate size for ${item.title}`} />
            <span className="shrink-0">{qtyLabel(cart[item.id], u).replace(/^[\d,]+ /, '')}</span>
            <button onClick={() => setQty(item.id, 0)} aria-label={`Remove ${item.title}`}
              className="ml-auto text-orange-700 hover:text-orange-900 text-sm">✕</button>
          </div>
          <p className="text-[11px] text-orange-700 mt-1">
            ≈ {rupees(item.basePricePaise * cart[item.id])}. A rough size is fine; they measure at the visit.
          </p>
        </div>
      ) : (
        <button onClick={() => setQty(item.id, DEFAULT_SIZE[u])}
          className="mt-3 w-full rounded-xl border border-orange-500 text-orange-600 hover:bg-orange-50 py-1.5 text-sm font-semibold">
          Add &amp; enter size
        </button>
      );
    }
    return cart[item.id] > 0 ? (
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
    );
  };

  return (
    <div className={`max-w-5xl mx-auto px-4 py-8 ${cartCount > 0 ? 'pb-28' : ''}`}>
      {/* Hero */}
      {listing.heroImageUrl && (
        // Show the whole photo (vendors often upload portrait posters); a blurred copy fills the sides.
        <div className="relative rounded-3xl overflow-hidden bg-gray-900 mb-6 aspect-[4/3] md:aspect-[16/7]">
          <img src={listing.heroImageUrl} alt="" aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-60" />
          <img src={listing.heroImageUrl} alt={listing.businessName}
            className="relative w-full h-full object-contain"
            onError={e => { const box = (e.currentTarget as HTMLImageElement).parentElement; if (box) box.style.display = 'none'; }}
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
            {listing.ratingCount !== undefined && listing.ratingCount > 0 ? (
              <a href="#reviews" className="inline-flex items-center gap-1.5 text-xs text-gray-700 hover:underline">
                <span className="font-bold text-gray-900">{Number(listing.avgRating ?? 0).toFixed(1)}</span>
                <Stars value={Number(listing.avgRating ?? 0)} size="xs" />
                <span>({listing.ratingCount} review{listing.ratingCount === 1 ? "" : "s"})</span>
              </a>
            ) : (
              <span className="text-xs font-semibold text-blue-700 bg-blue-50 rounded-full px-2 py-0.5">New on BhramanKaro</span>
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
      {(aboutText || aboutVideos.length > 0) && (
        <section className="mb-10">
          <h2 className="text-lg font-bold text-gray-900 mb-2">About {listing.businessName}</h2>
          {aboutText && <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">{aboutText}</p>}
          {aboutVideos.length > 0 && (
            <div className={`mt-4 grid gap-3 ${aboutVideos.every(v => v.short) ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {aboutVideos.map(v => (
                <div key={v.id} className={`relative overflow-hidden rounded-2xl bg-black ${v.short ? 'aspect-[9/16]' : 'aspect-video'}`}>
                  <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}`} title={`${listing.businessName} video`}
                    loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
                    className="absolute inset-0 w-full h-full border-0" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {listing.serviceType === 'DRIVER_HIRE' && <DriverRatesSection listing={listing} />}

      {siteVisit && bookable && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          📏 <strong>Free request.</strong> {listing.businessName} visits, measures and sends you the final price.
          You pay a 10% advance only after you accept it. Prices below are starting prices.
        </div>
      )}

      {/* Items grid (Etsy shop pattern) */}
      {listing.serviceType !== 'DRIVER_HIRE' && <section className="mb-10">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          {items.length > 0 ? `What ${listing.businessName} offers` : 'Direct booking'}
        </h2>

        {items.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 text-center">
            <p className="text-sm text-gray-600 mb-3">
              {listing.businessName} works on a quote basis. Tell them what you need and they&apos;ll send you a price.
              The request is free, and you pay only if you accept.
            </p>
            {bookable && (
              <Link href={bookHref}
                className="inline-block px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm">
                Request a quote
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {items.map(item => {
              const photos = itemPhotos(item);
              const links = readLinks(item.options);
              const artists = readArtists(item.options);
              const videoCount = readVideos(item.options).length;
              return (
              <div key={item.id} id={`item-${item.id}`} className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition">
                {photos[0] && (
                  <button type="button" onClick={() => setOpenItemId(item.id)} aria-label={`View ${item.title}`}
                    className="relative block w-full aspect-square bg-gray-100">
                    <img src={photos[0]} alt={item.title}
                      className="w-full h-full object-cover"
                      onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                    {(photos.length > 1 || videoCount > 0) && (
                      <span className="absolute bottom-2 right-2 text-[11px] font-semibold bg-black/60 text-white px-2 py-0.5 rounded-full">
                        {photos.length > 1 && `📷 ${photos.length}`}{photos.length > 1 && videoCount > 0 && ' · '}{videoCount > 0 && `🎬 ${videoCount}`}
                      </span>
                    )}
                  </button>
                )}
                <div className="p-4">
                  <button type="button" onClick={() => setOpenItemId(item.id)} className="text-left">
                    <h3 className="font-semibold text-gray-900 text-sm line-clamp-2 hover:text-orange-600">{item.title}</h3>
                  </button>
                  {artists.length > 0 && (
                    <button type="button" onClick={() => setOpenItemId(item.id)}
                      className="mt-1.5 flex items-center gap-2 text-left w-full">
                      <span className="flex -space-x-2 shrink-0">
                        {artists.slice(0, 3).map((a, i) => (
                          <span key={i} className="w-6 h-6 rounded-full ring-2 ring-white overflow-hidden bg-orange-100 flex items-center justify-center text-[9px] font-bold text-orange-700">
                            {a.photoUrl
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={a.photoUrl} alt="" className="w-full h-full object-cover" />
                              : initials(a.name)}
                          </span>
                        ))}
                      </span>
                      <span className="text-[11px] text-gray-600 truncate">ft. {lineupSummary(artists)}</span>
                    </button>
                  )}
                  {item.descriptionMd && (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{item.descriptionMd}</p>
                  )}
                  {links.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {links.slice(0, 4).map((l, i) => (
                        <a key={i} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc"
                          title={LINK_META[l.type].label} aria-label={`${LINK_META[l.type].label} (opens in new tab)`}
                          className="text-sm leading-none px-1.5 py-1 rounded-md border border-gray-200 hover:border-orange-400 hover:bg-orange-50">
                          {LINK_META[l.type].icon}
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-bold text-gray-900">
                      {siteVisit && <span className="text-xs font-normal text-gray-500">from </span>}
                      ₹{(item.basePricePaise / 100).toLocaleString('en-IN')}
                      {isRental && <span className="text-xs font-normal text-gray-500">/day</span>}
                      {perSuffix(unitOf(item)) && <span className="text-xs font-normal text-gray-500">{perSuffix(unitOf(item))}</span>}
                      {isRental && !!item.depositPaise && (
                        <span className="block text-[11px] font-normal text-emerald-700">
                          + ₹{(item.depositPaise / 100).toLocaleString('en-IN')} refundable deposit
                        </span>
                      )}
                    </span>
                    {!!item.leadTimeHours && (
                      <span className="text-[11px] text-gray-500">{item.leadTimeHours}h notice</span>
                    )}
                  </div>
                  {cartControl(item)}
                  {item.occasionTags && item.occasionTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.occasionTags.slice(0, 3).map(t => (
                        <span key={t} className="text-[10px] bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded-full">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>}

      {openItem && (
        <ItemDetail item={openItem} isRental={isRental} serviceType={listing.serviceType} onClose={() => setOpenItemId(null)}
          footer={cartControl(openItem)} />
      )}

      <div className="mb-10">
        <EnquiryForm key={listing.id} need={listing.serviceType} city={listing.homeCity} listingId={listing.id} vendorName={listing.businessName} />
      </div>

      {/* Reviews */}
      <ReviewsSection reviews={reviews} avgRating={listing.avgRating} ratingCount={listing.ratingCount} businessName={listing.businessName} />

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

      <StorefrontSuggestions current={listing} />

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">
                {cartCount} item{cartCount > 1 ? 's' : ''} · {siteVisit ? (cartLines.some(i => isMeasured(unitOf(i))) ? 'about ' : 'from ') : ''}{rupees(cartPaise)}{isRental ? '/day' : ''}
              </p>
              <p className="text-[11px] text-gray-500">Booked directly with {listing.businessName}</p>
            </div>
            <Link href={bookHref}
              className="shrink-0 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm">
              {siteVisit ? 'Request a site visit →' : 'Continue to book →'}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
