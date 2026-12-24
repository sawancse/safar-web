'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import RazorpayButton from '@/components/RazorpayButton';
import { formatPaise } from '@/lib/utils';
import type { Listing, Booking, RoomType, RoomTypeInclusion } from '@/types';
import RoomTypeSelector, { type RoomSelection } from '@/components/RoomTypeSelector';
import { nextDay, ruleAdjustment, useStayPrices } from '@/lib/stay-prices';
import GuestListForm, { type GuestInfo } from '@/components/GuestListForm';
import DateField from '@/components/DateField';
import PhoneInput from '@/components/PhoneInput';
import { sanitizePhone, isValidPhone } from '@/lib/phone';

function fmtDate(iso: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function BookPageContent() {
  const { listingId } = useParams<{ listingId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Editable booking params (initialized from URL)
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') ?? '');
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') ?? '');
  const [rooms, setRooms] = useState(Number(searchParams.get('rooms') ?? '1'));
  const [adults, setAdults] = useState(Number(searchParams.get('adults') ?? searchParams.get('guests') ?? '1'));
  const [childrenCount, setChildrenCount] = useState(Number(searchParams.get('children') ?? '0'));
  const [infants, setInfants] = useState(Number(searchParams.get('infants') ?? '0'));
  const [pets, setPets] = useState(Number(searchParams.get('pets') ?? '0'));
  const [leaseMonths, setLeaseMonths] = useState(Number(searchParams.get('leaseMonths') ?? '1'));
  // Coupon / promo code
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPaise: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  // Pre-fill the welcome code a visitor got from the "10% off" popup (they still tap Apply).
  useEffect(() => {
    const saved = localStorage.getItem('welcome_coupon');
    if (saved) setCouponInput(prev => prev || saved);
  }, []);
  const existingBookingId = searchParams.get('bookingId');
  const preselectedRoomTypeId = searchParams.get('roomTypeId');

  // Parse multi-room selections from URL
  // Shape: { id, c (total guests), rooms, gpr (guests per room) }
  const urlRoomSelections: { id: string; c: number; rooms: number; gpr: number }[] = (() => {
    try {
      const raw = searchParams.get('roomSelections');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return parsed.map((s: any) => ({
        id: s.id,
        rooms: s.rooms ?? 1,
        gpr: s.gpr ?? s.c ?? 1,
        c: s.c ?? (s.rooms ?? 1) * (s.gpr ?? 1),
      }));
    } catch { return []; }
  })();

  // Edit mode toggles
  const [editingDates, setEditingDates] = useState(false);
  const [editingGuests, setEditingGuests] = useState(false);

  const [listing, setListing] = useState<Listing | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [selectedRoomType, setSelectedRoomType] = useState<RoomType | null>(null);
  const [selectedRoomSelections, setSelectedRoomSelections] = useState(urlRoomSelections);
  const [selectedInclusionIds, setSelectedInclusionIds] = useState<string[]>([]);
  const [guestList, setGuestList] = useState<GuestInfo[]>([]);
  const [booking, setBooking] = useState<Booking | null>(null);
  const restoredFromBooking = useRef(false);
  // True while the guest is editing an already-created PENDING_PAYMENT booking.
  // In this mode the form is unlocked and the live price is shown; on submit the
  // old booking is cancelled and a fresh one is created with the new selection.
  const [modifying, setModifying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [token, setToken] = useState('');
  const [ready, setReady] = useState(false);

  // Guest details form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [protectionOpted, setProtectionOpted] = useState(false);
  const [protectionQuote, setProtectionQuote] = useState<{ quoteId: string; premiumPaise: number; coverageHighlights: string[] } | null>(null);
  const [bookingFor, setBookingFor] = useState<'self' | 'other'>('self');
  const [travelForWork, setTravelForWork] = useState<'yes' | 'no' | ''>('');
  const [paperlessConfirm, setPaperlessConfirm] = useState(true);
  const [airportShuttle, setAirportShuttle] = useState(false);
  const [specialRequests, setSpecialRequests] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [paymentMode, setPaymentMode] = useState<'PREPAID' | 'PARTIAL_PREPAID'>('PREPAID');

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const t = localStorage.getItem('access_token') ?? '';
    if (!t) {
      router.push(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setToken(t);

    // Prefill guest details from the signed-in user's profile (only fields the
    // user hasn't typed into yet, so we never clobber in-flight edits).
    api.getMyProfile(t).then((p) => {
      const fullName = (p?.name || p?.displayName || '').trim();
      if (fullName) {
        const parts = fullName.split(/\s+/);
        const first = parts[0] ?? '';
        const last = parts.slice(1).join(' ');
        setFirstName(prev => prev || first);
        setLastName(prev => prev || last);
      }
      if (p?.email) setEmail(prev => prev || p.email!);
      if (p?.phone) {
        const local = sanitizePhone(p.phone);
        setPhone(prev => prev || local);
      }
    }).catch((err) => {
      console.warn('[book] profile prefill skipped:', err?.message || err);
    });

    api.getListing(listingId).then((l) => {
      setListing(l);
      // Auto-adjust rooms if guest count exceeds per-room capacity
      const lTotalRooms = l.totalRooms ?? 1;
      const perRoom = lTotalRooms > 1 && l.maxGuests
        ? Math.max(1, Math.floor(l.maxGuests / lTotalRooms))
        : Math.min(l.maxGuests ?? 2, 4);
      const neededRooms = Math.ceil((adults + childrenCount) / perRoom);
      if (neededRooms > rooms) setRooms(Math.min(neededRooms, lTotalRooms));
      // For monthly listings, auto-set checkOut from checkIn + leaseMonths
      const isMonthlyListing = (l.pricingUnit === 'MONTH') || l.type === 'PG' || l.type === 'COLIVING';
      if (isMonthlyListing && checkIn && !searchParams.get('checkOut')) {
        const d = new Date(checkIn); d.setMonth(d.getMonth() + leaseMonths);
        setCheckOut(d.toISOString().split('T')[0]);
      }
      setReady(true);
    }).catch(() => setError('Listing not found'));

    if (existingBookingId) {
      api.getBooking(existingBookingId, t).then((b) => {
        if (b.status === 'PENDING_PAYMENT') setBooking(b);
      }).catch(() => {});
    }
  }, [listingId, router, existingBookingId]);

  // Fetch room types — available if dates set, all otherwise
  useEffect(() => {
    if (!listingId) return;
    const fetchFn = checkIn && checkOut
      ? api.getAvailableRoomTypes(listingId, checkIn, checkOut)
      : api.getRoomTypes(listingId);
    fetchFn
      .then((types) => {
        setRoomTypes(types);
        const hasCapacity = (rt: any) => (rt.availableCount ?? rt.count ?? 0) > 0;
        // Pre-select room type from URL param (auto-add to stepper selections)
        if (preselectedRoomTypeId) {
          const match = types.find(t => t.id === preselectedRoomTypeId);
          if (match && hasCapacity(match)) {
            setSelectedRoomType(match);
            setSelectedRoomSelections(prev =>
              prev.find(s => s.id === match.id) ? prev : [...prev, { id: match.id, c: 1, rooms: 1, gpr: 1 }]
            );
          }
        }
        // Auto-select if only one room type (and it has capacity)
        else if (types.length === 1 && selectedRoomSelections.length === 0 && hasCapacity(types[0])) {
          setSelectedRoomType(types[0]);
          setSelectedRoomSelections([{ id: types[0].id, c: 1, rooms: 1, gpr: 1 }]);
        }
      })
      .catch(() => setRoomTypes([]));
  }, [listingId, checkIn, checkOut]);

  // Sync selectedRoomType from stepper selections (for deposit/request building)
  useEffect(() => {
    if (selectedRoomSelections.length === 0) {
      setSelectedRoomType(null);
    } else {
      // Use first selected type for deposit/single-room backward compat
      const firstSel = selectedRoomSelections[0];
      const match = roomTypes.find(r => r.id === firstSel.id);
      if (match && selectedRoomType?.id !== match.id) {
        setSelectedRoomType(match);
      }
    }
  }, [selectedRoomSelections, roomTypes]);

  // Load the originally-selected guests & room types from a fetched booking into
  // the editable form state. Used both to render the locked summary when resuming
  // payment, and to seed the form when the guest chooses to modify the booking.
  const applyBookingToForm = (b: Booking) => {
    if (b.guestsCount) { setAdults(b.guestsCount); setChildrenCount(0); }
    if (b.roomsCount) setRooms(b.roomsCount);
    if (b.checkIn) setCheckIn(b.checkIn.split('T')[0]);
    if (b.checkOut) setCheckOut(b.checkOut.split('T')[0]);
    if (b.guestFirstName) setFirstName(b.guestFirstName);
    if (b.guestLastName) setLastName(b.guestLastName);
    if (b.guestEmail) setEmail(b.guestEmail);
    if (b.guestPhone) setPhone(sanitizePhone(b.guestPhone));
    if (b.paymentMode === 'PREPAID' || b.paymentMode === 'PARTIAL_PREPAID') setPaymentMode(b.paymentMode);

    const pgLike = listing?.type === 'PG' || listing?.type === 'COLIVING';
    const sels = b.roomSelections?.length
      ? b.roomSelections.map(rs => ({ id: rs.roomTypeId, count: rs.count ?? 1 }))
      : b.roomTypeId
        ? [{ id: b.roomTypeId, count: b.roomsCount ?? 1 }]
        : [];
    if (sels.length) {
      setSelectedRoomSelections(sels.map(s => {
        if (pgLike) return { id: s.id, rooms: s.count, gpr: 1, c: s.count };
        const gpr = Math.max(1, Math.ceil((b.guestsCount ?? s.count) / (b.roomsCount || s.count || 1)));
        return { id: s.id, rooms: s.count, gpr, c: s.count * gpr };
      }));
    }
  };

  // Resuming an existing booking (e.g. "Complete payment" from the dashboard):
  // restore the originally-selected guests & room types so the summary reflects
  // what was actually booked instead of resetting to the URL/default values.
  // The dashboard link only carries checkIn/checkOut/guests + bookingId, so the
  // room selection and per-room occupancy must come from the fetched booking.
  useEffect(() => {
    if (!booking || !listing || restoredFromBooking.current) return;
    restoredFromBooking.current = true;
    applyBookingToForm(booking);
  }, [booking, listing]);

  // PG / Hotel helpers
  const isPG = listing?.type === 'PG' || listing?.type === 'COLIVING';
  const isHotel = listing?.type === 'HOTEL' || listing?.type === 'BUDGET_HOTEL';

  // PG/Hotel: auto-sync adults count to match total beds selected
  // Each room selection count = beds, so occupants = sum of all counts
  useEffect(() => {
    if (!isPG && !isHotel) return;
    const totalBeds = selectedRoomSelections.reduce((s, r) => s + r.c, 0);
    if (totalBeds > 0 && adults !== totalBeds) {
      setAdults(totalBeds);
      setRooms(totalBeds);
    }
  }, [selectedRoomSelections, isPG, isHotel]);

  // ── Pricing unit from listing (source of truth) ──
  // PG/Co-living always uses MONTH even if listing has NIGHT default
  const rawPricingUnit = listing?.pricingUnit || 'NIGHT';
  const pricingUnit = (rawPricingUnit === 'NIGHT' && isPG) ? 'MONTH' : rawPricingUnit;
  const isMonthly = pricingUnit === 'MONTH';
  const isHourly = pricingUnit === 'HOUR';
  const isNightly = pricingUnit === 'NIGHT';

  // Calculations
  const nights = checkIn && checkOut
    ? Math.max(1, Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000))
    : 0;
  const hours = checkIn && checkOut
    ? Math.max(1, Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 3600000))
    : 0;
  const fullMonths = isMonthly ? leaseMonths : 0;
  // Monthly base is prorated by ACTUAL nights/30 to match the backend exactly
  // (backend: rate*floor(nights/30) + round(rate*(nights%30)/30)). `fullMonths` from
  // the month picker is only the display label, not the price basis.
  const monthFull = Math.floor(nights / 30);
  const monthRemDays = nights % 30;
  const monthlyUnitPaise = (rate: number) => rate * monthFull + Math.round((rate * monthRemDays) / 30);
  const totalGuests = adults + childrenCount;

  // Base rate = price per unit (per night / per month / per hour)
  const hasMultiRoom = selectedRoomSelections.length > 0 && roomTypes.length > 0;
  const baseRate = selectedRoomType ? selectedRoomType.basePricePaise : (listing?.basePricePaise ?? 0);

  // ── PG Billing Model ──
  // PG/Co-living: price per room type is PER BED PER MONTH.
  // Room selection count = number of beds (persons) you're booking for that type.
  // Rent = price × count × duration (NO separate adults multiplier)
  // Deposit = room_deposit × count
  // Total occupants = sum of all sel.c = adults (enforced by validation)

  // Host pricing rules (seasonal, weekend, …), same numbers the server charges. Not for monthly rent.
  const stayPrices = useStayPrices(listing ? listingId : undefined, checkIn, isHourly ? nextDay(checkIn) : checkOut, !isMonthly);

  // Calculate rent subtotal
  let roomSubtotalPaise = 0;
  if (hasMultiRoom) {
    for (const sel of selectedRoomSelections) {
      const rt = roomTypes.find(r => r.id === sel.id);
      const price = rt?.basePricePaise ?? baseRate;
      if (isMonthly) {
        roomSubtotalPaise += monthlyUnitPaise(price) * sel.c;
      } else if (isHourly) {
        roomSubtotalPaise += price * hours * sel.c;
      } else {
        roomSubtotalPaise += price * nights * sel.c;
      }
    }
  } else {
    if (isMonthly) {
      roomSubtotalPaise = monthlyUnitPaise(baseRate) * rooms;
    } else if (isHourly) {
      roomSubtotalPaise = baseRate * hours * rooms;
    } else {
      roomSubtotalPaise = baseRate * nights * rooms;
    }
  }

  const ruleAdjustPaise = isMonthly ? 0 : (isHourly ? hours : 1) * (hasMultiRoom
    ? selectedRoomSelections.reduce((sum, sel) => sum + ruleAdjustment(stayPrices, sel.id) * sel.c, 0)
    : ruleAdjustment(stayPrices, selectedRoomType?.id) * rooms);
  const ruledSubtotalPaise = roomSubtotalPaise + ruleAdjustPaise;

  // Security deposit: per-bed for each room type × count
  const listingDeposit = listing?.securityDepositPaise ?? 0;
  let securityDepositPaise = 0;
  if (hasMultiRoom) {
    for (const sel of selectedRoomSelections) {
      const rt = roomTypes.find(r => r.id === sel.id);
      const rtDeposit = (rt?.securityDepositPaise ?? 0) > 0 ? rt!.securityDepositPaise! : listingDeposit;
      securityDepositPaise += rtDeposit * sel.c;
    }
  } else {
    const perBedDeposit = (selectedRoomType?.securityDepositPaise ?? 0) > 0
      ? selectedRoomType!.securityDepositPaise!
      : listingDeposit;
    securityDepositPaise = perBedDeposit * rooms;
  }

  // For PG: total beds selected = required occupants
  const totalBedsSelected = hasMultiRoom
    ? selectedRoomSelections.reduce((s, r) => s + r.c, 0)
    : rooms;
  const cleaningFeePaise = isMonthly ? 0 : (listing?.cleaningFeePaise ?? 0);
  // Long-stay discount (MakeMyTrip / Booking.com): weekly rate for >=7 nights, monthly for
  // >=28 nights, off the room base. Best tier wins; nightly stays only. Matches the backend.
  const longStayPct = (!isMonthly && !isHourly)
    ? (nights >= 28 ? (listing?.monthlyDiscountPercent || listing?.weeklyDiscountPercent || 0)
      : nights >= 7 ? (listing?.weeklyDiscountPercent || 0) : 0)
    : 0;
  const longStayDiscountPaise = Math.round(ruledSubtotalPaise * longStayPct / 100);
  const discountedSubtotalPaise = ruledSubtotalPaise - longStayDiscountPaise;
  // Coupon discount (server-validated) deducts from the base before GST, like the backend.
  const couponDiscountPaise = appliedCoupon?.discountPaise ?? 0;
  const couponedBasePaise = Math.max(0, discountedSubtotalPaise - couponDiscountPaise);
  // Maintenance: monthly non-PG rentals only, prorated by nights/30 to match the backend.
  // (PG/co-living bills it via monthly invoices, not upfront.)
  const maintenancePaise = isMonthly && !isPG && !(listing?.maintenanceIncluded)
    ? monthlyUnitPaise(listing?.maintenanceChargePaise ?? 0) : 0;
  // Host "micro-insurance" retired 2026-12-16; the server never charges it for new bookings.
  const insurancePaise = 0;
  // GST mirrors the backend: charged for commercial listings OR any non-monthly (short) stay;
  // exempt only for residential monthly rent. Applied to the post-discount base.
  const isCommercial = listing?.type === 'COMMERCIAL';
  const gstPaise = (isCommercial || !isMonthly) ? Math.round(couponedBasePaise * 0.18) : 0;
  const protectionPaise = protectionOpted && protectionQuote ? protectionQuote.premiumPaise : 0;
  const totalPaise = couponedBasePaise + cleaningFeePaise + gstPaise + maintenancePaise + insurancePaise + securityDepositPaise + protectionPaise;

  // Clear an applied coupon if the cart base changes (dates/rooms) so the displayed
  // discount never goes stale — the guest re-applies. Backend re-validates regardless.
  useEffect(() => { setAppliedCoupon(null); setCouponMsg(''); }, [discountedSubtotalPaise]);

  // Embedded trip-protection: fetch a STAY_PROTECTION quote so the opt-in shows a live premium.
  useEffect(() => {
    api.quoteInsurance({ coverageType: 'STAY_PROTECTION' })
      .then(q => setProtectionQuote({ quoteId: q.quoteId, premiumPaise: q.premiumPaise, coverageHighlights: q.coverageHighlights }))
      .catch(() => {});
  }, []);

  async function applyCoupon() {
    const code = couponInput.trim();
    if (!code) return;
    setCouponLoading(true); setCouponMsg('');
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || undefined) : undefined;
      const res = await api.validateCoupon({ code, listingId, subtotalPaise: discountedSubtotalPaise }, token);
      if (res.valid) { setAppliedCoupon({ code: res.code, discountPaise: res.discountPaise }); setCouponMsg(''); }
      else { setAppliedCoupon(null); setCouponMsg(res.message || 'Invalid coupon'); }
    } catch {
      setAppliedCoupon(null); setCouponMsg('Could not validate coupon');
    } finally { setCouponLoading(false); }
  }

  // Unit labels
  const unitLabel = isMonthly ? 'month' : isHourly ? 'hour' : 'night';
  const durationValue = isMonthly ? fullMonths : isHourly ? hours : nights;
  const durationLabel = isMonthly
    ? `${fullMonths} month${fullMonths !== 1 ? 's' : ''}`
    : isHourly
      ? `${hours} hour${hours !== 1 ? 's' : ''}`
      : `${nights} night${nights > 1 ? 's' : ''}`;

  // Room type is required for listings that have room types defined
  const roomTypeSelected = roomTypes.length === 0 || selectedRoomSelections.length > 0;
  // Every selected room-type must still have capacity (availableCount ?? count).
  // Prevents the UI from letting a user submit a fully-booked room type; the
  // backend will 409 anyway, but the error is friendlier here.
  const selectionsWithinCapacity = selectedRoomSelections.every(sel => {
    const rt = roomTypes.find(r => r.id === sel.id);
    if (!rt) return false;
    const cap = (rt as any).availableCount ?? rt.count ?? 0;
    const requested = sel.rooms ?? sel.c ?? 1;
    return cap >= requested;
  });
  // Stay-length validation. Monthly requires >= 30 nights (backend hard rule); nightly
  // must meet the listing minimum. Max stay is enforced server-side (per-date, not exposed here).
  const minStayDays = listing?.minStayDays ?? 1;
  const stayError =
    isMonthly && nights > 0 && nights < 30 ? 'Monthly stays need at least 30 nights — extend your lease dates.'
    : !isMonthly && !isHourly && nights > 0 && nights < minStayDays ? `This property has a minimum stay of ${minStayDays} night${minStayDays > 1 ? 's' : ''}.`
    : '';
  const stayValid = isMonthly ? (leaseMonths > 0 && nights >= 30) : isHourly ? hours > 0 : (nights >= minStayDays);
  const isFormValid = firstName.trim() && lastName.trim() && email.trim() && isValidPhone(phone) && stayValid && roomTypeSelected && selectionsWithinCapacity;

  const guestLabel = [
    `${adults} adult${adults !== 1 ? 's' : ''}`,
    childrenCount > 0 ? `${childrenCount} child${childrenCount !== 1 ? 'ren' : ''}` : '',
    infants > 0 ? `${infants} infant${infants !== 1 ? 's' : ''}` : '',
    pets > 0 ? `${pets} pet${pets !== 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(', ');

  async function handleCreateBooking() {
    // Allow submit for a brand-new booking, or when modifying an existing one.
    if (!token || !isFormValid || (booking && !modifying)) return;
    setLoading(true);
    setError('');
    try {
      // Modifying a pending booking = cancel the old one (safe: no inventory is
      // held until payment) and create a fresh booking with the new selection.
      if (modifying && booking) {
        await api.cancelBooking(booking.id, 'Modified before payment', token);
        setBooking(null);
      }
      const b = await api.createBooking(
        {
          listingId,
          checkIn: checkIn + 'T14:00:00',
          checkOut: checkOut + 'T11:00:00',
          guestsCount: totalGuests,
          adultsCount: adults,
          childrenCount,
          infantsCount: infants,
          petsCount: pets,
          roomsCount: selectedRoomSelections.length > 0
            ? selectedRoomSelections.reduce((s, r) => s + (r.rooms ?? r.c), 0)
            : rooms,
          roomTypeId: selectedRoomType?.id,
          guestFirstName: firstName.trim(),
          guestLastName: lastName.trim(),
          guestEmail: email.trim(),
          guestPhone: phone.trim(),
          bookingFor,
          travelForWork: travelForWork === 'yes',
          airportShuttle,
          specialRequests: specialRequests.trim() || undefined,
          arrivalTime: arrivalTime || undefined,
          paymentMode: (isPG && listing?.payAtPropertyEnabled) ? paymentMode : undefined,
          couponCode: appliedCoupon?.code || undefined,
          tripProtection: protectionOpted,
          selectedInclusionIds: selectedInclusionIds.length > 0 ? selectedInclusionIds : undefined,
          roomSelections: selectedRoomSelections.length > 0
            ? selectedRoomSelections.map(s => ({ roomTypeId: s.id, count: s.c, guests: s.c }))
            : undefined,
          guests: guestList.length > 0
            ? guestList.filter(g => g.fullName.trim()).map(g => ({
                fullName: g.fullName.trim(),
                email: g.email.trim() || undefined,
                phone: g.phone.trim() || undefined,
                age: g.age ? Number(g.age) : undefined,
                idType: g.idType || undefined,
                idNumber: g.idNumber.trim() || undefined,
                roomAssignment: g.roomAssignment || undefined,
                isPrimary: g.isPrimary,
              }))
            : undefined,
        } as any,
        token
      );
      setBooking(b);
      setModifying(false);
    } catch (e: any) {
      setError(e.message || 'Booking failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function onPaymentSuccess() {
    // Trip-protection policy is issued server-side by booking-service on payment.captured
    // (the premium was charged as part of the booking total).
    setSuccess(true);
    setTimeout(() => router.push('/dashboard'), 2000);
  }

  if (!ready || !listing) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-gray-400">
        {error ? <p className="text-red-500">{error}</p> : (
          <><div className="animate-spin text-4xl mb-4">&#x23F3;</div><p>Loading...</p></>
        )}
      </div>
    );
  }

  if (success) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-4">&#x1F389;</div>
        <h1 className="text-2xl font-bold text-green-600 mb-2">Booking confirmed!</h1>
        <p className="text-gray-600">Redirecting to your dashboard...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left column — Form */}
        <div className="lg:col-span-3 space-y-6">
          <h1 className="text-2xl font-bold">Enter your details</h1>
          <p className="text-sm text-gray-500">Almost done! Just fill in the <span className="text-red-500">*</span> required info</p>

          {/* Guest details */}
          <div className="border rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">First name <span className="text-red-500">*</span></label>
                <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500" placeholder="First name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Last name <span className="text-red-500">*</span></label>
                <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500" placeholder="Last name" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email address <span className="text-red-500">*</span></label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500" placeholder="email@example.com" />
              <p className="text-xs text-gray-400 mt-1">Confirmation email sent to this address</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone number <span className="text-red-500">*</span></label>
              <PhoneInput value={phone} onChange={setPhone} placeholder="10-digit mobile number" />
            </div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox" checked={paperlessConfirm} onChange={(e) => setPaperlessConfirm(e.target.checked)} className="mt-0.5 accent-orange-500" />
              <span className="text-sm text-gray-700">Yes, I want free paperless confirmation (recommended)</span>
            </label>
          </div>

          {/* Booking for */}
          <div className="border rounded-2xl p-5 space-y-3">
            <p className="text-sm font-medium text-gray-700">Who are you booking for?</p>
            {(['self', 'other'] as const).map(v => (
              <label key={v} className="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="bookingFor" checked={bookingFor === v} onChange={() => setBookingFor(v)} className="accent-orange-500" />
                <span className="text-sm text-gray-700">{v === 'self' ? "I'm the main guest" : "I'm booking for someone else"}</span>
              </label>
            ))}
          </div>

          {/* Traveling for work */}
          <div className="border rounded-2xl p-5 space-y-3">
            <p className="text-sm font-medium text-gray-700">Are you traveling for work?</p>
            <div className="flex gap-4">
              {(['yes', 'no'] as const).map(v => (
                <label key={v} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="travelWork" checked={travelForWork === v} onChange={() => setTravelForWork(v)} className="accent-orange-500" />
                  <span className="text-sm text-gray-700 capitalize">{v}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Add to your stay */}
          <div className="border rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-sm">Add to your stay</h3>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox" checked={airportShuttle} onChange={(e) => setAirportShuttle(e.target.checked)} className="mt-0.5 accent-orange-500" />
              <div>
                <p className="text-sm text-gray-700">I'm interested in requesting an airport shuttle</p>
                <p className="text-xs text-gray-400">We'll tell your accommodation so they can provide details and costs.</p>
              </div>
            </label>
          </div>

          {/* Room type picker — unified component.
              Hidden when completing payment for an already-created booking
              (room & price are locked to that booking, shown in the summary),
              UNLESS the guest has chosen to modify the booking. */}
          {(!booking || modifying) && roomTypes.length > 0 && (
            <div>
              <RoomTypeSelector
                roomTypes={roomTypes}
                perNightLabel={`per ${unitLabel}`}
                listingId={listingId}
                isPG={isPG}
                initialSelections={selectedRoomSelections.length > 0 ? selectedRoomSelections.map(s => ({
                  roomTypeId: s.id,
                  rooms: s.rooms ?? 1,
                  guestsPerRoom: s.gpr ?? s.c ?? 1,
                })) : undefined}
                onSelect={(selections) => {
                  setSelectedRoomSelections(selections.map(s => ({
                    id: s.roomTypeId, c: s.count, rooms: Math.ceil(s.count / s.maxGuests) || 1,
                    gpr: s.maxGuests > 0 ? Math.min(s.count, s.maxGuests) : s.count,
                  })));
                }}
              />
            </div>
          )}

          {/* Special requests */}
          <div className="border rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-sm">Special requests</h3>
            <p className="text-xs text-gray-400">Special requests can't be guaranteed, but the property will do its best.</p>
            <textarea value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} rows={3}
              className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 resize-none"
              placeholder="Please write your requests here (optional)" />
          </div>

          {/* Guest list */}
          <GuestListForm
            roomNames={
              selectedRoomSelections.length > 0
                ? selectedRoomSelections.flatMap(sel => {
                    const rt = roomTypes.find(r => r.id === sel.id);
                    if (!rt) return [];
                    return sel.c > 1
                      ? Array.from({ length: sel.c }, (_, i) => `${rt.name} ${i + 1}`)
                      : [rt.name];
                  })
                : selectedRoomType
                  ? [selectedRoomType.name]
                  : roomTypes.map(rt => rt.name)
            }
            onUpdate={setGuestList}
            primaryName={firstName && lastName ? `${firstName} ${lastName}`.trim() : undefined}
            primaryEmail={email}
            primaryPhone={phone}
            totalGuests={totalGuests}
          />

          {/* Your arrival time */}
          <div className="border rounded-2xl p-5 space-y-3">
            <h3 className="font-semibold text-sm">Your arrival time</h3>
            <div className="flex items-start gap-2 text-sm text-gray-600">
              <span className="text-green-600 text-base mt-0.5">&#x2713;</span>
              <span>Your rooms will be ready for check-in at {listing.checkinTime || '14:00'}</span>
            </div>
            <div className="flex items-start gap-2 text-sm text-gray-600">
              <span className="text-blue-500 text-base mt-0.5">&#x1F6CE;</span>
              <span>24-hour front desk – Help whenever you need it!</span>
            </div>
            <div className="mt-2">
              <label className="block text-sm text-gray-700 mb-1">Add your estimated arrival time <span className="text-xs text-gray-400">(optional)</span></label>
              <select value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white text-gray-700">
                <option value="">Please select</option>
                <option value="I don't know">I don't know</option>
                {Array.from({ length: 24 }, (_, i) => {
                  const h = i.toString().padStart(2, '0');
                  const next = ((i + 1) % 24).toString().padStart(2, '0');
                  return (
                    <option key={i} value={`${h}:00-${next}:00`}>
                      {`${h}:00 – ${next}:00`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {error && <div className="bg-red-50 text-red-600 rounded-xl px-4 py-3 text-sm">{error}</div>}

          {/* Payment mode (PG only, when host has enabled partial-prepayment) */}
          {(!booking || modifying) && isPG && listing?.payAtPropertyEnabled && (() => {
            const pct = Math.min(50, Math.max(10, listing?.partialPrepaidPercent ?? 30));
            const upfront = Math.round(totalPaise * pct / 100);
            const due = totalPaise - upfront;
            return (
              <div className="border rounded-2xl p-4 space-y-3">
                <p className="text-sm font-semibold text-gray-800">How would you like to pay?</p>
                <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${paymentMode === 'PREPAID' ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <input type="radio" name="paymentMode" className="mt-1 accent-orange-500"
                    checked={paymentMode === 'PREPAID'}
                    onChange={() => setPaymentMode('PREPAID')} />
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <span className="text-sm font-medium text-gray-800">Pay full amount now</span>
                      <span className="text-sm font-semibold">{formatPaise(totalPaise)}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Hassle-free check-in.</p>
                  </div>
                </label>
                <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${paymentMode === 'PARTIAL_PREPAID' ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <input type="radio" name="paymentMode" className="mt-1 accent-orange-500"
                    checked={paymentMode === 'PARTIAL_PREPAID'}
                    onChange={() => setPaymentMode('PARTIAL_PREPAID')} />
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <span className="text-sm font-medium text-gray-800">Pay {pct}% now, rest at check-in</span>
                      <span className="text-sm font-semibold">{formatPaise(upfront)}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Balance {formatPaise(due)} collected at the property.</p>
                  </div>
                </label>
              </div>
            );
          })()}

          {/* Action button */}
          {roomTypes.length > 0 && selectedRoomSelections.length === 0 && (
            <p className="text-xs text-red-500 font-medium text-center mb-2">Please select a room type above to continue</p>
          )}
          {(!booking || modifying) ? (() => {
            const partialActive = isPG && listing?.payAtPropertyEnabled && paymentMode === 'PARTIAL_PREPAID';
            const pct = Math.min(50, Math.max(10, listing?.partialPrepaidPercent ?? 30));
            const upfrontPaise = partialActive ? Math.round(totalPaise * pct / 100) : totalPaise;
            return (
              <>
                {!appliedCoupon ? (
                  <div className="flex gap-2 mb-2">
                    <input value={couponInput} onChange={e => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      className="flex-1 border rounded-lg px-3 py-2 text-sm uppercase placeholder:normal-case" />
                    <button type="button" onClick={applyCoupon} disabled={couponLoading || !couponInput.trim()}
                      className="px-4 py-2 rounded-lg bg-gray-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-40">
                      {couponLoading ? '…' : 'Apply'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between mb-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                    <span className="text-sm text-green-700 font-medium">✓ {appliedCoupon.code} applied</span>
                    <button type="button" onClick={() => { setAppliedCoupon(null); setCouponInput(''); setCouponMsg(''); }}
                      className="text-xs text-gray-500 underline">Remove</button>
                  </div>
                )}
                {couponMsg && <p className="text-xs text-red-600 mb-2">{couponMsg}</p>}
                {stayError && (
                  <p className="text-xs text-red-600 mb-2 text-center">{stayError}</p>
                )}
                {modifying && (
                  <div className="flex items-center justify-between mb-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                    <span className="text-xs text-blue-700 font-medium">Editing your booking — the price updates as you change rooms, dates or guests.</span>
                    <button type="button" onClick={() => { setModifying(false); if (booking) applyBookingToForm(booking); }}
                      className="text-xs text-gray-500 underline shrink-0 ml-2">Cancel</button>
                  </div>
                )}
                <button onClick={handleCreateBooking} disabled={loading || !isFormValid}
                  className="w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 rounded-xl disabled:opacity-50 transition">
                  {loading
                    ? (modifying ? 'Updating booking...' : 'Creating booking...')
                    : partialActive
                      ? `Pay ${formatPaise(upfrontPaise)} now · ${pct}% upfront`
                      : `${modifying ? 'Update & proceed to payment' : 'Proceed to Payment'} · ${formatPaise(totalPaise)}`}
                </button>
              </>
            );
          })() : (
            <div className="space-y-3">
              {booking.paymentMode === 'PAY_AT_PROPERTY' ? (
                <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3">
                  <p className="text-sm font-semibold text-green-800">Waiting for the host to confirm</p>
                  <p className="text-xs text-green-700 mt-1">
                    You asked to pay {formatPaise(booking.totalAmountPaise)} in cash on arrival. Your booking is not
                    confirmed yet; we will tell you as soon as the host answers (within 48 hours).
                    To pay online instead, use “Modify booking” below.
                  </p>
                </div>
              ) : booking.paymentMode === 'PARTIAL_PREPAID' && booking.prepaidAmountPaise != null ? (
                <>
                  <p className="text-sm font-semibold text-gray-700">
                    Pay {formatPaise(booking.prepaidAmountPaise)} now to confirm your booking
                  </p>
                  <p className="text-xs text-gray-500">
                    Balance {formatPaise(booking.dueAtPropertyPaise ?? 0)} will be collected at check-in.
                  </p>
                  <RazorpayButton bookingId={booking.id} amountPaise={booking.prepaidAmountPaise} token={token} onSuccess={onPaymentSuccess} />
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-gray-700">
                    Choose payment method · Pay {formatPaise(booking.totalAmountPaise)}
                  </p>
                  <RazorpayButton bookingId={booking.id} amountPaise={booking.totalAmountPaise} token={token} onSuccess={onPaymentSuccess} />
                </>
              )}
              {booking.paymentMode !== 'PARTIAL_PREPAID' && booking.paymentMode !== 'PAY_AT_PROPERTY' && (
                <>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200" /></div>
                    <div className="relative flex justify-center text-xs"><span className="bg-white px-3 text-gray-400">or</span></div>
                  </div>
                  <button onClick={async () => {
                    setLoading(true);
                    setError('');
                    try { setBooking(await api.requestCashOnArrival(booking.id, token)); }
                    catch (e: any) { setError(e.message || 'Could not send the request to the host'); }
                    finally { setLoading(false); }
                  }} disabled={loading}
                    className="w-full border-2 border-green-500 text-green-700 hover:bg-green-50 font-semibold py-3 rounded-xl disabled:opacity-50 transition flex items-center justify-center gap-2">
                    &#x1F4B5; {loading ? 'Asking the host...' : 'Cash on Arrival'}
                  </button>
                  <p className="text-xs text-gray-400 text-center">Pay directly at the property. Your booking is confirmed once the host accepts.</p>
                </>
              )}
              <div className="pt-1 text-center">
                <button type="button" onClick={() => setModifying(true)}
                  className="text-xs text-orange-600 hover:text-orange-700 font-semibold underline">
                  Need to change room, dates or guests? Modify booking
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right column — Booking summary (sticky) */}
        <div className="lg:col-span-2">
          <div className="border rounded-2xl p-5 sticky top-20 space-y-4">
            <h3 className="font-semibold">Your booking summary</h3>

            {/* Listing card */}
            <div className="flex gap-3">
              {listing.primaryPhotoUrl && (
                <img src={listing.primaryPhotoUrl.startsWith('http') ? listing.primaryPhotoUrl : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'}${listing.primaryPhotoUrl}`}
                  alt={listing.title} className="w-20 h-16 rounded-lg object-cover shrink-0" />
              )}
              <div>
                <p className="font-semibold text-sm">{listing.title}</p>
                <p className="text-xs text-gray-500">{listing.city}, {listing.state}</p>
                {listing.avgRating != null && listing.avgRating > 0 && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="bg-orange-500 text-white text-xs font-bold px-1.5 py-0.5 rounded">{listing.avgRating.toFixed(1)}</span>
                    {listing.reviewCount != null && <span className="text-xs text-gray-400">{listing.reviewCount} reviews</span>}
                  </div>
                )}
              </div>
            </div>

            {/* Dates — editable */}
            <div className="border-t pt-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-gray-500 uppercase">Your stay</p>
                {(!booking || modifying) && (
                  <button type="button" onClick={() => setEditingDates(!editingDates)}
                    className="text-xs text-orange-600 hover:text-orange-700 font-semibold">
                    {editingDates ? 'Done' : 'Change'}
                  </button>
                )}
              </div>
              {editingDates ? (
                <div className="space-y-3">
                  {isMonthly ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Move-in date</label>
                        <DateField className="w-full border rounded-lg px-2.5 py-2 text-sm outline-none focus:border-orange-500"
                          value={checkIn} min={today}
                          onChange={(e) => {
                            setCheckIn(e.target.value);
                            const d = new Date(e.target.value); d.setMonth(d.getMonth() + (leaseMonths || 1));
                            setCheckOut(d.toISOString().split('T')[0]);
                          }} />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Lease duration</label>
                        <select className="w-full border rounded-lg px-2.5 py-2 text-sm outline-none focus:border-orange-500"
                          value={leaseMonths}
                          onChange={(e) => {
                            const m = Number(e.target.value);
                            setLeaseMonths(m);
                            if (checkIn) {
                              const d = new Date(checkIn); d.setMonth(d.getMonth() + m);
                              setCheckOut(d.toISOString().split('T')[0]);
                            }
                          }}>
                          {[1,2,3,6,11,12].map(m => (
                            <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Check-in</label>
                        <DateField className="w-full border rounded-lg px-2.5 py-2 text-sm outline-none focus:border-orange-500"
                          value={checkIn} min={today}
                          onChange={(e) => {
                            setCheckIn(e.target.value);
                            if (!checkOut || e.target.value >= checkOut) {
                              const d = new Date(e.target.value); d.setDate(d.getDate() + 1);
                              setCheckOut(d.toISOString().split('T')[0]);
                            }
                          }} />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Check-out</label>
                        <DateField className="w-full border rounded-lg px-2.5 py-2 text-sm outline-none focus:border-orange-500"
                          value={checkOut} min={checkIn || today}
                          onChange={(e) => setCheckOut(e.target.value)} />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">{isMonthly ? 'Move-in' : 'Check-in'}</span>
                    <span className="font-medium">{fmtDate(checkIn)}</span>
                  </div>
                  {!isMonthly && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Check-out</span>
                      <span className="font-medium">{fmtDate(checkOut)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-500">{isMonthly ? 'Lease' : 'Duration'}</span>
                    <span className="font-medium">
                      {durationLabel}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Hotel check-in/out times */}
            {isHotel && (listing.checkinTime || listing.checkoutTime) && (
              <div className="border-t pt-3">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Hotel Times</p>
                <div className="flex gap-4 text-sm">
                  {listing.checkinTime && (
                    <div className="flex-1 bg-green-50 rounded-lg p-2 text-center">
                      <p className="text-xs text-gray-500">Check-in</p>
                      <p className="font-semibold text-green-700">{listing.checkinTime}</p>
                    </div>
                  )}
                  {listing.checkoutTime && (
                    <div className="flex-1 bg-red-50 rounded-lg p-2 text-center">
                      <p className="text-xs text-gray-500">Check-out</p>
                      <p className="font-semibold text-red-700">{listing.checkoutTime}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Rooms & Guests */}
            <div className="border-t pt-3">
              {/* PG/Hotel with room selections: occupants auto-derived, read-only */}
              {(isPG || isHotel) && selectedRoomSelections.length > 0 ? (
                <>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Occupants</p>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Beds</span>
                      <span className="font-medium">{totalBedsSelected}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Occupants</span>
                      <span className="font-medium">{adults} adult{adults > 1 ? 's' : ''}</span>
                    </div>
                    {selectedRoomSelections.map(sel => {
                      const rt = roomTypes.find(r => r.id === sel.id);
                      return (
                        <div key={sel.id} className="flex justify-between text-xs text-gray-400">
                          <span>{rt?.name ?? 'Room'}</span>
                          <span>{sel.c} bed{sel.c > 1 ? 's' : ''}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-gray-400 mt-2">
                    Occupant count is auto-calculated from your room selection above
                  </p>
                </>
              ) : (
                /* Regular stays: editable rooms & guests */
                <>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase">Rooms & Guests</p>
                    {(!booking || modifying) && (
                      <button type="button" onClick={() => setEditingGuests(!editingGuests)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-semibold">
                        {editingGuests ? 'Done' : 'Change'}
                      </button>
                    )}
                  </div>
                  {editingGuests ? (
                    <div className="space-y-3">
                      {(() => {
                        const lTotalRooms = listing.totalRooms ?? 1;
                        let perRoomMax: number;
                        let maxGuestTotal: number;
                        let maxRooms: number;

                        if (selectedRoomType) {
                          perRoomMax = selectedRoomType.maxGuests;
                          maxGuestTotal = perRoomMax * rooms;
                          maxRooms = selectedRoomType.count ?? listing.totalRooms ?? 10;
                        } else {
                          perRoomMax = lTotalRooms > 1 && listing.maxGuests
                            ? Math.max(1, Math.floor(listing.maxGuests / lTotalRooms))
                            : Math.min(listing.maxGuests ?? 2, 4);
                          maxGuestTotal = perRoomMax * rooms;
                          maxRooms = listing.totalRooms ?? 10;
                        }

                        const setAdultsAuto = (val: number) => {
                          setAdults(val);
                          const needed = Math.ceil((val + childrenCount) / perRoomMax);
                          if (needed > rooms && needed <= maxRooms) setRooms(needed);
                        };
                        const setChildrenAuto = (val: number) => {
                          setChildrenCount(val);
                          const needed = Math.ceil((adults + val) / perRoomMax);
                          if (needed > rooms && needed <= maxRooms) setRooms(needed);
                        };
                        const setRoomsAuto = (val: number) => {
                          setRooms(val);
                          const maxTotal = val * perRoomMax;
                          if (adults < val) setAdults(val);
                          const totalNow = adults + childrenCount;
                          if (totalNow > maxTotal) {
                            const excessChildren = Math.max(0, childrenCount - Math.max(0, maxTotal - adults));
                            const newChildren = childrenCount - excessChildren;
                            const newAdults = Math.min(adults, maxTotal - newChildren);
                            setAdults(Math.max(1, newAdults));
                            setChildrenCount(newChildren);
                          }
                        };

                        const guestRows = [
                          { key: 'rooms', label: 'Rooms', sub: `${perRoomMax} guests per room`, value: rooms,
                            set: setRoomsAuto, min: 1, max: maxRooms },
                          { key: 'adults', label: 'Adults', sub: 'Age 13+', value: adults,
                            set: setAdultsAuto, min: 1, max: maxGuestTotal - childrenCount },
                          { key: 'children', label: 'Children', sub: 'Age 2-12', value: childrenCount,
                            set: setChildrenAuto, min: 0, max: maxGuestTotal - adults },
                          { key: 'infants', label: 'Infants', sub: 'Under 2', value: infants,
                            set: setInfants, min: 0, max: 5 },
                        ];
                        return guestRows.map(row => (
                          <div key={row.key} className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-gray-800">{row.label}</p>
                              <p className="text-xs text-gray-400">{row.sub}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <button type="button"
                                onClick={() => row.set(Math.max(row.min, row.value - 1))}
                                disabled={row.value <= row.min}
                                className="w-8 h-8 rounded-full border border-gray-300 text-gray-600 flex items-center justify-center hover:border-gray-500 disabled:opacity-30 transition text-sm">
                                -
                              </button>
                              <span className="w-6 text-center text-sm font-semibold">{row.value}</span>
                              <button type="button"
                                onClick={() => row.set(Math.min(row.max, row.value + 1))}
                                disabled={row.value >= row.max}
                                className="w-8 h-8 rounded-full border border-gray-300 text-gray-600 flex items-center justify-center hover:border-gray-500 disabled:opacity-30 transition text-sm">
                                +
                              </button>
                            </div>
                          </div>
                        ));
                      })()}
                      {listing.petFriendly && (
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-800">Pets</p>
                            <p className="text-xs text-gray-400">Service animals welcome</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => setPets(Math.max(0, pets - 1))} disabled={pets <= 0}
                              className="w-8 h-8 rounded-full border border-gray-300 text-gray-600 flex items-center justify-center hover:border-gray-500 disabled:opacity-30 transition text-sm">-</button>
                            <span className="w-6 text-center text-sm font-semibold">{pets}</span>
                            <button type="button" onClick={() => setPets(Math.min(listing.maxPets ?? 3, pets + 1))}
                              disabled={pets >= (listing.maxPets ?? 3)}
                              className="w-8 h-8 rounded-full border border-gray-300 text-gray-600 flex items-center justify-center hover:border-gray-500 disabled:opacity-30 transition text-sm">+</button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Rooms</span>
                        <span className="font-medium">{rooms}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Guests</span>
                        <span className="font-medium">{guestLabel}</span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Price breakdown */}
            <div className="border-t pt-3 space-y-2 text-sm">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Price Details</p>

              {booking && !modifying ? (
                /* ── After booking: show backend-confirmed breakdown ── */
                <>
                  {/* Room selections */}
                  {booking.roomSelections && booking.roomSelections.length > 0 ? (
                    booking.roomSelections.map(rs => (
                      <div key={rs.id} className="flex justify-between text-gray-600">
                        <span>{rs.count}x {rs.roomTypeName} — {formatPaise(rs.pricePerUnitPaise)}/{isMonthly ? 'month' : isHourly ? 'hour' : 'night'}</span>
                        <span>{formatPaise(rs.totalPaise)}</span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between text-gray-600">
                      <span>
                        {booking.roomTypeName ? `${booking.roomTypeName} — ` : ''}
                        {formatPaise(booking.baseAmountPaise)} base
                      </span>
                      <span>{formatPaise(booking.baseAmountPaise)}</span>
                    </div>
                  )}

                  {/* Insurance */}
                  {booking.insuranceAmountPaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Micro-insurance</span>
                      <span>{formatPaise(booking.insuranceAmountPaise)}</span>
                    </div>
                  )}

                  {/* Cleaning fee */}
                  {booking.cleaningFeePaise != null && booking.cleaningFeePaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Cleaning fee</span>
                      <span>{formatPaise(booking.cleaningFeePaise)}</span>
                    </div>
                  )}

                  {/* Inclusions / Add-ons */}
                  {booking.inclusionsTotalPaise != null && booking.inclusionsTotalPaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Add-ons</span>
                      <span>{formatPaise(booking.inclusionsTotalPaise)}</span>
                    </div>
                  )}

                  {/* GST */}
                  {booking.gstAmountPaise > 0 && (
                    <div className="flex justify-between text-gray-400">
                      <span>GST (18%)</span>
                      <span>{formatPaise(booking.gstAmountPaise)}</span>
                    </div>
                  )}

                  {/* Total */}
                  <div className="flex justify-between font-bold text-base border-t pt-2">
                    <span>Total</span>
                    <span>{formatPaise(booking.totalAmountPaise)}</span>
                  </div>

                  {/* Partial payment split — when host enabled and guest opted in */}
                  {booking.paymentMode === 'PARTIAL_PREPAID' && booking.prepaidAmountPaise != null && (
                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 mt-2 space-y-1.5">
                      <p className="text-xs font-semibold text-orange-700 uppercase tracking-wider">Split payment</p>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-700">Pay now</span>
                        <span className="font-semibold text-orange-700">{formatPaise(booking.prepaidAmountPaise)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-700">Pay at check-in</span>
                        <span className="font-semibold text-gray-800">{formatPaise(booking.dueAtPropertyPaise ?? 0)}</span>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* ── Before booking: show frontend estimate ── */
                <>
                  {hasMultiRoom ? (
                    selectedRoomSelections.map(sel => {
                      const rt = roomTypes.find(r => r.id === sel.id);
                      const price = rt?.basePricePaise ?? 0;
                      let lineTotal = 0;
                      let lineDuration = '';
                      if (isMonthly) {
                        lineTotal = (price * fullMonths) * sel.c;
                        lineDuration = `${fullMonths} month${fullMonths !== 1 ? 's' : ''}`;
                      } else if (isHourly) {
                        lineTotal = price * sel.c * hours;
                        lineDuration = `${hours} hour${hours !== 1 ? 's' : ''}`;
                      } else {
                        lineTotal = price * sel.c * nights;
                        lineDuration = `${nights} night${nights > 1 ? 's' : ''}`;
                      }
                      const selRooms = sel.rooms ?? 1;
                      const selGpr = sel.gpr ?? sel.c;
                      return (
                        <div key={sel.id} className="flex justify-between text-gray-600 text-xs">
                          <span>
                            {rt?.name ?? 'Room'}
                            {isPG
                              ? ` — ${selRooms} room${selRooms > 1 ? 's' : ''} x ${selGpr} guest${selGpr > 1 ? 's' : ''} x ${lineDuration}`
                              : ` — ${sel.c} room${sel.c > 1 ? 's' : ''} x ${lineDuration}`
                            }
                          </span>
                          <span>{formatPaise(lineTotal)}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex justify-between text-gray-600">
                      <span>
                        {isMonthly ? (
                          <>
                            {formatPaise(baseRate)} x {fullMonths} month{fullMonths !== 1 ? 's' : ''}
                            {rooms > 1 ? ` x ${rooms} bed${rooms > 1 ? 's' : ''}` : ''}
                          </>
                        ) : isHourly ? (
                          <>
                            {formatPaise(baseRate)} x {hours} hour{hours !== 1 ? 's' : ''}
                            {rooms > 1 ? ` x ${rooms} rooms` : ''}
                          </>
                        ) : (
                          <>
                            {formatPaise(baseRate)} x {nights} night{nights > 1 ? 's' : ''}
                            {rooms > 1 ? ` x ${rooms} room${rooms > 1 ? 's' : ''}` : ''}
                          </>
                        )}
                      </span>
                      <span>{formatPaise(roomSubtotalPaise)}</span>
                    </div>
                  )}
                  {hasMultiRoom && selectedRoomSelections.length > 1 && (
                    <div className="flex justify-between text-gray-700 font-medium border-t border-dashed pt-1">
                      <span>Rent subtotal ({totalBedsSelected} bed{totalBedsSelected > 1 ? 's' : ''})</span>
                      <span>{formatPaise(roomSubtotalPaise)}</span>
                    </div>
                  )}
                  {ruleAdjustPaise !== 0 && (
                    <div className={`flex justify-between ${ruleAdjustPaise < 0 ? 'text-green-600' : 'text-gray-600'}`}>
                      <span>{ruleAdjustPaise < 0 ? 'Special offer for your dates' : 'Seasonal / weekend rate for your dates'}</span>
                      <span>{ruleAdjustPaise < 0 ? '-' : '+'}{formatPaise(Math.abs(ruleAdjustPaise))}</span>
                    </div>
                  )}
                  {longStayDiscountPaise > 0 && (
                    <div className="flex justify-between text-green-700 font-medium">
                      <span>Long-stay discount ({longStayPct}% · {nights >= 28 ? 'monthly' : 'weekly'} rate)</span>
                      <span>− {formatPaise(longStayDiscountPaise)}</span>
                    </div>
                  )}
                  {couponDiscountPaise > 0 && appliedCoupon && (
                    <div className="flex justify-between text-green-700 font-medium">
                      <span>Coupon ({appliedCoupon.code})</span>
                      <span>− {formatPaise(couponDiscountPaise)}</span>
                    </div>
                  )}
                  {securityDepositPaise > 0 && hasMultiRoom && selectedRoomSelections.length > 1 ? (
                    <>
                      {selectedRoomSelections.map(sel => {
                        const rt = roomTypes.find(r => r.id === sel.id);
                        const rtDep = (rt?.securityDepositPaise ?? 0) > 0 ? rt!.securityDepositPaise! : listingDeposit;
                        return (
                          <div key={`dep-${sel.id}`} className="flex justify-between text-gray-500 text-xs">
                            <span>Deposit: {sel.c}x {rt?.name ?? 'Room'} ({formatPaise(rtDep)}/bed)</span>
                            <span>{formatPaise(rtDep * sel.c)}</span>
                          </div>
                        );
                      })}
                      <div className="flex justify-between text-gray-600">
                        <span>Total security deposit</span>
                        <span>{formatPaise(securityDepositPaise)}</span>
                      </div>
                    </>
                  ) : securityDepositPaise > 0 ? (
                    <div className="flex justify-between text-gray-600">
                      <span>Security deposit{totalBedsSelected > 1 ? ` (${formatPaise(securityDepositPaise / totalBedsSelected)}/bed x ${totalBedsSelected})` : ''}</span>
                      <span>{formatPaise(securityDepositPaise)}</span>
                    </div>
                  ) : null}
                  {cleaningFeePaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Cleaning fee</span>
                      <span>{formatPaise(cleaningFeePaise)}</span>
                    </div>
                  )}
                  {maintenancePaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Maintenance ({Math.max(1, fullMonths)} mo)</span>
                      <span>{formatPaise(maintenancePaise)}</span>
                    </div>
                  )}
                  {insurancePaise > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>{listing?.insuranceType === 'PREMIUM' ? 'Premium Protection' : 'Micro-insurance'}</span>
                      <span>{formatPaise(insurancePaise)}</span>
                    </div>
                  )}
                  {gstPaise > 0 && (
                    <div className="flex justify-between text-gray-400">
                      <span>GST (18%)</span>
                      <span>{formatPaise(gstPaise)}</span>
                    </div>
                  )}
                  {isMonthly && !isCommercial && (
                    <p className="text-[10px] text-gray-400">Residential rent is GST-exempt</p>
                  )}
                  {/* Embedded trip-protection opt-in */}
                  {protectionQuote && (
                    <label className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs cursor-pointer hover:bg-orange-100 transition">
                      <input type="checkbox" checked={protectionOpted}
                        onChange={e => setProtectionOpted(e.target.checked)} className="mt-0.5 accent-orange-600" />
                      <span className="flex-1">
                        <span className="flex justify-between"><b>🛡️ Add Trip Protection</b><span className="font-medium">{formatPaise(protectionQuote.premiumPaise)}</span></span>
                        <span className="text-gray-500 block">{protectionQuote.coverageHighlights.slice(0, 2).join(' · ')}</span>
                      </span>
                    </label>
                  )}
                  <div className="flex justify-between font-bold text-base border-t pt-2">
                    <span>Total Payable</span>
                    <span>{formatPaise(totalPaise)}</span>
                  </div>

                  {/* Partial payment split — when host enabled and guest opted in */}
                  {isPG && listing?.payAtPropertyEnabled && paymentMode === 'PARTIAL_PREPAID' && (() => {
                    const pct = Math.min(50, Math.max(10, listing?.partialPrepaidPercent ?? 30));
                    const upfront = Math.round(totalPaise * pct / 100);
                    const due = totalPaise - upfront;
                    return (
                      <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 mt-2 space-y-1.5">
                        <p className="text-xs font-semibold text-orange-700 uppercase tracking-wider">Split payment ({pct}% upfront)</p>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-700">Pay now</span>
                          <span className="font-semibold text-orange-700">{formatPaise(upfront)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-700">Pay at check-in</span>
                          <span className="font-semibold text-gray-800">{formatPaise(due)}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {securityDepositPaise > 0 && (
                    <p className="text-[10px] text-gray-400 mt-1">
                      Includes {formatPaise(securityDepositPaise)} security deposit
                      ({listing?.depositType === 'REFUNDABLE' ? 'fully refundable at move-out' :
                        listing?.depositType === 'PARTIAL_REFUNDABLE' ? 'partially refundable' : 'non-refundable'})
                    </p>
                  )}
                </>
              )}

              {isPG && listing?.noticePeriodDays != null && (
                <p className="text-xs text-orange-600 mt-1">
                  Notice period: {listing.noticePeriodDays} days
                </p>
              )}
              {!booking && rooms > 1 && !isPG && !isMonthly && (
                <p className="text-xs text-gray-400 text-right">
                  {formatPaise(Math.round(totalPaise / (isHourly ? hours : nights)))} avg per {unitLabel} for {rooms} rooms
                </p>
              )}
              {securityDepositPaise > 0 ? (
                <p className="text-xs text-gray-400">Deposit {listing?.depositType === 'REFUNDABLE' ? 'refunded' : 'settled'} at move-out</p>
              ) : (
                <p className="text-xs text-gray-400">No deposit required</p>
              )}
            </div>

            {/* Cancellation policy */}
            <div className="border-t pt-3">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Cancellation Policy</p>
              <p className="text-sm text-gray-600 capitalize">
                {listing.cancellationPolicy?.toLowerCase() ?? 'Moderate'} cancellation
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {listing.cancellationPolicy === 'FREE'
                  ? 'Full refund until 48 hours before check-in, then 50%.'
                  : listing.cancellationPolicy === 'STRICT'
                    ? '50% refund until 48 hours before check-in, then none.'
                    : 'Full refund until 48 hours before check-in, 50% until 24 hours before, then none.'}
                {' '}No refund once the check-in time has passed.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it
export default function BookPage() {
  return (
    <Suspense fallback={null}>
      <BookPageContent />
    </Suspense>
  );
}
