'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { WIZARD_CONFIGS } from '@/lib/vendor-wizard-config';
import CookPanel from '@/components/vendor/CookPanel';
import CookHomeJobs from '@/components/vendor/CookHomeJobs';
import AcceptRequestModal from '@/components/vendor/AcceptRequestModal';
import VendorReviewsTab from '@/components/vendor/VendorReviewsTab';
import VendorRewardCard from '@/components/vendor/VendorRewardCard';
import VendorEmailCard from '@/components/vendor/VendorEmailCard';
import PartnerAgreements from '@/components/PartnerAgreements';

type Listing = {
  id: string;
  serviceType: string;
  cook?: { chefProfileId?: string | null };   // COOK: the page customers book on
  driverRates?: unknown;   // DRIVER_HIRE: partner's rate card
  businessName: string;
  vendorSlug: string;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'VERIFIED' | 'PAUSED' | 'SUSPENDED';
  rejectionReason?: string;
  homeCity?: string;
  trustTier?: string;
  ratingCount?: number;
  avgRating?: number;
  completedBookingsCount?: number;
  commissionTier?: 'STARTER' | 'PRO' | 'COMMERCIAL';
  commissionPctOverride?: number;
  hasPendingChanges?: boolean;
  pendingChangesSubmittedAt?: string;
};

const COMMISSION_TIER_LABEL: Record<string, { label: string; color: string }> = {
  STARTER:    { label: 'Starter',    color: 'text-gray-600 bg-gray-100' },
  PRO:        { label: 'Pro',        color: 'text-blue-700 bg-blue-100' },
  COMMERCIAL: { label: 'Commercial', color: 'text-amber-700 bg-amber-100' },
};

/** Service type → its onboarding wizard URL slug (app/vendor/onboard/[type]). */
const ONBOARD_SLUG: Record<string, string> = {
  CAKE_DESIGNER: 'cake', SINGER: 'singer', PANDIT: 'pandit', DECORATOR: 'decor',
  STAFF_HIRE: 'staff-hire', APPLIANCE_RENTAL: 'appliance-rental', DRIVER_HIRE: 'driver-hire',
  VENUE: 'venue', TENT_HOUSE: 'tent-house', MEHENDI: 'mehendi', MAKEUP_ARTIST: 'makeup-artist',
  CARPENTER: 'carpenter', INTERIOR_DESIGNER: 'interior-designer', COOK: 'cook',
};

const STATUS_BADGE: Record<string, { color: string; label: string }> = {
  DRAFT:           { color: 'bg-gray-100 text-gray-700',     label: 'Draft' },
  PENDING_REVIEW:  { color: 'bg-amber-100 text-amber-800',   label: 'Pending review' },
  VERIFIED:        { color: 'bg-green-100 text-green-800',   label: 'Live' },
  PAUSED:          { color: 'bg-yellow-100 text-yellow-800', label: 'Paused' },
  SUSPENDED:       { color: 'bg-red-100 text-red-800',       label: 'Suspended' },
};

type Booking = {
  id: string;
  bookingRef: string;
  eventType?: string;
  eventDate?: string;
  eventTime?: string;
  guestCount?: number;
  city?: string;
  venueAddress?: string;
  locality?: string;
  status: string;
  totalAmountPaise?: number;
  customerName?: string;
  menuDescription?: string;
};

type Assignment = {
  bookingId: string;
  assignmentId: string;
  status: 'ASSIGNED' | 'CONFIRMED' | 'DELIVERED' | 'CANCELLED';
  source: 'ADMIN' | 'CLAIM' | 'STOREFRONT';
  respondBy?: string | null;
  payoutPaise?: number;
  payoutStatus?: string | null;
  jobToken?: string | null;   // the vendor's own job page, /job/{token}
};

type TabKey = 'listings' | 'bookings' | 'inquiries' | 'reviews' | 'cooking';

const SERVICE_LABELS: Record<string, { label: string; emoji: string }> = {
  PANDIT_PUJA:      { label: 'Pandit / Puja',  emoji: '🪔' },
  EVENT_DECOR:      { label: 'Decor',          emoji: '🌸' },
  DESIGNER_CAKE:    { label: 'Designer Cake',  emoji: '🎂' },
  LIVE_MUSIC:       { label: 'Live Music',     emoji: '🎤' },
  STAFF_HIRE:       { label: 'Staff Hire',     emoji: '🧑‍🍳' },
  DRIVER_HIRE:      { label: 'Driver',         emoji: '🚗' },
  VENUE:            { label: 'Venue',          emoji: '🏛️' },
  TENT_HOUSE:       { label: 'Tent House',     emoji: '⛺' },
  MEHENDI:          { label: 'Mehndi',         emoji: '🌿' },
  MAKEUP_ARTIST:    { label: 'Makeup',         emoji: '💄' },
  CARPENTER:        { label: 'Carpentry',      emoji: '🪚' },
  INTERIOR_DESIGNER: { label: 'Interiors',     emoji: '🛋️' },
  APPLIANCE_RENTAL: { label: 'Appliance',      emoji: '📦' },
};

function bookingServiceMeta(b: Booking): { label: string; emoji: string } {
  if (b.menuDescription) {
    try {
      const md = JSON.parse(b.menuDescription);
      if (md?.type && SERVICE_LABELS[md.type]) return SERVICE_LABELS[md.type];
    } catch { /* fall through */ }
  }
  return { label: 'Cooking for an event', emoji: '👨‍🍳' };   // cook events carry no service type
}

function formatPaise(p?: number): string {
  if (!p || p <= 0) return '—';
  return `₹${(p / 100).toLocaleString('en-IN')}`;
}

function VendorDashboardPageContent() {
  const router = useRouter();
  const search = useSearchParams();
  const justSubmitted = search?.get('submitted') === '1';
  const [tab, setTab] = useState<TabKey>(search?.get('tab') === 'cooking' ? 'cooking' : search?.get('tab') === 'bookings' ? 'bookings' : 'listings');
  const [cookView, setCookView] = useState(search?.get('view'));
  const [homeJobs, setHomeJobs] = useState<any[]>([]);    // cook-at-home bookings, once paid
  const [plans, setPlans] = useState<any[]>([]);          // monthly plans
  // Cooks from before the shared sign-up have a cook page but no listing
  const [isCook, setIsCook] = useState(search?.get('tab') === 'cooking');
  // On a phone the tab bar is wider than the screen: keep the open tab in view
  useEffect(() => {
    document.querySelectorAll('[data-active="true"]').forEach(el => el.scrollIntoView({ block: 'nearest', inline: 'center' }));
  }, [tab, isCook]);
  const [reviewCount, setReviewCount] = useState(0);
  const [listings, setListings] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [inquiries, setInquiries] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  // V29 — active geolocation watch per booking. Map<bookingId, watchId>
  const [sharingMap, setSharingMap] = useState<Record<string, number>>({});
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  // OTP modal — null when closed; carries the booking being started
  const [otpModal, setOtpModal] = useState<Booking | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  // Direct storefront bookings: assignment status per booking (ASSIGNED = waiting for accept/decline)
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({});
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [respondMsg, setRespondMsg] = useState<string | null>(null);
  // Booking request being accepted (REQUEST_FIRST storefront) — opens the quote dialog
  const [quoteFor, setQuoteFor] = useState<Booking | null>(null);
  // Payout bank account: MISSING | PENDING | VERIFIED | REJECTED (null = still loading)
  const [bankStatus, setBankStatus] = useState<string | null>(null);
  const [rejectedDocs, setRejectedDocs] = useState<Record<string, readonly string[]>>({});
  // "Scan to book" QR stand: scans per vendor slug
  const [qrScans, setQrScans] = useState<Record<string, { scans: number; last7Days: number }>>({});

  async function respond(b: Booking, action: 'accept' | 'decline') {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    const isRequest = b.status === 'INQUIRY';
    // Booking request: review / revise the price in the accept dialog.
    if (action === 'accept' && isRequest) { setQuoteFor(b); return; }
    let reason: string | undefined;
    if (action === 'decline') {
      const r = window.prompt(isRequest
        ? 'Decline this booking request? The customer will be told you can\'t take it. Nothing has been paid.\nReason (optional):'
        : 'Decline this booking? BhramanKaro will find the customer another partner.\nReason (optional):');
      if (r === null) return;
      reason = r.trim() || undefined;
    }
    setRespondingId(b.id); setRespondMsg(null);
    try {
      if (action === 'accept') {
        await api.acceptVendorBooking(b.id, token);
        setAssignments(prev => ({ ...prev, [b.id]: { ...prev[b.id], status: 'CONFIRMED', respondBy: null } }));
        setRespondMsg(`✓ Accepted ${b.bookingRef}. The customer has been told you're on it.`);
      } else {
        await api.declineVendorBooking(b.id, token, reason);
        setBookings(prev => prev.filter(x => x.id !== b.id));
        setRespondMsg(isRequest
          ? `Declined request ${b.bookingRef}. The customer has been told.`
          : `Declined ${b.bookingRef}. It has been handed back to BhramanKaro.`);
      }
    } catch (e: any) {
      setRespondMsg(`✗ ${e?.message || 'Could not update the booking'}`);
    } finally {
      setRespondingId(null);
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('access_token');
    if (!token) { router.push('/auth?next=/vendor/dashboard'); return; }
    // Login lands people who are both vendor and host on the dashboard they used last
    localStorage.setItem('bk_workspace', 'vendor');

    setLoading(true);
    Promise.all([
      api.getMyServiceListings(token).catch(() => []),
      api.getMyVendorBookings(token).catch(() => []),
      api.getVendorOpenInquiries(token).catch(() => []),
      api.getVendorAssignments(token).catch(() => []),
      api.getMyBankAccount(token).catch(() => undefined),
      api.getMyChefProfile(token).catch(() => null),
    ]).then(([l, b, i, a, bk, cook]: any) => {
      if (cook?.id) {
        setIsCook(true);
        if (!(l || []).length && search?.get('tab') !== 'bookings') setTab('cooking');
        const byDate = (x: any, y: any) => String(y.serviceDate || '').localeCompare(String(x.serviceDate || ''));
        api.getChefIncomingBookings(token)
          .then(r => setHomeJobs((r || []).filter((x: any) => x.paymentStatus && x.paymentStatus !== 'UNPAID').sort(byDate))).catch(() => {});
        api.getChefIncomingSubscriptions(token).then(r => setPlans((r || []).filter((x: any) => x.status === 'ACTIVE'))).catch(() => {});
      }
      setBankStatus(bk?.status ?? 'MISSING');
      setListings(l || []);
      // Which listings have documents our team rejected (the vendor must upload new ones)
      Promise.all((l || []).map((x: Listing) =>
        api.getServiceListingKyc(x.id, token)
          .then(docs => [x.id, (docs || []).filter((d: any) => d.verificationStatus === 'REJECTED')
            .map((d: any) => String(d.documentType).replace(/_/g, ' '))] as const)
          .catch(() => [x.id, [] as string[]] as const),
      )).then(rows => setRejectedDocs(Object.fromEntries(rows)));
      api.getMyQrStats(token)
        .then(rows => setQrScans(Object.fromEntries((rows || []).filter(r => r.kind === 'S')
          .map(r => [r.key, { scans: r.scans, last7Days: r.last7Days }]))))
        .catch(() => { /* counts are optional */ });
      setBookings(b || []);
      setInquiries(i || []);
      const byBooking: Record<string, Assignment> = {};
      (a || []).forEach((x: Assignment) => { byBooking[x.bookingId] = x; });
      setAssignments(byBooking);
    }).catch((e: any) => setError(e?.message || 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [router]);

  function toggleShareLocation(bookingId: string) {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    // Already sharing? Stop the watch + show feedback.
    const existingWatchId = sharingMap[bookingId];
    if (existingWatchId !== undefined) {
      navigator.geolocation.clearWatch(existingWatchId);
      setSharingMap(prev => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      setShareMsg('📍 Stopped sharing location');
      setTimeout(() => setShareMsg(null), 3000);
      return;
    }

    if (!navigator.geolocation) {
      setShareMsg('✗ Geolocation not supported on this device');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          await api.updateVendorEventLocation(
            bookingId, pos.coords.latitude, pos.coords.longitude, null, token);
        } catch (e: any) {
          console.warn('Location push failed:', e?.message);
        }
      },
      (err) => {
        setShareMsg(`✗ Location error: ${err.message}`);
        setSharingMap(prev => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 }
    );
    setSharingMap(prev => ({ ...prev, [bookingId]: watchId }));
    setShareMsg('📍 Sharing live location — customer can now see you on the map');
    setTimeout(() => setShareMsg(null), 4000);
  }

  // Stop any active watches when the user navigates away
  useEffect(() => {
    return () => {
      Object.values(sharingMap).forEach(id => navigator.geolocation.clearWatch(id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitStartJob() {
    if (!otpModal) return;
    const token = localStorage.getItem('access_token');
    if (!token) return;
    if (!/^\d{4,6}$/.test(otpInput.trim())) {
      setOtpError('Enter the 4-6 digit OTP the customer shared');
      return;
    }
    setOtpSubmitting(true);
    setOtpError(null);
    try {
      const updated: any = await api.startEventJobAsVendor(otpModal.id, otpInput.trim(), token);
      // Reflect new status in the list
      setBookings(prev => prev.map(b => b.id === otpModal.id ? { ...b, ...updated } : b));
      setOtpModal(null);
      setOtpInput('');
      setShareMsg('▶ Job started — customer will see status update');
      setTimeout(() => setShareMsg(null), 4000);
    } catch (e: any) {
      setOtpError(e?.message || 'Could not start job — check OTP and try again');
    } finally {
      setOtpSubmitting(false);
    }
  }

  async function claim(eventId: string) {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    setClaimingId(eventId);
    setClaimMsg(null);
    try {
      await api.claimEventBooking(eventId, token);
      // Move from inquiries → bookings on success
      const claimed = inquiries.find(i => i.id === eventId);
      setInquiries(prev => prev.filter(i => i.id !== eventId));
      if (claimed) setBookings(prev => [claimed, ...prev]);
      setClaimMsg('✓ Claimed — moved to your Bookings tab');
      setTimeout(() => setClaimMsg(null), 4000);
    } catch (e: any) {
      setClaimMsg(`✗ ${e?.message || 'Could not claim — it may have been taken'}`);
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <div className={`${tab === 'cooking' ? 'max-w-5xl' : 'max-w-3xl'} mx-auto px-4 py-10`}>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Vendor Dashboard</h1>
          <p className="text-sm text-gray-500">Manage your service listings and submissions.</p>
        </div>
        <Link href="/vendor/payout" className="shrink-0 text-sm font-semibold text-orange-600 hover:underline">🏦 Payout details</Link>
      </div>

      <VendorEmailCard />
      <PartnerAgreements />
      <VendorRewardCard />

      {(listings.length > 0 || isCook) && (bankStatus === 'MISSING' || bankStatus === 'REJECTED') && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-semibold text-red-800">
              {bankStatus === 'MISSING' ? 'Add your bank account or UPI ID to receive payouts' : 'Your payout details were rejected'}
            </p>
            <p className="text-xs text-red-700 mt-1">
              {bankStatus === 'MISSING'
                ? 'Use a bank account or any UPI app, such as PhonePe. We need these details before we can pay you.'
                : 'Please correct them so we can verify them and pay you.'}
            </p>
          </div>
          <Link href="/vendor/payout" className="shrink-0 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold">
            {bankStatus === 'MISSING' ? 'Add payout details' : 'Fix payout details'}
          </Link>
        </div>
      )}
      {(listings.length > 0 || isCook) && bankStatus === 'PENDING' && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          ⏳ Your payout details are waiting for verification by BhramanKaro.
        </div>
      )}

      {justSubmitted && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-green-800">✓ Submitted for review</p>
          <p className="text-xs text-green-700 mt-1">
            Our team reviews most submissions within 24 hours. You'll receive a WhatsApp + email
            update once it's approved.
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-200 overflow-x-auto overflow-y-hidden">
        {([
          { key: 'listings',  label: 'My listings',     count: listings.length },
          { key: 'bookings',  label: 'My bookings',     count: bookings.length + homeJobs.length + plans.length },
          { key: 'inquiries', label: 'Open inquiries',  count: inquiries.length },
          { key: 'reviews',   label: 'Reviews',         count: reviewCount },
          ...(isCook ? [{ key: 'cooking', label: '👨‍🍳 Cooking & team' }] : []),
        ] as { key: TabKey; label: string; count?: number }[]).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            data-active={tab === t.key}
            className={`whitespace-nowrap px-2 sm:px-4 py-2 text-sm font-medium transition border-b-2 -mb-px ${
              tab === t.key
                ? 'border-orange-500 text-orange-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {t.label}{t.count !== undefined && <span className="text-xs text-gray-400"> ({t.count})</span>}
          </button>
        ))}
      </div>

      {claimMsg && (
        <div className={`mb-4 rounded-lg px-3 py-2 text-sm ${
          claimMsg.startsWith('✓') ? 'bg-green-50 border border-green-200 text-green-700'
                                   : 'bg-red-50 border border-red-200 text-red-700'
        }`}>{claimMsg}</div>
      )}

      {shareMsg && (
        <div className={`mb-4 rounded-lg px-3 py-2 text-sm ${
          shareMsg.startsWith('✗') ? 'bg-red-50 border border-red-200 text-red-700'
                                    : 'bg-blue-50 border border-blue-200 text-blue-700'
        }`}>{shareMsg}</div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 mb-3">
          {error}
        </div>
      )}

      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {/* ── Reviews tab (kept mounted so the count shows on the tab) ── */}
      <div className={!loading && tab === 'reviews' ? '' : 'hidden'}>
        <VendorReviewsTab onCount={setReviewCount} />
      </div>

      {/* ── Cook's own screens: daily bookings, events, team, photos, rates ── */}
      {tab === 'cooking' && <CookPanel view={cookView} />}

      {/* ── Listings tab ─────────────────────────────────────── */}
      {!loading && tab === 'listings' && (
        <>
          {/* New listing CTA */}
          <div className="bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 rounded-xl p-5 mb-6">
            <p className="text-sm font-semibold text-orange-800 mb-2">Add a new service listing</p>
            <div className="flex flex-wrap gap-2">
              {Object.values(WIZARD_CONFIGS).filter(c => c.serviceType !== 'COOK' || !listings.some(l => l.serviceType === 'COOK')).map(c => (
                <Link
                  key={c.serviceType}
                  href={`/vendor/onboard/${ONBOARD_SLUG[c.serviceType]}`}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-orange-300 text-orange-700 hover:bg-orange-100">
                  {c.hero.emoji} {c.displayName}
                </Link>
              ))}
            </div>
          </div>

          {listings.length === 0 && (
            <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-sm text-gray-500">
              No listings yet. Pick a service type above to start.
            </div>
          )}
        </>
      )}

      {/* ── Bookings tab ─────────────────────────────────────── */}
      {!loading && tab === 'bookings' && (
        <div className="space-y-3">
          {respondMsg && (
            <div className={`rounded-xl px-4 py-2 text-sm ${respondMsg.startsWith('✗') ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'}`}>
              {respondMsg}
            </div>
          )}
          <CookHomeJobs jobs={homeJobs} plans={plans} assignments={assignments}
            onDone={j => setHomeJobs(prev => prev.map(x => (x.id === j.id ? j : x)))}
            onOpenPlans={() => { setCookView('subscriptions'); setTab('cooking'); }} />
          {bookings.length === 0 && homeJobs.length + plans.length > 0 ? null : bookings.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-sm text-gray-500">
              No bookings yet. Open inquiries near you appear in the next tab — claim one to get started.
            </div>
          ) : bookings.map(b => {
            const meta = bookingServiceMeta(b);
            const sharing = sharingMap[b.id] !== undefined;
            // Only show share-location button for active bookings (vendor on the way / on site)
            const canShare = ['CONFIRMED', 'ADVANCE_PAID', 'IN_PROGRESS'].includes(b.status);
            // Start Job allowed when customer has paid advance / confirmed but vendor hasn't started yet
            const canStartRaw = ['CONFIRMED', 'ADVANCE_PAID'].includes(b.status) && !(b as any).jobStartedAt;
            const asg = assignments[b.id];
            const isDirect = asg?.source === 'STOREFRONT';
            const awaitingMe = isDirect && asg?.status === 'ASSIGNED' && b.status !== 'CANCELLED';
            const unpaid = b.status === 'CONFIRMED';
            const isRequest = b.status === 'INQUIRY';             // REQUEST_FIRST: vendor quotes before payment
            const acceptedAwaitingPay = isDirect && asg?.status === 'CONFIRMED' && b.status === 'CONFIRMED';
            // A direct booking must be accepted before the vendor can start it.
            const canStart = canStartRaw && !awaitingMe;
            return (
              <div key={b.id} className={`bg-white border rounded-xl p-4 ${awaitingMe && !unpaid ? 'border-orange-400 ring-1 ring-orange-200' : 'border-gray-200'}`}>
                {awaitingMe && (
                  <div className="mb-3 -mt-1 flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-xs font-semibold text-orange-700">
                      {unpaid
                        ? '🛒 Direct booking from your storefront. Waiting for the customer to pay the advance.'
                        : `${isRequest ? '📬 Booking request. Review the price and accept' : '🔔 New direct booking. Please respond'}${asg?.respondBy ? ` by ${new Date(asg.respondBy).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`}
                    </p>
                    {asg?.payoutPaise ? <p className="text-[11px] text-gray-500">You earn {formatPaise(asg.payoutPaise)}</p> : null}
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <span className="text-2xl shrink-0">{meta.emoji}</span>
                  <Link href={`/vendor/bookings/${b.id}`} className="flex-1 min-w-0 hover:opacity-80 transition">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-gray-900 truncate">{meta.label}</p>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium">
                        {b.status}
                      </span>
                      {isDirect && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-medium">Direct</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Ref: {b.bookingRef} · {b.eventDate} {b.eventTime ?? ''}
                      {b.eventType ? ` · ${b.eventType}` : ''}
                    </p>
                    <p className="text-xs text-gray-500">
                      {b.guestCount ? `${b.guestCount} guests · ` : ''}{b.city ?? ''}
                    </p>
                  </Link>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-gray-900">{isRequest && !b.totalAmountPaise ? 'Needs a quote' : formatPaise(b.totalAmountPaise)}</p>
                    <Link href={`/vendor/bookings/${b.id}`} className="text-[11px] text-orange-500 mt-1 inline-block">View →</Link>
                  </div>
                </div>
                {awaitingMe && !unpaid && (
                  <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                    <button onClick={() => respond(b, 'decline')} disabled={respondingId === b.id}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                      Decline
                    </button>
                    <button onClick={() => respond(b, 'accept')} disabled={respondingId === b.id}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">
                      {respondingId === b.id ? 'Saving…' : isRequest ? (b.totalAmountPaise ? '✓ Review & accept' : '✓ Send quote') : '✓ Accept booking'}
                    </button>
                  </div>
                )}
                {acceptedAwaitingPay && (
                  <p className="mt-3 pt-3 border-t border-gray-100 text-[11px] text-gray-600">
                    ✓ You accepted. Payment link sent. Waiting for the customer to pay the {formatPaise(Math.round((b.totalAmountPaise ?? 0) / 2))} advance.
                  </p>
                )}
                {!awaitingMe && (canShare || canStart) && (
                  <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-[11px] text-gray-500 min-w-0 flex-1">
                      {canStart
                        ? 'On site? Get the OTP from the customer to start the job.'
                        : sharing
                          ? 'Live location is being shared with the customer'
                          : 'Customer is waiting to see your location'}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {canShare && (
                        <button
                          onClick={() => toggleShareLocation(b.id)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition ${
                            sharing
                              ? 'bg-red-500 text-white hover:bg-red-600'
                              : 'bg-emerald-500 text-white hover:bg-emerald-600'
                          }`}>
                          {sharing ? '⏹ Stop sharing' : '📍 Share Live Location'}
                        </button>
                      )}
                      {canStart && (
                        <button
                          onClick={() => { setOtpModal(b); setOtpInput(''); setOtpError(null); }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600">
                          ▶ Start Job
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Open inquiries tab ───────────────────────────────── */}
      {!loading && tab === 'inquiries' && (
        <div className="space-y-3">
          {inquiries.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-sm text-gray-500">
              No open inquiries right now. Approved listings + matching customer requests will show up here.
              <p className="text-xs text-gray-400 mt-2">
                Tip: a listing must be <strong>VERIFIED</strong> before its type/city show up here.
              </p>
            </div>
          ) : inquiries.map(b => {
            const meta = bookingServiceMeta(b);
            return (
              <div key={b.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
                <span className="text-2xl shrink-0">{meta.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 truncate">{meta.label}</p>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                      OPEN
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Ref: {b.bookingRef} · {b.eventDate} {b.eventTime ?? ''}
                    {b.eventType ? ` · ${b.eventType}` : ''}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {b.guestCount ? `${b.guestCount} guests · ` : ''}{b.venueAddress ?? [b.locality, b.city].filter(Boolean).join(', ')}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-gray-900 mb-2">{formatPaise(b.totalAmountPaise)}</p>
                  <button
                    onClick={() => claim(b.id)}
                    disabled={claimingId === b.id}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50">
                    {claimingId === b.id ? 'Claiming…' : 'Claim'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && tab === 'listings' && (
      <div className="space-y-3">
        {listings.map(l => {
          const badge = STATUS_BADGE[l.status] ?? { color: 'bg-gray-100 text-gray-700', label: l.status };
          const cfg = WIZARD_CONFIGS[l.serviceType];
          return (
            <div key={l.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
              <span className="text-2xl shrink-0">{cfg?.hero.emoji ?? '•'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{l.businessName}</p>
                    <p className="text-xs text-gray-500 truncate">
                      {cfg?.displayName ?? l.serviceType} · /{l.vendorSlug}
                      {l.homeCity && ` · ${l.homeCity}`}
                    </p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${badge.color}`}>
                    {badge.label}
                  </span>
                </div>

                {l.rejectionReason && l.status === 'DRAFT' && (
                  <div className="mt-2 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5 text-xs text-red-700">
                    Last rejection: {l.rejectionReason}
                  </div>
                )}

                {(rejectedDocs[l.id]?.length ?? 0) > 0 && (
                  <div className="mt-2 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 text-xs text-amber-800">
                    Our team couldn&apos;t accept: {rejectedDocs[l.id].join(', ')}. Please upload new copies.
                  </div>
                )}

                {ONBOARD_SLUG[l.serviceType] && (l.status === 'DRAFT' || (rejectedDocs[l.id]?.length ?? 0) > 0) && (
                  <Link href={`/vendor/onboard/${ONBOARD_SLUG[l.serviceType]}?listing=${l.id}`}
                    className="mt-2 inline-block px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-500 text-white hover:bg-orange-600">
                    {l.status !== 'DRAFT' ? 'Upload documents →'
                      : l.rejectionReason || (rejectedDocs[l.id]?.length ?? 0) > 0 ? 'Fix & resubmit →' : 'Continue setup →'}
                  </Link>
                )}

                {l.status === 'VERIFIED' && (
                  <p className="text-xs text-green-700 mt-1">
                    🎉 Live at {l.cook?.chefProfileId
                      ? <Link href={`/cooks/${l.cook.chefProfileId}`} className="underline">your cook page</Link>
                      : <Link href={`/services/storefront/${l.vendorSlug}`} className="underline">bhramankaro.com/services/storefront/{l.vendorSlug}</Link>}
                    {(l.ratingCount ?? 0) > 0 && (
                      <> · ★{l.avgRating?.toFixed(1)} ({l.ratingCount})</>
                    )}
                  </p>
                )}

                {l.status === 'VERIFIED' && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-orange-50 border border-orange-200 px-3 py-2">
                    <span className="text-lg">🔳</span>
                    <span className="text-xs text-orange-900 flex-1 min-w-[12rem]">
                      <b>Get more orders from walk-ins:</b> print your “Scan to book” QR and keep it at your shop, like a UPI QR.
                      {qrScans[l.vendorSlug]?.scans
                        ? <> <b>{qrScans[l.vendorSlug].scans}</b> scan{qrScans[l.vendorSlug].scans === 1 ? '' : 's'} so far ({qrScans[l.vendorSlug].last7Days} this week).</>
                        : null}
                    </span>
                    <Link href={`/qr/print?kind=s&key=${encodeURIComponent(l.vendorSlug)}`} target="_blank"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-500 text-white hover:bg-orange-600">
                      Get QR stand →
                    </Link>
                  </div>
                )}

                {l.hasPendingChanges && (
                  <div className="mt-2 bg-pink-50 border border-pink-200 rounded-lg px-3 py-1.5 text-xs text-pink-800">
                    🔄 Material change submitted — admin reviewing. Listing stays live with current values until approved.
                  </div>
                )}

                {/* Commission tier — vendors see their tier + booking progress */}
                {l.status === 'VERIFIED' && l.commissionTier && (
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${COMMISSION_TIER_LABEL[l.commissionTier]?.color}`}>
                      {COMMISSION_TIER_LABEL[l.commissionTier]?.label} commission tier
                    </span>
                    {l.commissionPctOverride && (
                      <span className="text-[11px] text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full font-semibold">
                        {l.commissionPctOverride}% — special rate
                      </span>
                    )}
                    {l.commissionTier !== 'COMMERCIAL' && (
                      <span className="text-[11px] text-gray-500">
                        {l.completedBookingsCount ?? 0} bookings completed
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link href={`/vendor/listings/${l.id}/profile`}
                    className="text-xs text-orange-600 hover:underline font-medium">
                    Storefront profile →
                  </Link>
                  {l.serviceType === 'COOK' ? (l.cook?.chefProfileId &&
                    <button onClick={() => { setIsCook(true); setTab('cooking'); }}
                      className="text-xs text-orange-600 hover:underline font-semibold">
                      Rates, bookings & team →
                    </button>
                  ) : l.serviceType === 'VENUE' ? (
                    <Link href={`/vendor/listings/${l.id}/venue`}
                      className="text-xs text-orange-600 hover:underline font-semibold">
                      {(l as any).venue?.pricing ? 'Menus & pricing →' : 'Set menus & pricing →'}
                    </Link>
                  ) : l.serviceType === 'DRIVER_HIRE' ? (
                    <Link href={`/vendor/listings/${l.id}/rates`}
                      className="text-xs text-orange-600 hover:underline font-semibold">
                      {l.driverRates ? 'Rates, car photos & offers →' : 'Set your rates →'}
                    </Link>
                  ) : (
                    <Link href={`/vendor/listings/${l.id}/items`}
                      className="text-xs text-orange-600 hover:underline font-medium">
                      Manage items →
                    </Link>
                  )}
                  {l.serviceType !== 'COOK' && <>
                  <Link href={`/vendor/listings/${l.id}/availability`}
                    className="text-xs text-orange-600 hover:underline font-medium">
                    Availability →
                  </Link>
                  <Link href={`/vendor/listings/${l.id}/service-area`}
                    className="text-xs text-orange-600 hover:underline font-medium">
                    Service area →
                  </Link>
                  </>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* OTP entry modal */}
      {quoteFor && (
        <AcceptRequestModal
          booking={quoteFor}
          onClose={() => setQuoteFor(null)}
          onAccepted={(totalPaise) => {
            const b = quoteFor;
            setQuoteFor(null);
            setBookings(prev => prev.map(x => x.id === b.id ? { ...x, status: 'CONFIRMED', totalAmountPaise: totalPaise } : x));
            setAssignments(prev => ({ ...prev, [b.id]: { ...prev[b.id], status: 'CONFIRMED', respondBy: null } }));
            setRespondMsg(`✓ Accepted ${b.bookingRef}. The customer has been sent a link to pay the advance.`);
          }}
        />
      )}

      {otpModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
             onClick={() => !otpSubmitting && setOtpModal(null)}>
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Start Job</h3>
            <p className="text-xs text-gray-500 mb-4">
              {otpModal.bookingRef} · {otpModal.eventDate}
            </p>
            <p className="text-sm text-gray-700 mb-3">
              Enter the start-job OTP the customer shared with you. Once started, the booking moves to <strong>In Progress</strong>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={e => { setOtpInput(e.target.value.replace(/\D/g, '')); setOtpError(null); }}
              placeholder="4-6 digit OTP"
              className="w-full text-center text-2xl font-mono font-bold tracking-[0.5em] border-2 border-gray-200 rounded-xl px-3 py-3 focus:outline-none focus:border-orange-500"
              autoFocus
            />
            {otpError && (
              <p className="text-xs text-red-600 mt-2">{otpError}</p>
            )}
            <div className="flex gap-2 mt-5">
              <button
                onClick={() => setOtpModal(null)}
                disabled={otpSubmitting}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                Cancel
              </button>
              <button
                onClick={submitStartJob}
                disabled={otpSubmitting || otpInput.length < 4}
                className="flex-1 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50">
                {otpSubmitting ? 'Starting…' : '▶ Start Job'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it
export default function VendorDashboardPage() {
  return (
    <Suspense fallback={null}>
      <VendorDashboardPageContent />
    </Suspense>
  );
}
