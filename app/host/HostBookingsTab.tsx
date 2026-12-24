'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';
import { exportToCsv, formatPaiseForCsv } from '@/lib/csv-export';
import DateRangePicker from '@/components/DateRangePicker';
import type { Booking, Listing } from '@/types';

const STATUS_BADGE: Record<string, { bg: string; label: string }> = {
  PENDING_PAYMENT: { bg: 'bg-yellow-100 text-yellow-700', label: 'Pending Payment' },
  CONFIRMED:       { bg: 'bg-blue-100 text-blue-700', label: 'Confirmed' },
  CHECKED_IN:      { bg: 'bg-purple-100 text-purple-700', label: 'Checked In' },
  COMPLETED:       { bg: 'bg-green-100 text-green-700', label: 'Completed' },
  CANCELLED:       { bg: 'bg-red-100 text-red-600', label: 'Cancelled' },
  NO_SHOW:         { bg: 'bg-gray-100 text-gray-600', label: 'No Show' },
};

const FILTERS = [
  { label: 'All', value: '' },
  { label: 'Upcoming', value: 'CONFIRMED' },
  { label: 'Checked In', value: 'CHECKED_IN' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Pending', value: 'PENDING_PAYMENT' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short',
  });
}

function fmtDateFull(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function daysBetween(a: string, b: string) {
  return Math.max(1, Math.ceil((new Date(b).getTime() - new Date(a).getTime()) / 86400000));
}

function getToken() {
  return typeof window !== 'undefined' ? (localStorage.getItem('access_token') ?? '') : '';
}

export default function HostBookingsTab({ token: initialToken }: { token: string }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [listings, setListings] = useState<Record<string, Listing>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [balanceLinkModal, setBalanceLinkModal] = useState<{
    open: boolean; booking: Booking | null; balancePaise: number;
    shortUrl: string; generating: boolean; error: string;
  }>({ open: false, booking: null, balancePaise: 0, shortUrl: '', generating: false, error: '' });
  const [copyTooltip, setCopyTooltip] = useState(false);

  // Enhanced filter state
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [listingFilter, setListingFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'checkIn' | 'createdAt' | 'amount'>('checkIn');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Always read fresh token — auto-refresh may have updated localStorage
  const token = getToken() || initialToken;

  useEffect(() => {
    const t = getToken() || initialToken;
    Promise.all([
      api.getHostBookings(t),
      api.getMyListings(t),
    ]).then(([bks, lsts]) => {
      setBookings(bks);
      const map: Record<string, Listing> = {};
      lsts.forEach((l: Listing) => { map[l.id] = l; });
      setListings(map);
    }).catch(() => {
      setBookings([]);
    }).finally(() => setLoading(false));
  }, [token]);

  // Scope = bookings matching listing + date + search, BUT not the status filter.
  // Status pills count over this scope so switching listing changes their numbers.
  const bookingsInScope = bookings
    .filter(b => !listingFilter || b.listingId === listingFilter)
    .filter(b => {
      if (!dateFrom || !dateTo) return true;
      const checkIn = b.checkIn.split('T')[0];
      return checkIn >= dateFrom && checkIn <= dateTo;
    })
    .filter(b => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (b.guestFirstName?.toLowerCase().includes(q)) ||
             (b.guestLastName?.toLowerCase().includes(q)) ||
             (b.bookingRef?.toLowerCase().includes(q));
    });

  // Final visible list applies the status filter on top of scope.
  const filtered = bookingsInScope
    .filter(b => !filter || b.status === filter)
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'checkIn') return dir * (new Date(a.checkIn).getTime() - new Date(b.checkIn).getTime());
      if (sortBy === 'createdAt') return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      return dir * ((a.totalAmountPaise || 0) - (b.totalAmountPaise || 0));
    });

  // Stats
  const totalEarnings = bookings
    .filter(b => ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.status))
    .reduce((sum, b) => sum + (b.hostEarningsPaise ?? b.hostPayoutPaise ?? b.baseAmountPaise), 0);
  const activeCount = bookings.filter(b => ['CONFIRMED', 'CHECKED_IN'].includes(b.status)).length;
  const completedCount = bookings.filter(b => b.status === 'COMPLETED').length;

  const hasActiveFilters = !!(listingFilter || dateFrom || searchQuery || filter);

  function clearAllFilters() {
    setFilter('');
    setListingFilter('');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  }

  function replaceBooking(updated: Booking) {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }

  async function handleAction(id: string, action: () => Promise<Booking>) {
    setActionLoading(id);
    try {
      const updated = await action();
      replaceBooking(updated);
    } catch (e: any) {
      alert(e.message || 'Action failed');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancel() {
    if (!cancelTarget || !cancelReason.trim()) return;
    setActionLoading(cancelTarget);
    try {
      const updated = await api.cancelBooking(cancelTarget, cancelReason.trim(), token);
      replaceBooking(updated);
      setCancelTarget(null);
      setCancelReason('');
    } catch (e: any) {
      alert(e.message || 'Cancellation failed');
    } finally {
      setActionLoading(null);
    }
  }

  function handleExportCsv() {
    const headers = ['Booking Ref', 'Guest', 'Listing', 'Check-in', 'Check-out', 'Nights', 'Guests', 'Status', 'Total (Rs)', 'Platform Fee (Rs)', 'Your Earnings (Rs)'];
    const rows = filtered.map(b => [
      b.bookingRef || '',
      `${b.guestFirstName} ${b.guestLastName}`,
      listings[b.listingId]?.title || b.listingId,
      b.checkIn?.split('T')[0] || '',
      b.checkOut?.split('T')[0] || '',
      String(b.nights || daysBetween(b.checkIn, b.checkOut)),
      String(b.guestsCount),
      b.status,
      formatPaiseForCsv(b.totalAmountPaise),
      formatPaiseForCsv(b.platformFeePaise ?? 0),
      formatPaiseForCsv(b.hostEarningsPaise ?? b.hostPayoutPaise ?? b.baseAmountPaise),
    ]);
    exportToCsv(`safar-bookings-${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  }

  if (loading) {
    return (
      <div className="text-center py-20 text-gray-400">
        <div className="text-4xl mb-4 animate-spin">&#8987;</div>
        <p>Loading bookings...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Earnings summary bar */}
      {bookings.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
            <p className="text-xs text-green-600 font-semibold uppercase">Total Earnings</p>
            <p className="text-xl font-bold text-green-700 mt-1">{formatPaise(totalEarnings)}</p>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
            <p className="text-xs text-blue-600 font-semibold uppercase">Active</p>
            <p className="text-xl font-bold text-blue-700 mt-1">{activeCount}</p>
          </div>
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold uppercase">Completed</p>
            <p className="text-xl font-bold text-gray-700 mt-1">{completedCount}</p>
          </div>
        </div>
      )}

      {/* Enhanced Filter Bar */}
      <div className="bg-gray-50 rounded-xl p-4 mb-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          {/* Listing filter */}
          <select value={listingFilter} onChange={(e) => setListingFilter(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm bg-white min-w-[180px]">
            <option value="">All properties</option>
            {Object.values(listings).map(l => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>

          {/* Date range */}
          <DateRangePicker from={dateFrom} to={dateTo} onChange={(f, t) => { setDateFrom(f); setDateTo(t); }} />

          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <input type="text" placeholder="Search guest name or booking ref..."
              value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm pl-8" />
            <svg className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          {/* Sort */}
          <select value={`${sortBy}-${sortDir}`}
            onChange={(e) => { const [s, d] = e.target.value.split('-'); setSortBy(s as any); setSortDir(d as any); }}
            className="border rounded-lg px-3 py-2 text-sm bg-white">
            <option value="checkIn-desc">Check-in (newest)</option>
            <option value="checkIn-asc">Check-in (oldest)</option>
            <option value="createdAt-desc">Booked (newest)</option>
            <option value="createdAt-asc">Booked (oldest)</option>
            <option value="amount-desc">Amount (highest)</option>
            <option value="amount-asc">Amount (lowest)</option>
          </select>

          {/* Export */}
          <button onClick={handleExportCsv}
            className="border rounded-lg px-4 py-2 text-sm font-medium bg-white hover:bg-gray-50 flex items-center gap-1.5 transition">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export CSV
          </button>
        </div>

        {/* Active filters summary */}
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span>Showing {filtered.length} of {bookings.length} bookings</span>
          {hasActiveFilters && (
            <button onClick={clearAllFilters}
              className="text-orange-600 hover:text-orange-700 font-medium">
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => {
          const count = f.value
            ? bookingsInScope.filter(b => b.status === f.value).length
            : bookingsInScope.length;
          return (
            <button key={f.value} onClick={() => setFilter(f.value)}
              className={`text-sm px-3 py-1.5 rounded-full font-medium transition flex items-center gap-1.5 ${
                filter === f.value
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}>
              {f.label}
              <span className={`text-xs ${filter === f.value ? 'text-orange-200' : 'text-gray-400'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-5xl mb-4">&#128203;</p>
          <p className="text-lg font-medium">No bookings yet</p>
          <p className="text-sm mt-1">
            {hasActiveFilters ? 'No bookings match this filter' : 'Bookings from guests will appear here'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const status = b.status === 'PENDING_PAYMENT' && b.paymentMode === 'PAY_AT_PROPERTY'
              ? { bg: 'bg-orange-100 text-orange-700', label: 'Cash request' }
              : STATUS_BADGE[b.status] ?? { bg: 'bg-gray-100 text-gray-600', label: b.status };
            const listing = listings[b.listingId];
            const nights = b.nights || daysBetween(b.checkIn, b.checkOut);
            const bPricingUnit = b.pricingUnit || listing?.pricingUnit || 'NIGHT';
            const bIsMonthly = bPricingUnit === 'MONTH';
            const bIsHourly = bPricingUnit === 'HOUR';
            const bFullMonths = bIsMonthly ? Math.floor(nights / 30) : 0;
            const bRemainingDays = bIsMonthly ? nights % 30 : 0;
            const durationLabel = bIsMonthly
              ? `${Math.max(1, bFullMonths)} month${bFullMonths > 1 ? 's' : ''}${bRemainingDays > 0 ? ` ${bRemainingDays} day${bRemainingDays !== 1 ? 's' : ''}` : ''}`
              : bIsHourly
                ? `${nights} hour${nights > 1 ? 's' : ''}`
                : `${nights} night${nights > 1 ? 's' : ''}`;
            const perUnitPaise = bIsMonthly
              ? (bFullMonths > 0 ? Math.round(b.baseAmountPaise / (bFullMonths + bRemainingDays / 30)) : b.baseAmountPaise)
              : nights > 0 ? Math.round(b.baseAmountPaise / nights) : b.baseAmountPaise;
            const perNightPaise = nights > 0 ? Math.round(b.baseAmountPaise / nights) : b.baseAmountPaise;
            const hostPayout = b.hostEarningsPaise ?? b.hostPayoutPaise ?? b.baseAmountPaise;
            const effectiveRate = b.hostPayoutPaise && b.totalAmountPaise > 0
              ? Math.round((1 - b.hostPayoutPaise / b.totalAmountPaise) * 100)
              : null;
            const isExpanded = expandedId === b.id;

            return (
              <div key={b.id} className="border rounded-2xl bg-white shadow-sm overflow-hidden">
                {/* Top section: listing + guest + status */}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex-1 min-w-0">
                      {/* Property name */}
                      <Link href={`/listings/${b.listingId}`}
                        className="text-sm font-semibold text-orange-600 hover:underline truncate block">
                        {listing?.title || b.listingTitle || 'Unknown Property'}
                      </Link>
                      {/* Room type (multi-selection aware) */}
                      {b.roomSelections && b.roomSelections.length > 0 ? (
                        <p className="text-xs text-gray-500 mt-0.5">
                          {b.roomSelections
                            .map(s => `${s.roomTypeName}${s.count > 1 ? ` x${s.count}` : ''}`)
                            .join(', ')}
                        </p>
                      ) : b.roomTypeName ? (
                        <p className="text-xs text-gray-500 mt-0.5">{b.roomTypeName}{b.roomsCount && b.roomsCount > 1 ? ` x${b.roomsCount}` : ''}</p>
                      ) : null}
                      {/* Booking ref + creation date */}
                      <p className="text-xs font-mono text-gray-400 mt-0.5">
                        #{b.bookingRef} &middot; Booked {fmtDateFull(b.createdAt)}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${status.bg}`}>
                      {status.label}
                    </span>
                  </div>

                  {/* Guest info */}
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center text-sm font-bold flex-shrink-0">
                      {(b.guestFirstName?.[0] ?? '?').toUpperCase()}{(b.guestLastName?.[0] ?? '').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 text-sm">
                        {b.guestFirstName} {b.guestLastName}
                      </p>
                      <div className="flex flex-wrap gap-x-3 text-xs text-gray-400">
                        {b.guestPhone && <span>{b.guestPhone}</span>}
                        {b.guestEmail && <span>{b.guestEmail}</span>}
                        {!b.guestPhone && !b.guestEmail && b.status === 'PENDING_PAYMENT' && (
                          <span>🔒 Guest&apos;s contact opens when the booking is confirmed.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stay details grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div className="bg-gray-50 rounded-lg p-2.5">
                      <p className="text-xs text-gray-400 mb-0.5">Check-in</p>
                      <p className="font-semibold text-gray-800">{fmtDate(b.checkIn)}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2.5">
                      <p className="text-xs text-gray-400 mb-0.5">Check-out</p>
                      <p className="font-semibold text-gray-800">{fmtDate(b.checkOut)}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2.5">
                      <p className="text-xs text-gray-400 mb-0.5">Duration</p>
                      <p className="font-semibold text-gray-800">{durationLabel}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2.5">
                      <p className="text-xs text-gray-400 mb-0.5">Guests</p>
                      <p className="font-semibold text-gray-800">{b.guestsCount} guest{b.guestsCount > 1 ? 's' : ''}</p>
                    </div>
                  </div>

                  {/* Price summary — always visible */}
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-400">Your earnings</p>
                      <p className="text-xl font-bold text-gray-900">{formatPaise(hostPayout)}</p>
                    </div>
                    <button type="button" onClick={() => setExpandedId(isExpanded ? null : b.id)}
                      className="text-xs text-orange-600 hover:text-orange-700 font-semibold flex items-center gap-1">
                      {isExpanded ? 'Hide' : 'View'} breakdown
                      <svg className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Expanded price breakdown */}
                {isExpanded && (
                  <div className="border-t bg-gray-50/50 px-5 py-4 space-y-2 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>
                        {bIsMonthly
                          ? <>Rent: {formatPaise(perUnitPaise)}/month x {durationLabel}</>
                          : <>{formatPaise(perNightPaise)} x {durationLabel}</>
                        }
                      </span>
                      <span>{formatPaise(b.baseAmountPaise)}</span>
                    </div>
                    {(b.cleaningFeePaise ?? 0) > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Cleaning fee</span>
                        <span>{formatPaise(b.cleaningFeePaise!)}</span>
                      </div>
                    )}
                    {b.gstAmountPaise > 0 && (
                      <div className="flex justify-between text-gray-400">
                        <span>GST (18%)</span>
                        <span>{formatPaise(b.gstAmountPaise)}</span>
                      </div>
                    )}
                    {b.insuranceAmountPaise > 0 && (
                      <div className="flex justify-between text-gray-400">
                        <span>Micro-insurance</span>
                        <span>{formatPaise(b.insuranceAmountPaise)}</span>
                      </div>
                    )}
                    {(b.securityDepositPaise ?? 0) > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Security deposit</span>
                        <span>{formatPaise(b.securityDepositPaise!)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-gray-600 border-t pt-2">
                      <span>Guest pays</span>
                      <span className="font-semibold">{formatPaise(b.totalAmountPaise)}</span>
                    </div>
                    {b.platformFeePaise != null && b.platformFeePaise > 0 ? (
                      <>
                        <div className="flex justify-between text-gray-400">
                          <span>Platform fee ({b.commissionRate != null ? `${Math.round(b.commissionRate * 100)}%` : effectiveRate ? `~${effectiveRate}%` : ''})</span>
                          <span>-{formatPaise(b.platformFeePaise)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-green-700 border-t pt-2">
                          <span>Your earnings</span>
                          <span>{formatPaise(b.hostEarningsPaise ?? hostPayout)}</span>
                        </div>
                      </>
                    ) : b.hostPayoutPaise != null && b.hostPayoutPaise !== b.totalAmountPaise ? (
                      <>
                        <div className="flex justify-between text-gray-400">
                          <span>Platform fee{effectiveRate ? ` (~${effectiveRate}%)` : ''}</span>
                          <span>-{formatPaise(b.totalAmountPaise - b.hostPayoutPaise)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-green-700 border-t pt-2">
                          <span>Your earnings</span>
                          <span>{formatPaise(b.hostPayoutPaise)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between font-bold text-green-700 border-t pt-2">
                        <span>Your earnings</span>
                        <span>{formatPaise(hostPayout)}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Special requests */}
                {b.specialRequests && (
                  <div className="border-t px-5 py-3 bg-amber-50">
                    <p className="text-xs font-semibold text-amber-700 mb-0.5">Special requests</p>
                    <p className="text-sm text-amber-800">{b.specialRequests}</p>
                  </div>
                )}

                {/* Cancellation reason */}
                {b.status === 'CANCELLED' && b.cancellationReason && (
                  <div className="border-t px-5 py-3 bg-red-50">
                    <p className="text-xs font-semibold text-red-600 mb-0.5">Cancellation reason</p>
                    <p className="text-sm text-red-700">{b.cancellationReason}</p>
                  </div>
                )}

                {/* Action buttons */}
                {(b.status === 'PENDING_PAYMENT' || b.status === 'CONFIRMED' || b.status === 'CHECKED_IN' || b.status === 'COMPLETED') && (
                  <div className="border-t px-5 py-3 flex flex-wrap gap-2">
                    {b.status === 'PENDING_PAYMENT' && (
                      <>
                        <p className="w-full text-xs text-gray-500">
                          {b.paymentMode === 'PAY_AT_PROPERTY'
                            ? `The guest asked to pay ${formatPaise(b.totalAmountPaise)} in cash on arrival. The dates are held once you confirm.`
                            : b.paymentMode === 'PARTIAL_PREPAID'
                              ? 'Waiting for the guest to pay the advance online. The booking confirms by itself then.'
                              : `The guest has not paid yet. If you confirm now, you collect ${formatPaise(b.totalAmountPaise)} on arrival.`}
                        </p>
                        {b.paymentMode !== 'PARTIAL_PREPAID' && (
                          <button onClick={() => handleAction(b.id, () => api.confirmBooking(b.id, token))}
                            disabled={actionLoading === b.id}
                            className="text-sm px-4 py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold disabled:opacity-50 transition">
                            {actionLoading === b.id ? 'Confirming...' : 'Confirm · cash on arrival'}
                          </button>
                        )}
                        <button onClick={() => { setCancelTarget(b.id); setCancelReason(''); }}
                          disabled={actionLoading === b.id}
                          className="text-sm px-4 py-2 rounded-xl border-2 border-red-300 text-red-600 hover:bg-red-50 font-semibold disabled:opacity-50 transition">
                          Reject
                        </button>
                      </>
                    )}
                    {b.status === 'CONFIRMED' && (
                      <>
                        <button onClick={() => {
                            const balance = b.paymentMode === 'PARTIAL_PREPAID'
                              ? Math.max(0, (b.totalAmountPaise || 0)
                                            - (b.prepaidAmountPaise || 0)
                                            - ((b as any).cashCollectedPaise || 0))
                              : 0;
                            if (balance > 0) {
                              // Open payment-link modal instead of silently marking cash collected.
                              // Host shares the link with guest (WhatsApp / SMS); webhook marks paid.
                              setBalanceLinkModal({
                                open: true, booking: b, balancePaise: balance,
                                shortUrl: '', generating: false, error: '',
                              });
                              return;
                            }
                            handleAction(b.id, () => api.checkInBooking(b.id, token));
                          }}
                          disabled={actionLoading === b.id}
                          className="text-sm px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white font-semibold disabled:opacity-50 transition">
                          {actionLoading === b.id
                            ? 'Processing...'
                            : (b.paymentMode === 'PARTIAL_PREPAID'
                                && (b.totalAmountPaise || 0) - (b.prepaidAmountPaise || 0) - ((b as any).cashCollectedPaise || 0) > 0)
                              ? `Send Payment Link · ${formatPaise((b.totalAmountPaise || 0) - (b.prepaidAmountPaise || 0) - ((b as any).cashCollectedPaise || 0))}`
                              : 'Check In Guest'}
                        </button>
                        <button onClick={() => handleAction(b.id, () => api.markNoShow(b.id, token))}
                          disabled={actionLoading === b.id}
                          className="text-sm px-4 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold disabled:opacity-50 transition">
                          No Show
                        </button>
                        <button onClick={() => { setCancelTarget(b.id); setCancelReason(''); }}
                          disabled={actionLoading === b.id}
                          className="text-sm px-4 py-2 rounded-xl border-2 border-red-300 text-red-600 hover:bg-red-50 font-semibold disabled:opacity-50 transition">
                          Cancel
                        </button>
                      </>
                    )}
                    {b.status === 'CHECKED_IN' && (
                      <button onClick={() => handleAction(b.id, () => api.completeBooking(b.id, token))}
                        disabled={actionLoading === b.id}
                        className="text-sm px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white font-semibold disabled:opacity-50 transition">
                        {actionLoading === b.id ? 'Processing...' : 'Mark Completed'}
                      </button>
                    )}
                    {b.status === 'COMPLETED' && (b.securityDepositPaise ?? 0) > 0 && b.securityDepositStatus !== 'REFUNDED' && (
                      <button onClick={() => {
                        if (confirm(`Refund full deposit of ₹${((b.securityDepositPaise ?? 0) / 100).toLocaleString()}?`)) {
                          handleAction(b.id, () =>
                            fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'}/api/v1/bookings/${b.id}/deposit-refund?refundType=FULL`, {
                              method: 'POST', headers: { Authorization: `Bearer ${token}` },
                            }).then(r => r.json())
                          );
                        }
                      }}
                        disabled={actionLoading === b.id}
                        className="text-sm px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold disabled:opacity-50 transition">
                        {actionLoading === b.id ? 'Processing...' : `Refund Deposit ₹${((b.securityDepositPaise ?? 0) / 100).toLocaleString()}`}
                      </button>
                    )}
                    {b.securityDepositStatus === 'REFUNDED' && (
                      <span className="text-xs text-green-600 font-medium px-3 py-1 bg-green-50 rounded-full">Deposit Refunded</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setCancelTarget(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-3">Cancel Booking</h3>
            <p className="text-sm text-gray-500 mb-4">Please provide a reason for cancellation.</p>
            <textarea rows={3}
              className="w-full border rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400 resize-none mb-4"
              placeholder="Reason for cancellation..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)} />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setCancelTarget(null)}
                className="text-sm px-4 py-2 rounded-xl border border-gray-300 text-gray-600 hover:bg-gray-50 transition">
                Go Back
              </button>
              <button onClick={handleCancel}
                disabled={!cancelReason.trim() || actionLoading === cancelTarget}
                className="text-sm px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold disabled:opacity-50 transition">
                {actionLoading === cancelTarget ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Balance Payment Link Modal */}
      {balanceLinkModal.open && balanceLinkModal.booking && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setBalanceLinkModal({ open: false, booking: null, balancePaise: 0, shortUrl: '', generating: false, error: '' })}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1">Collect remaining balance</h3>
            <p className="text-sm text-gray-500 mb-4">
              Booking <span className="font-mono">{balanceLinkModal.booking.bookingRef}</span>
            </p>

            <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 mb-5 text-center">
              <p className="text-xs text-orange-700 font-semibold uppercase tracking-wider">Balance due</p>
              <p className="text-2xl font-bold text-orange-700 mt-1">{formatPaise(balanceLinkModal.balancePaise)}</p>
            </div>

            {!balanceLinkModal.shortUrl ? (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  Generate a secure Razorpay payment link and share it with the guest. They can pay
                  from any device (UPI / card / netbanking). Once paid, the balance is marked cleared
                  automatically and you can complete check-in.
                </p>
                {balanceLinkModal.error && (
                  <p className="bg-red-50 text-red-600 text-sm rounded-xl px-3 py-2 mb-3">{balanceLinkModal.error}</p>
                )}
                <button
                  disabled={balanceLinkModal.generating}
                  onClick={async () => {
                    if (!balanceLinkModal.booking) return;
                    setBalanceLinkModal(m => ({ ...m, generating: true, error: '' }));
                    try {
                      const guestName = [balanceLinkModal.booking.guestFirstName, balanceLinkModal.booking.guestLastName]
                        .filter(Boolean).join(' ');
                      const res = await api.createBalancePaymentLink({
                        bookingId: balanceLinkModal.booking.id,
                        amountPaise: balanceLinkModal.balancePaise,
                        customerName: guestName || undefined,
                        customerPhone: balanceLinkModal.booking.guestPhone || undefined,
                        customerEmail: balanceLinkModal.booking.guestEmail || undefined,
                      }, token);
                      setBalanceLinkModal(m => ({ ...m, shortUrl: res.shortUrl, generating: false }));
                    } catch (e: any) {
                      setBalanceLinkModal(m => ({ ...m, generating: false, error: e?.message || 'Failed to generate link' }));
                    }
                  }}
                  className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold py-3 rounded-xl disabled:opacity-50 transition">
                  {balanceLinkModal.generating ? 'Generating link...' : 'Generate payment link'}
                </button>
              </>
            ) : (
              <>
                <p className="text-xs uppercase tracking-wider text-gray-400 mb-2">Payment link</p>
                <div className="flex items-stretch gap-2 mb-3">
                  <input
                    type="text" readOnly value={balanceLinkModal.shortUrl}
                    className="flex-1 border rounded-xl px-3 py-2 text-sm font-mono bg-gray-50 outline-none"
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(balanceLinkModal.shortUrl).then(() => {
                        setCopyTooltip(true);
                        setTimeout(() => setCopyTooltip(false), 1500);
                      });
                    }}
                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium transition">
                    {copyTooltip ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <div className="flex gap-2 mb-4">
                  {balanceLinkModal.booking.guestPhone && (
                    <a
                      href={`https://wa.me/${(balanceLinkModal.booking.guestPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(
                        `Hi, your remaining balance for booking ${balanceLinkModal.booking.bookingRef} is ${formatPaise(balanceLinkModal.balancePaise)}. Pay securely here: ${balanceLinkModal.shortUrl}`
                      )}`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex-1 text-center text-sm px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white font-semibold transition">
                      Share on WhatsApp
                    </a>
                  )}
                  {balanceLinkModal.booking.guestEmail && (
                    <a
                      href={`mailto:${balanceLinkModal.booking.guestEmail}?subject=${encodeURIComponent(`Pay your remaining balance — ${balanceLinkModal.booking.bookingRef}`)}&body=${encodeURIComponent(
                        `Hi,\n\nYour remaining balance for booking ${balanceLinkModal.booking.bookingRef} is ${formatPaise(balanceLinkModal.balancePaise)}.\n\nPlease pay securely here:\n${balanceLinkModal.shortUrl}\n\nThanks,\nSafar`
                      )}`}
                      className="flex-1 text-center text-sm px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold transition">
                      Send email
                    </a>
                  )}
                </div>
                <p className="text-xs text-gray-500 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 mb-4">
                  Once the guest pays, this booking&apos;s balance will be cleared automatically (within a few seconds).
                  Then click <strong>Check In Guest</strong>.
                </p>
              </>
            )}

            <button
              onClick={() => setBalanceLinkModal({ open: false, booking: null, balancePaise: 0, shortUrl: '', generating: false, error: '' })}
              className="w-full text-sm text-gray-500 hover:text-gray-700 mt-1 py-2">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
