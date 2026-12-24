'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';
import PhoneInput from '@/components/PhoneInput';
import RazorpayButton from '@/components/RazorpayButton';
import type { Booking } from '@/types';

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  PENDING_PAYMENT: { label: 'Pending Payment', color: 'bg-yellow-100 text-yellow-700' },
  CONFIRMED:       { label: 'Confirmed',        color: 'bg-green-100 text-green-700' },
  CANCELLED:       { label: 'Cancelled',        color: 'bg-red-100 text-red-600' },
  COMPLETED:       { label: 'Completed',        color: 'bg-gray-100 text-gray-600' },
  CHECKED_IN:      { label: 'Checked In',       color: 'bg-blue-100 text-blue-700' },
  NO_SHOW:         { label: 'No Show',          color: 'bg-gray-100 text-gray-500' },
};

type TabKey = 'upcoming' | 'past' | 'cancelled';

type SortKey = 'booked-desc' | 'booked-asc' | 'checkin-asc' | 'checkin-desc';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'booked-desc', label: 'Recently booked' },
  { key: 'booked-asc',  label: 'Earliest booked' },
  { key: 'checkin-asc', label: 'Check-in: soonest' },
  { key: 'checkin-desc',label: 'Check-in: latest' },
];

function sortBookings(list: Booking[], key: SortKey): Booking[] {
  const ts = (s?: string) => (s ? new Date(s).getTime() : 0);
  const arr = [...list];
  switch (key) {
    case 'booked-desc':  return arr.sort((a, b) => ts(b.createdAt) - ts(a.createdAt));
    case 'booked-asc':   return arr.sort((a, b) => ts(a.createdAt) - ts(b.createdAt));
    case 'checkin-asc':  return arr.sort((a, b) => ts(a.checkIn) - ts(b.checkIn));
    case 'checkin-desc': return arr.sort((a, b) => ts(b.checkIn) - ts(a.checkIn));
  }
}

export default function DashboardPage() {
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [sortKey, setSortKey] = useState<SortKey>('booked-desc');
  const [cancelModal, setCancelModal] = useState<{ open: boolean; bookingId: string; ref: string }>({ open: false, bookingId: '', ref: '' });
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelInfo, setCancelInfo] = useState<{ allowed: boolean; refundPercent?: number; message: string } | null>(null);

  useEffect(() => {
    setCancelInfo(null);
    if (!cancelModal.open || !cancelModal.bookingId || !token) return;
    let stale = false;
    api.cancellationPreview(cancelModal.bookingId, token)
      .then((info) => { if (!stale) setCancelInfo(info); })
      .catch(() => { /* the general note stays; the server decides on cancel */ });
    return () => { stale = true; };
  }, [cancelModal.open, cancelModal.bookingId, token]);
  const [reviewModal, setReviewModal] = useState<{ open: boolean; bookingId: string; listingId: string }>({ open: false, bookingId: '', listingId: '' });
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewCategories, setReviewCategories] = useState<Record<string, number>>({
    cleanliness: 0, accuracy: 0, communication: 0, location: 0, checkIn: 0, value: 0,
    staff: 0, facilities: 0, comfort: 0, freeWifi: 0,
  });
  const [reviewCategoryComments, setReviewCategoryComments] = useState<Record<string, string>>({});
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewedBookings, setReviewedBookings] = useState<Set<string>>(new Set());
  // Balance payment modal (for PARTIAL_PREPAID bookings with outstanding balance)
  const [payBalanceModal, setPayBalanceModal] = useState<{ open: boolean; bookingId: string; ref: string; amountPaise: number }>({ open: false, bookingId: '', ref: '', amountPaise: 0 });
  // Guest management
  const [guestModal, setGuestModal] = useState<{ open: boolean; bookingId: string; ref: string }>({ open: false, bookingId: '', ref: '' });
  const [guestList, setGuestList] = useState<any[]>([]);
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestForm, setGuestForm] = useState({ fullName: '', email: '', phone: '', age: '', idType: '', idNumber: '', roomAssignment: '' });
  const [editingGuestId, setEditingGuestId] = useState<string | null>(null);
  const [guestSaving, setGuestSaving] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem('access_token') ?? '';
    if (!t) {
      router.push('/auth?redirect=/dashboard');
      return;
    }
    setToken(t);
    loadBookings(t);
  }, [router]);

  function loadBookings(t: string) {
    setLoading(true);
    api.getMyBookings(t)
      .then(setBookings)
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }

  async function handleCancel() {
    if (!token || !cancelModal.bookingId) return;
    setCancelling(true);
    try {
      await api.cancelBooking(cancelModal.bookingId, cancelReason || 'Cancelled by guest', token);
      setCancelModal({ open: false, bookingId: '', ref: '' });
      setCancelReason('');
      loadBookings(token);
    } catch (e: any) {
      alert(e.message || 'Failed to cancel booking');
    } finally {
      setCancelling(false);
    }
  }

  function resetReviewForm() {
    setReviewRating(5);
    setReviewComment('');
    setReviewCategories({ cleanliness: 0, accuracy: 0, communication: 0, location: 0, checkIn: 0, value: 0, staff: 0, facilities: 0, comfort: 0, freeWifi: 0 });
    setReviewCategoryComments({});
  }

  async function handleSubmitReview() {
    if (!token || !reviewModal.bookingId) return;
    setSubmittingReview(true);
    const c = reviewCategories;
    try {
      await api.createReview(
        {
          bookingId: reviewModal.bookingId,
          rating: reviewRating,
          comment: reviewComment.trim() || undefined,
          ratingCleanliness: c.cleanliness || undefined,
          ratingAccuracy: c.accuracy || undefined,
          ratingCommunication: c.communication || undefined,
          ratingLocation: c.location || undefined,
          ratingCheckIn: c.checkIn || undefined,
          ratingValue: c.value || undefined,
          ratingStaff: c.staff || undefined,
          ratingFacilities: c.facilities || undefined,
          ratingComfort: c.comfort || undefined,
          ratingFreeWifi: c.freeWifi || undefined,
          categoryComments: Object.values(reviewCategoryComments).some(v => v.trim())
            ? JSON.stringify(reviewCategoryComments)
            : undefined,
        },
        token
      );
      setReviewedBookings((prev) => new Set(prev).add(reviewModal.bookingId));
      setReviewModal({ open: false, bookingId: '', listingId: '' });
      resetReviewForm();
    } catch (e: any) {
      alert(e.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  }

  // ── Guest management functions ──
  useEffect(() => {
    if (guestModal.open && guestModal.bookingId) loadGuests(guestModal.bookingId);
  }, [guestModal.open, guestModal.bookingId]);

  async function loadGuests(bookingId: string) {
    if (!token) return;
    setGuestLoading(true);
    try {
      const guests = await api.getBookingGuests(bookingId, token);
      setGuestList(guests);
    } catch { setGuestList([]); }
    finally { setGuestLoading(false); }
  }

  async function handleSaveGuest() {
    if (!token || !guestModal.bookingId || !guestForm.fullName.trim()) return;
    setGuestSaving(true);
    try {
      const payload = {
        fullName: guestForm.fullName.trim(),
        email: guestForm.email.trim() || undefined,
        phone: guestForm.phone.trim() || undefined,
        age: guestForm.age ? Number(guestForm.age) : undefined,
        idType: guestForm.idType || undefined,
        idNumber: guestForm.idNumber.trim() || undefined,
        roomAssignment: guestForm.roomAssignment || undefined,
      };
      if (editingGuestId) {
        await api.updateBookingGuest(guestModal.bookingId, editingGuestId, payload, token);
      } else {
        await api.addBookingGuest(guestModal.bookingId, payload, token);
      }
      setGuestForm({ fullName: '', email: '', phone: '', age: '', idType: '', idNumber: '', roomAssignment: '' });
      setEditingGuestId(null);
      loadGuests(guestModal.bookingId);
    } catch (e: any) {
      alert(e.message || 'Failed to save guest');
    } finally { setGuestSaving(false); }
  }

  async function handleRemoveGuest(guestId: string) {
    if (!token || !guestModal.bookingId) return;
    try {
      await api.removeBookingGuest(guestModal.bookingId, guestId, token);
      loadGuests(guestModal.bookingId);
    } catch (e: any) {
      alert(e.message || 'Failed to remove guest');
    }
  }

  function openGuestEdit(guest: any) {
    setEditingGuestId(guest.id);
    setGuestForm({
      fullName: guest.fullName || '',
      email: guest.email || '',
      phone: guest.phone || '',
      age: guest.age ? String(guest.age) : '',
      idType: guest.idType || '',
      idNumber: guest.idNumber || '',
      roomAssignment: guest.roomAssignment || '',
    });
  }

  // Filter bookings by tab
  const upcoming = bookings.filter((b) => ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'].includes(b.status));
  const past = bookings.filter((b) => ['COMPLETED', 'NO_SHOW'].includes(b.status));
  const cancelled = bookings.filter((b) => b.status === 'CANCELLED');

  const tabBookings = activeTab === 'upcoming' ? upcoming : activeTab === 'past' ? past : cancelled;
  const filtered = sortBookings(tabBookings, sortKey);

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'upcoming', label: 'Upcoming', count: upcoming.length },
    { key: 'past', label: 'Past', count: past.length },
    { key: 'cancelled', label: 'Cancelled', count: cancelled.length },
  ];

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-gray-400">
        <div className="text-4xl mb-4 animate-spin">&#x23F3;</div>
        <p>Loading your bookings...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Blue header — Booking.com style */}
      <div className="bg-[#003B95] text-white">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <h1 className="text-2xl font-bold">My Trips</h1>
          <p className="text-sm text-white/70 mt-1">Manage your bookings and travel plans</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8">

      {/* Quick links */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
        {[
          { href: '/messages', icon: '💬', label: 'Messages', color: 'bg-amber-50 hover:bg-amber-100' },
          { href: '/dashboard/miles', icon: '🎖️', label: 'Miles Balance', color: 'bg-orange-50 hover:bg-orange-100' },
          { href: '/experiences', icon: '🎭', label: 'Experiences', color: 'bg-pink-50 hover:bg-pink-100' },
          { href: '/nomad', icon: '🌍', label: 'Nomad Network', color: 'bg-blue-50 hover:bg-blue-100' },
          { href: '/medical', icon: '🏥', label: 'Medical Stays', color: 'bg-green-50 hover:bg-green-100' },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-2xl p-4 text-center transition ${item.color}`}
          >
            <span className="text-2xl block mb-1">{item.icon}</span>
            <span className="text-sm font-medium text-gray-700">{item.label}</span>
          </Link>
        ))}
      </div>

      {/* Tabs + sort */}
      <div className="flex items-center justify-between gap-3 mb-6 border-b">
        <div className="flex gap-1 -mb-px">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
                activeTab === tab.key
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
                  activeTab === tab.key ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-500'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 pb-1.5 shrink-0">
          <label htmlFor="sort" className="text-xs text-gray-500 hidden sm:inline">Sort by</label>
          <select
            id="sort"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="border rounded-lg px-2.5 py-1.5 text-xs sm:text-sm outline-none focus:border-orange-500 bg-white text-gray-700"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.key} value={o.key}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Bookings list */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">
            {activeTab === 'upcoming' ? '🗺️' : activeTab === 'past' ? '📋' : '🚫'}
          </p>
          <p className="text-sm font-medium">
            {activeTab === 'upcoming'
              ? 'No upcoming trips'
              : activeTab === 'past'
              ? 'No past trips yet'
              : 'No cancelled bookings'}
          </p>
          {activeTab === 'upcoming' && (
            <Link
              href="/search"
              className="inline-block mt-4 bg-orange-500 text-white px-6 py-2 rounded-xl font-semibold hover:bg-orange-600 text-sm"
            >
              Explore stays
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => {
            const s = booking.status === 'PENDING_PAYMENT' && booking.paymentMode === 'PAY_AT_PROPERTY'
              ? { label: 'Waiting for host', color: 'bg-yellow-100 text-yellow-700' }
              : STATUS_LABEL[booking.status] ?? { label: booking.status, color: 'bg-gray-100 text-gray-600' };
            const canCancel = booking.status === 'PENDING_PAYMENT'
              || (booking.status === 'CONFIRMED' && new Date(booking.checkIn) > new Date());

            const TYPE_ICONS: Record<string, string> = {
              HOME: '🏠', APARTMENT: '🏢', VILLA: '🏡', PG: '🛏️', COLIVING: '🏘️',
              HOTEL: '🏨', BUDGET_HOTEL: '🏨', HOSTEL_DORM: '🛌', FARMHOUSE: '🌾',
              COMMERCIAL: '🏗️', COTTAGE: '🛖', HOUSEBOAT: '⛵',
            };
            const typeIcon = TYPE_ICONS[booking.listingType || ''] || '🏠';
            const typeLabel = booking.listingType?.replace(/_/g, ' ') || 'Stay';
            const unitLabel = booking.pricingUnit === 'MONTH' ? 'month' : booking.pricingUnit === 'HOUR' ? 'hour' : 'night';
            const checkInDate = booking.checkIn?.split('T')[0];
            const checkOutDate = booking.checkOut?.split('T')[0];
            const checkInFormatted = checkInDate ? new Date(checkInDate + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
            const checkOutFormatted = checkOutDate ? new Date(checkOutDate + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
            const bookedOnFormatted = booking.createdAt
              ? new Date(booking.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : '';

            return (
              <div key={booking.id} className="border rounded-2xl overflow-hidden hover:shadow-md transition bg-white">
                {/* Photo + overlay */}
                <div className="flex">
                  <div className="relative w-40 sm:w-52 shrink-0">
                    {booking.listingPhotoUrl ? (
                      <img src={booking.listingPhotoUrl.startsWith('http') ? booking.listingPhotoUrl : `${process.env.NEXT_PUBLIC_API_URL || ''}${booking.listingPhotoUrl}`}
                        alt={booking.listingTitle || ''} className="w-full h-full object-cover min-h-[140px]" />
                    ) : (
                      <div className="w-full h-full min-h-[140px] bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center">
                        <span className="text-4xl">{typeIcon}</span>
                      </div>
                    )}
                    <span className={`absolute top-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm ${s.color}`}>
                      {s.label}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                    {/* Top section */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-1.5 mb-0.5">
                            <span className="text-sm">{typeIcon}</span>
                            <span className="text-[10px] text-gray-400 uppercase font-medium tracking-wide">{typeLabel}</span>
                            <span className="text-[10px] text-gray-300">|</span>
                            <span className="text-[10px] font-mono text-gray-400">{booking.bookingRef}</span>
                            {bookedOnFormatted && (
                              <>
                                <span className="text-[10px] text-gray-300">|</span>
                                <span className="text-[10px] text-gray-400">Booked {bookedOnFormatted}</span>
                              </>
                            )}
                          </div>
                          <Link href={`/listings/${booking.listingId}`}
                            className="font-semibold text-gray-900 hover:text-orange-500 transition text-sm line-clamp-1">
                            {booking.listingTitle || 'View listing'}
                          </Link>
                          {(booking.listingCity || booking.listingAddress) && (
                            <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">
                              {booking.listingAddress ? booking.listingAddress + ', ' : ''}{booking.listingCity || ''}
                            </p>
                          )}
                          {booking.hostName && (
                            <p className="text-xs text-gray-400">Hosted by {booking.hostName}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-base font-bold text-gray-900">{formatPaise(booking.totalAmountPaise)}</p>
                          <p className="text-[10px] text-gray-400">{booking.nights} {unitLabel}{booking.nights > 1 ? 's' : ''}</p>
                        </div>
                      </div>
                    </div>

                    {/* Date/guest row */}
                    <div className="flex items-center gap-3 mt-2 text-xs">
                      <div className="flex items-center gap-1 bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-400">📅</span>
                        <span className="font-medium text-gray-700">{checkInFormatted}</span>
                        <span className="text-gray-300">→</span>
                        <span className="font-medium text-gray-700">{checkOutFormatted}</span>
                      </div>
                      <div className="flex items-center gap-1 bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-400">👤</span>
                        <span className="font-medium text-gray-700">{booking.guestsCount} guest{booking.guestsCount > 1 ? 's' : ''}</span>
                      </div>
                      {booking.roomsCount && booking.roomsCount > 1 && (
                        <div className="flex items-center gap-1 bg-gray-50 rounded-lg px-2.5 py-1.5">
                          <span className="text-gray-400">🚪</span>
                          <span className="font-medium text-gray-700">{booking.roomsCount} room{booking.roomsCount > 1 ? 's' : ''}</span>
                        </div>
                      )}
                      {booking.roomTypeName && (
                        <span className="text-[10px] bg-orange-50 text-orange-600 px-2 py-1 rounded-full">{booking.roomTypeName}</span>
                      )}
                    </div>

                    {/* Room selections */}
                    {booking.roomSelections && booking.roomSelections.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {booking.roomSelections.map((rs: any) => (
                          <span key={rs.id} className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">
                            {rs.count}x {rs.roomTypeName} @ {formatPaise(rs.pricePerUnitPaise)}/{unitLabel}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Cancellation reason */}
                    {booking.status === 'CANCELLED' && booking.cancellationReason && (
                      <div className="mt-2 bg-red-50 rounded-lg px-2.5 py-1.5 text-[10px] text-red-600 line-clamp-1">
                        {booking.cancellationReason}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2 mt-3">
                      {booking.status === 'PENDING_PAYMENT' && booking.paymentMode !== 'PAY_AT_PROPERTY' && (
                        <Link href={`/book/${booking.listingId}?checkIn=${checkInDate}&checkOut=${checkOutDate}&guests=${booking.guestsCount}&bookingId=${booking.id}`}
                          className="text-xs px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition">
                          Complete Payment
                        </Link>
                      )}
                      {booking.status === 'CONFIRMED'
                        && booking.paymentMode === 'PARTIAL_PREPAID'
                        && (booking.dueAtPropertyPaise ?? 0) > 0 && (
                        <button onClick={() => setPayBalanceModal({ open: true, bookingId: booking.id, ref: booking.bookingRef, amountPaise: booking.dueAtPropertyPaise ?? 0 })}
                          className="text-xs px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition">
                          Pay balance {formatPaise(booking.dueAtPropertyPaise ?? 0)}
                        </button>
                      )}
                      {(() => {
                        const isReviewed = booking.hasReview || reviewedBookings.has(booking.id);
                        const isReviewable = booking.status === 'COMPLETED' || booking.status === 'CONFIRMED';
                        const co = booking.checkOut ? new Date(booking.checkOut) : null;
                        const daysSince = co ? Math.floor((Date.now() - co.getTime()) / 86400000) : 0;
                        const expired = daysSince > 30;

                        if (isReviewed) return (
                          <span className="text-xs px-3 py-1.5 rounded-lg bg-green-50 text-green-600 font-medium flex items-center gap-1">
                            {booking.reviewRating ? <span className="text-yellow-500">{'★'.repeat(booking.reviewRating)}</span> : null}
                            Reviewed
                          </span>
                        );
                        if (isReviewable && expired) return (
                          <span className="text-xs px-3 py-1.5 rounded-lg bg-gray-50 text-gray-400">Review expired</span>
                        );
                        if (isReviewable && !expired) return (
                          <button onClick={() => setReviewModal({ open: true, bookingId: booking.id, listingId: booking.listingId })}
                            className="text-xs px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 font-medium transition">
                            Write Review
                          </button>
                        );
                        return null;
                      })()}
                      {canCancel && (
                        <button onClick={() => setCancelModal({ open: true, bookingId: booking.id, ref: booking.bookingRef })}
                          className="text-xs px-3 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 font-medium transition">
                          Cancel
                        </button>
                      )}
                      {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
                        <button onClick={() => setGuestModal({ open: true, bookingId: booking.id, ref: booking.bookingRef })}
                          className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition">
                          Guests
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pay Balance Modal */}
      {payBalanceModal.open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setPayBalanceModal({ open: false, bookingId: '', ref: '', amountPaise: 0 })}>
          <div className="bg-white rounded-2xl max-w-sm w-full p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1">Pay remaining balance</h3>
            <p className="text-sm text-gray-500 mb-4">Booking {payBalanceModal.ref}</p>
            <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 mb-5 text-center">
              <p className="text-xs text-orange-700 font-semibold uppercase tracking-wider">Balance due</p>
              <p className="text-2xl font-bold text-orange-700 mt-1">{formatPaise(payBalanceModal.amountPaise)}</p>
            </div>
            <RazorpayButton
              bookingId={payBalanceModal.bookingId}
              amountPaise={payBalanceModal.amountPaise}
              token={token}
              description={`Balance for ${payBalanceModal.ref}`}
              onSuccess={() => {
                setPayBalanceModal({ open: false, bookingId: '', ref: '', amountPaise: 0 });
                // Brief delay so the payment.captured Kafka event has a chance to flow
                // through payment-service → booking-service before we refetch.
                setTimeout(() => loadBookings(token), 1500);
              }}
            />
            <button onClick={() => setPayBalanceModal({ open: false, bookingId: '', ref: '', amountPaise: 0 })}
              className="w-full text-sm text-gray-500 hover:text-gray-700 mt-3 py-2">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewModal.open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => !submittingReview && setReviewModal({ open: false, bookingId: '', listingId: '' })}>
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1">How was your stay?</h3>
            <p className="text-sm text-gray-500 mb-5">Rate each aspect of your experience</p>

            {/* Overall rating */}
            <div className="mb-5">
              <label className="block text-sm font-semibold text-gray-800 mb-2">Overall rating</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className={`text-3xl transition ${star <= reviewRating ? 'text-yellow-400' : 'text-gray-200'} hover:scale-110`}
                  >
                    &#9733;
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {reviewRating === 5 ? 'Exceptional' : reviewRating === 4 ? 'Very Good' : reviewRating === 3 ? 'Average' : reviewRating === 2 ? 'Below Average' : 'Poor'}
              </p>
            </div>

            {/* Category ratings */}
            <div className="mb-5 space-y-3">
              <label className="block text-sm font-semibold text-gray-800">Rate by category</label>
              {([
                { key: 'cleanliness', label: 'Cleanliness', desc: 'How clean was the property?' },
                { key: 'accuracy', label: 'Accuracy', desc: 'Was it as described in the listing?' },
                { key: 'communication', label: 'Communication', desc: 'How was the host communication?' },
                { key: 'location', label: 'Location', desc: 'How was the location?' },
                { key: 'checkIn', label: 'Check-in', desc: 'Was check-in smooth?' },
                { key: 'value', label: 'Value', desc: 'Was it worth the price?' },
                { key: 'staff', label: 'Staff', desc: 'How helpful was the staff?' },
                { key: 'facilities', label: 'Facilities', desc: 'Were facilities well maintained?' },
                { key: 'comfort', label: 'Comfort', desc: 'How comfortable was your stay?' },
                { key: 'freeWifi', label: 'Free WiFi', desc: 'How was the internet?' },
              ] as const).map(({ key, label, desc }) => (
                <div key={key} className="py-2 border-b border-gray-100 last:border-0">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-700">{label}</p>
                      <p className="text-xs text-gray-400">{desc}</p>
                    </div>
                    <div className="flex gap-1 shrink-0 ml-3">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewCategories(prev => ({ ...prev, [key]: prev[key] === star ? 0 : star }))}
                          className={`text-xl transition ${star <= (reviewCategories[key] || 0) ? 'text-yellow-400' : 'text-gray-200'} hover:scale-110`}
                        >
                          &#9733;
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Category comment — shows when rated */}
                  {(reviewCategories[key] || 0) > 0 && (
                    <input
                      type="text"
                      value={reviewCategoryComments[key] || ''}
                      onChange={(e) => setReviewCategoryComments(prev => ({ ...prev, [key]: e.target.value }))}
                      placeholder={`What about ${label.toLowerCase()}? (optional)`}
                      className="mt-1.5 w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 bg-gray-50"
                    />
                  )}
                </div>
              ))}
              <p className="text-xs text-gray-400">Tap stars to rate, add optional comments per category</p>
            </div>

            {/* Comment */}
            <div className="mb-5">
              <label className="block text-sm font-semibold text-gray-800 mb-1">Your review</label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 resize-none"
                placeholder="Tell others about your stay — what did you like? What could be improved?"
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setReviewModal({ open: false, bookingId: '', listingId: '' }); resetReviewForm(); }}
                disabled={submittingReview}
                className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitReview}
                disabled={submittingReview}
                className="flex-1 px-4 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-medium hover:bg-orange-600 transition disabled:opacity-50"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelModal.open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => !cancelling && setCancelModal({ open: false, bookingId: '', ref: '' })}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1">Cancel Booking</h3>
            <p className="text-sm text-gray-500 mb-4">
              Are you sure you want to cancel booking <span className="font-mono font-semibold">{cancelModal.ref}</span>?
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason for cancellation</label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 mb-2"
              >
                <option value="">Select a reason</option>
                <option value="Change of plans">Change of plans</option>
                <option value="Found a better deal">Found a better deal</option>
                <option value="Travel dates changed">Travel dates changed</option>
                <option value="Personal reasons">Personal reasons</option>
                <option value="Duplicate booking">Duplicate booking</option>
                <option value="Other">Other</option>
              </select>
              {cancelReason === 'Other' && (
                <textarea
                  placeholder="Please specify..."
                  rows={2}
                  className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 resize-none"
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              )}
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-3 py-2 text-xs text-yellow-700 mb-4">
              {!cancelInfo ? (
                <>Refunds follow the property&apos;s cancellation policy. Nothing is refunded once the check-in time has passed.</>
              ) : !cancelInfo.allowed ? (
                <>{cancelInfo.message}</>
              ) : (
                <>
                  If you paid online, <strong>{cancelInfo.refundPercent}% of it is refunded</strong> ({cancelInfo.message}),
                  plus any security deposit you paid. Banks usually show it within 5-7 working days.
                </>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setCancelModal({ open: false, bookingId: '', ref: '' }); setCancelReason(''); }}
                disabled={cancelling}
                className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
              >
                Keep Booking
              </button>
              <button
                onClick={handleCancel}
                disabled={cancelling || !cancelReason || cancelInfo?.allowed === false}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Yes, Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Management Modal */}
      {guestModal.open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => { setGuestModal({ open: false, bookingId: '', ref: '' }); setEditingGuestId(null); setGuestForm({ fullName: '', email: '', phone: '', age: '', idType: '', idNumber: '', roomAssignment: '' }); }}>
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold">Manage Guests</h3>
                <p className="text-xs text-gray-400">Booking {guestModal.ref}</p>
              </div>
              <button onClick={() => { setGuestModal({ open: false, bookingId: '', ref: '' }); setEditingGuestId(null); }}
                className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
            </div>

            {/* Current guests */}
            {guestLoading ? (
              <p className="text-sm text-gray-400 py-4 text-center">Loading guests...</p>
            ) : guestList.length === 0 ? (
              <p className="text-sm text-gray-400 py-4 text-center">No guests added yet</p>
            ) : (
              <div className="space-y-2 mb-4">
                {guestList.map((g: any) => (
                  <div key={g.id} className={`flex items-center justify-between p-3 rounded-xl ${g.isPrimary ? 'bg-orange-50 border border-orange-200' : 'bg-gray-50 border border-gray-200'}`}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800">
                        {g.isPrimary && <span className="text-orange-500 mr-1">●</span>}
                        {g.fullName}
                      </p>
                      <div className="flex flex-wrap gap-2 text-xs text-gray-400 mt-0.5">
                        {g.email && <span>{g.email}</span>}
                        {g.phone && <span>{g.phone}</span>}
                        {g.age && <span>Age {g.age}</span>}
                        {g.roomAssignment && <span className="text-blue-500">{g.roomAssignment}</span>}
                        {g.idType && <span>{g.idType}: {g.idNumber}</span>}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0 ml-2">
                      <button onClick={() => openGuestEdit(g)}
                        className="text-xs text-orange-600 hover:text-orange-700 px-2 py-1">Edit</button>
                      <button onClick={() => handleRemoveGuest(g.id)}
                        className="text-xs text-red-500 hover:text-red-600 px-2 py-1">Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add/Edit guest form */}
            <div className="border-t pt-4">
              <p className="text-sm font-semibold text-gray-700 mb-2">
                {editingGuestId ? 'Edit Guest' : 'Add New Guest'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Full name *" value={guestForm.fullName}
                  onChange={e => setGuestForm(f => ({ ...f, fullName: e.target.value }))}
                  className="col-span-2 border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400" />
                <input type="email" placeholder="Email" value={guestForm.email}
                  onChange={e => setGuestForm(f => ({ ...f, email: e.target.value }))}
                  className="border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400" />
                <PhoneInput value={guestForm.phone} onChange={(v) => setGuestForm(f => ({ ...f, phone: v }))} required={false} />
                <input type="number" placeholder="Age" min="0" max="120" value={guestForm.age}
                  onChange={e => setGuestForm(f => ({ ...f, age: e.target.value }))}
                  className="border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400" />
                <input type="text" placeholder="Room assignment" value={guestForm.roomAssignment}
                  onChange={e => setGuestForm(f => ({ ...f, roomAssignment: e.target.value }))}
                  className="border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400" />
                <select value={guestForm.idType}
                  onChange={e => setGuestForm(f => ({ ...f, idType: e.target.value }))}
                  className="border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400 bg-white">
                  <option value="">ID type (optional)</option>
                  <option value="AADHAAR">Aadhaar</option>
                  <option value="PASSPORT">Passport</option>
                  <option value="DRIVING_LICENSE">Driving License</option>
                  <option value="VOTER_ID">Voter ID</option>
                  <option value="PAN">PAN Card</option>
                </select>
                <input type="text" placeholder="ID number" value={guestForm.idNumber}
                  onChange={e => setGuestForm(f => ({ ...f, idNumber: e.target.value }))}
                  className="border rounded-lg px-3 py-1.5 text-sm outline-none focus:border-orange-400" />
              </div>
              <div className="flex gap-2 mt-3">
                {editingGuestId && (
                  <button onClick={() => { setEditingGuestId(null); setGuestForm({ fullName: '', email: '', phone: '', age: '', idType: '', idNumber: '', roomAssignment: '' }); }}
                    className="flex-1 text-sm font-medium text-gray-600 border rounded-lg py-2 hover:bg-gray-50 transition">
                    Cancel Edit
                  </button>
                )}
                <button onClick={handleSaveGuest} disabled={guestSaving || !guestForm.fullName.trim()}
                  className="flex-1 text-sm font-medium bg-orange-500 text-white rounded-lg py-2 hover:bg-orange-600 transition disabled:opacity-50">
                  {guestSaving ? 'Saving...' : editingGuestId ? 'Update Guest' : 'Add Guest'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
