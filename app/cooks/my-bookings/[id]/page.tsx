'use client';

import ContactCard from '@/components/ContactCard';
import { Suspense, useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { STAFF_ROLES } from '@/lib/staff-roles';
import { Stars, StarInput } from "@/components/reviews/Stars";
import { formatPaise, formatPaiseExact } from '@/lib/utils';
import PeopleAlsoBooked from '@/components/PeopleAlsoBooked';
import StorefrontBookedItems, { ReplyDeadline, storefrontLines, storefrontRequestInfo } from '@/components/StorefrontBookedItems';
import { isSiteVisitType, siteVisitOf, visitDateLabel } from '@/lib/site-visit';
import { driverRows } from '@/lib/driver-hire';
import { venueRows } from '@/lib/venue';
import { pujaPhoto } from '@/app/services/pandit/catalog';
import { cakePhoto } from '@/app/services/cake/catalog';
import { decorPhoto } from '@/app/services/decor/catalog';
import DriverTripPanel from '@/components/vendor/DriverTripPanel';
import DepositCard from '@/components/DepositCard';
import PaymentTimeline from '@/components/PaymentTimeline';
import RentalCheck from '@/components/RentalCheck';
import type { ChatMessage } from '@/types';

type TabKey = 'ingredients' | 'provider' | 'team' | 'otp' | 'pay' | 'rating';

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'ingredients', label: 'Ingredients', icon: '🛒' },
  { key: 'provider',    label: 'Provider',    icon: '🤝' },
  { key: 'team',        label: 'Your Team',   icon: '🧑‍🍳' },
  { key: 'otp',         label: 'Start OTP',   icon: '🔑' },
  { key: 'pay',         label: 'Payment',     icon: '💳' },
  { key: 'rating',      label: 'Rate',        icon: '⭐' },
];

// Legacy deep-links from emails/old screens land with ?event=chef. Map them
// to the renamed 'provider' tab so those links still work.
function normalizeTab(raw: string | null): TabKey {
  if (raw === 'chef') return 'provider';
  const valid: TabKey[] = ['ingredients', 'provider', 'team', 'otp', 'pay', 'rating'];
  return valid.includes(raw as TabKey) ? (raw as TabKey) : 'ingredients';
}

const STATUS_COLORS: Record<string, { label: string; color: string }> = {
  PENDING_PAYMENT: { label: 'Awaiting Payment', color: 'bg-yellow-100 text-yellow-700' },
  PENDING:         { label: 'Pending Chef',     color: 'bg-yellow-100 text-yellow-700' },
  INQUIRY:         { label: 'Not confirmed',    color: 'bg-yellow-100 text-yellow-700' },
  QUOTED:          { label: 'Quote Received',   color: 'bg-yellow-100 text-yellow-700' },
  CONFIRMED:       { label: 'Confirmed',        color: 'bg-green-100 text-green-700' },
  ADVANCE_PAID:    { label: 'Advance Paid',     color: 'bg-green-100 text-green-700' },
  IN_PROGRESS:     { label: 'In Progress',      color: 'bg-blue-100 text-blue-700' },
  COMPLETED:       { label: 'Completed',        color: 'bg-gray-100 text-gray-600' },
  CANCELLED:       { label: 'Cancelled',        color: 'bg-red-100 text-red-600' },
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function ChefBookingDetailPageContent() {
  const params = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const bookingId = params.id as string;
  const eventParam = normalizeTab(search.get('event'));

  const [booking, setBooking] = useState<any>(null);
  const [bookingKind, setBookingKind] = useState<'chef' | 'event' | null>(null);
  const [chef, setChef] = useState<any>(null);
  const [shoppingList, setShoppingList] = useState<any>(null);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');
  const [userId, setUserId] = useState('');
  const [tab, setTab] = useState<TabKey>(eventParam);

  // Secondary panel (chat + tracking)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showSecondary, setShowSecondary] = useState(false);
  // For event bookings assigned to a self-service vendor (pandit/decor/cake/
  // singer/staff), booking.chefId is null because the vendor is a PartnerVendor
  // row, not a ChefProfile. Resolve the vendor's userId from the active vendor
  // assignment so chat has someone to send to.
  const [vendorUserId, setVendorUserId] = useState<string | null>(null);
  const [vendor, setVendor] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Keep tab in sync with ?event= and vice versa
  useEffect(() => {
    if (eventParam && eventParam !== tab) setTab(eventParam);
  }, [eventParam]);

  function switchTab(key: TabKey) {
    setTab(key);
    router.replace(`/cooks/my-bookings/${bookingId}?event=${key}`, { scroll: false });
  }

  useEffect(() => {
    const t = localStorage.getItem('access_token') ?? '';
    // auth flow writes localStorage['user_id'] (snake_case); legacy callers
    // sometimes wrote 'userId' (camel) — accept either to avoid silent mismatches.
    const uid = localStorage.getItem('user_id') ?? localStorage.getItem('userId') ?? '';
    if (!t) { router.push('/auth?redirect=/cooks/my-bookings/' + bookingId); return; }
    setToken(t);
    setUserId(uid);
    load(t);
  }, [bookingId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function load(t: string) {
    setLoading(true);
    try {
      // Try chef-booking first, fall back to event-booking
      let bk: any = null;
      let kind: 'chef' | 'event' | null = null;
      try {
        bk = await api.getChefBookingById(bookingId);
        kind = 'chef';
      } catch {
        try {
          bk = await api.getEventBookingById(bookingId);
          kind = 'event';
        } catch {}
      }
      if (!bk) { setLoading(false); return; }
      setBooking(bk);
      setBookingKind(kind);

      // Parallel secondary fetches
      const chefId = bk.chefId;
      const menuId = bk.menuId || bk.menuPackageId;
      const guests = bk.guestsCount || bk.guestCount || 4;
      const [chefRes, shopRes, itemsRes, convos] = await Promise.all([
        chefId ? api.getChef(chefId).catch(() => null) : Promise.resolve(null),
        menuId ? api.getShoppingList(menuId, guests).catch(() => null) : Promise.resolve(null),
        menuId ? api.getMenuItems(menuId).catch(() => []) : Promise.resolve([]),
        api.getConversations(t).catch(() => []),
      ]);
      setChef(chefRes);
      setShoppingList(shopRes);
      setMenuItems(Array.isArray(itemsRes) ? itemsRes : []);

      const conv = (convos || []).find((c: any) => c.bookingId === bookingId);
      if (conv) {
        setConversationId(conv.id);
        const res = await api.getMessages(conv.id, t, 0).catch(() => null);
        const list = res?.content ?? res ?? [];
        setMessages(Array.isArray(list) ? list : []);
      }

      // If this is an event booking assigned to a vendor (no chefId), grab
      // the vendor's userId so chat knows who to send to.
      if (kind === 'event' && !bk.chefId) {
        try {
          const v = await api.getEventActiveVendor(bookingId, t);
          if (v) setVendor(v);
          if (v?.vendorUserId) setVendorUserId(v.vendorUserId);
        } catch { /* no vendor yet — chat just shows the empty state */ }
      }
    } finally { setLoading(false); }
  }

  async function handleSend() {
    if (!newMessage.trim() || !token || sending) return;
    const recipientId = booking?.chefId || vendorUserId || '';
    if (!recipientId) {
      alert('No provider assigned to this booking yet — chat unavailable.');
      return;
    }
    setSending(true);
    try {
      await api.sendMessage({
        listingId: bookingId,
        recipientId,
        bookingId: bookingId,
        content: newMessage.trim(),
      }, token);
      setNewMessage('');
      if (conversationId) {
        const res = await api.getMessages(conversationId, token, 0).catch(() => null);
        const list = res?.content ?? res ?? [];
        setMessages(Array.isArray(list) ? list : []);
      }
    } catch (e: any) {
      alert(e.message || 'Failed to send');
    } finally { setSending(false); }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-500 mb-4">Booking not found.</p>
          <Link href="/cooks/my-bookings" className="text-orange-500 hover:underline">← Back to my bookings</Link>
        </div>
      </div>
    );
  }

  const status = STATUS_COLORS[booking.status || ''] || { label: booking.status || 'Unknown', color: 'bg-gray-100 text-gray-600' };
  const totalPaise   = booking.totalAmountPaise   ?? 0;
  const advancePaise = booking.advanceAmountPaise ?? 0;
  const balancePaise = booking.balanceAmountPaise ?? (totalPaise - advancePaise);
  const isChef = bookingKind === 'chef';
  const menuId = booking.menuId || booking.menuPackageId;

  // Chat header label — prefer the real provider name, else a service-aware
  // noun (pandit / cook / baker / decorator …), else a generic fallback so a
  // pandit/decor/cake booking never reads "Chat with chef".
  const chatProviderName: string = chef?.name || vendor?.vendorBusinessName || booking.vendorBusinessName || booking.chefName || '';
  const chatPartnerNoun = partnerNounFromBooking(booking);
  const chatLabel = chatProviderName
    ? `Chat with ${chatProviderName}`
    : (chatPartnerNoun === 'cook' && bookingKind === 'event'
        ? 'Chat with your service provider'
        : `Chat with your ${chatPartnerNoun}`);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-4 flex-wrap gap-2">
          <div>
            <Link href="/cooks/my-bookings" className="text-sm text-orange-500 hover:underline mb-1 inline-block">← My Bookings</Link>
            <h1 className="text-2xl font-bold text-gray-900">{isChef ? 'Service Booking' : 'Event Booking'}</h1>
            {booking.bookingRef && <p className="text-xs text-gray-500 mt-1">Ref: {booking.bookingRef}</p>}
          </div>
          <span className={`text-xs font-medium px-3 py-1 rounded-full ${status.color}`}>{status.label}</span>
        </div>

        {/* Request-first storefront booking: waiting for the vendor / payment link */}
        {(() => {
          const sq = storefrontRequestInfo(booking);
          if (!sq) return null;
          const sv = siteVisitOf(booking.menuDescription);
          let svType: string | undefined;
          try { svType = JSON.parse(booking.menuDescription || '{}')?.type; } catch { /* legacy */ }
          if (booking.status === 'INQUIRY' && isSiteVisitType(svType)) {
            return (
              <div className="mb-4 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                {sv.date ? (
                  <>
                    <p className="font-semibold">📏 {sq.vendor} will visit on {visitDateLabel(sv.date)}{sv.time ? ` at ${sv.time}` : ''}</p>
                    {sv.note && <p className="text-xs mt-0.5">“{sv.note}”</p>}
                    <p className="text-xs mt-0.5">After measuring, they&apos;ll send you the final price. You pay the 10% advance only if you accept it.</p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Request sent to {sq.vendor}</p>
                    <p className="text-xs mt-0.5">They&apos;ll call to fix a site visit, measure, then send you the final price. Nothing to pay yet.</p>
                  </>
                )}
              </div>
            );
          }
          if (booking.status === 'INQUIRY') {
            return (
              <div className="mb-4 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                <p className="font-semibold">Request sent to {sq.vendor}</p>
                <p className="text-xs mt-0.5">They&apos;ll review it and confirm the price. You&apos;ll get a link by email, SMS and here to pay the advance. Nothing to pay yet.</p>
                <div className="text-xs"><ReplyDeadline at={vendor?.respondBy} /></div>
              </div>
            );
          }
          if (booking.status === 'CONFIRMED' && sq.quote) {
            const priced = sq.quote.listedPaise > 0;   // quote-only requests have no earlier price
            const changed = priced && sq.quote.quotedPaise !== sq.quote.listedPaise;
            return (
              <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900 flex items-center justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {sq.vendor} {priced ? 'accepted your request' : `sent a quote of ${formatPaise(sq.quote.quotedPaise)}`}{changed ? <> at {formatPaise(sq.quote.quotedPaise)} <span className="line-through text-gray-400 font-normal">{formatPaise(sq.quote.listedPaise)}</span></> : null}
                  </p>
                  {sq.quote.note && <p className="text-xs text-gray-700 mt-0.5">Vendor&apos;s note: “{sq.quote.note}”</p>}
                  {siteVisitOf(booking.menuDescription).workStartDate && (
                    <p className="text-xs text-gray-700 mt-0.5">🛠️ Work starts {visitDateLabel(siteVisitOf(booking.menuDescription).workStartDate)}</p>
                  )}
                </div>
                <Link href={`/cooks/my-bookings?pay=${booking.id}`}
                  className="shrink-0 text-sm font-semibold bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg">
                  Pay {formatPaise(advancePaise)} advance
                </Link>
              </div>
            );
          }
          return null;
        })()}

        <DepositCard booking={booking} viewer="customer" />
        {(booking.eventType === 'APPLIANCE_RENTAL' || booking.depositPaise > 0) && (
          <RentalCheck owner={{ bookingId }} viewer="customer"
            onSettled={() => setBooking((prev: any) => ({ ...prev, depositStatus: 'REFUND_REQUESTED' }))} />
        )}

        {/* Swiggy-style tracking — visible while the booking is active */}
        {['CONFIRMED', 'ADVANCE_PAID', 'IN_PROGRESS', 'COMPLETED'].includes(booking.status) && (
          <TrackingPanel
            bookingId={bookingId}
            booking={booking}
            bookingKind={bookingKind}
            chef={chef}
            vendor={vendor}
            onBookingUpdated={(bk) => setBooking((prev: any) => ({ ...prev, ...bk }))}
          />
        )}

        {/* Bespoke vendor chip — only renders if the booking has an assigned vendor */}
        <VendorChip bookingId={bookingId} token={token} request={booking.status === 'INQUIRY' && !!storefrontRequestInfo(booking)} />


        {/* Tabs — Pay/Rate/OTP-content are customer-only actions. When a vendor
            opens this page, hide Pay/Rate entirely (they have no business here)
            and keep OTP visible only as a 🔒 placeholder (handled inside OtpTab). */}
        {(() => {
          const isCustomerViewer = !!userId && booking.customerId && userId === booking.customerId;
          // Service bookings (singer, decor, cake, …) show booking details, not ingredients, in the first tab.
          const isServiceBooking = (() => {
            try {
              const t = booking.menuDescription ? JSON.parse(booking.menuDescription)?.type : null;
              return ['LIVE_MUSIC', 'EVENT_DECOR', 'DESIGNER_CAKE', 'CAKE_DESIGNER', 'PANDIT_PUJA', 'STAFF_HIRE', 'APPLIANCE_RENTAL', 'DRIVER_HIRE', 'VENUE', 'TENT_HOUSE', 'MEHENDI', 'MAKEUP_ARTIST', 'CARPENTER', 'INTERIOR_DESIGNER'].includes(t);
            } catch { return false; }
          })();
          const visibleTabs = TABS
            .filter(t => isCustomerViewer || (t.key !== 'pay' && t.key !== 'rating'))
            .map(t => (t.key === 'ingredients' && isServiceBooking ? { ...t, label: 'Details', icon: '📋' } : t));
          // If user landed on a hidden tab via deep-link, snap back to ingredients
          if (!visibleTabs.find(t => t.key === tab)) {
            // Defer to next tick to avoid setState during render
            setTimeout(() => setTab('ingredients'), 0);
          }
          return (
        <div className="bg-white rounded-xl border overflow-hidden mb-6">
          <div className="flex overflow-x-auto border-b">
            {visibleTabs.map(t => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => switchTab(t.key)}
                  className={`flex-1 min-w-[120px] px-4 py-3 text-sm font-semibold transition whitespace-nowrap ${
                    active ? 'text-orange-600 border-b-2 border-orange-500 bg-orange-50/50' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <span className="mr-1">{t.icon}</span>{t.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6">
            {tab === 'ingredients' && (
              <IngredientsTab
                menuItems={menuItems}
                shoppingList={shoppingList}
                guests={booking.guestsCount || booking.guestCount || 0}
                menuName={booking.menuName || shoppingList?.menuName}
                menuDescription={booking.menuDescription}
                addonsJson={booking.addonsJson}
                appliancesJson={booking.appliancesJson}
                crockeryJson={booking.crockeryJson}
                servicesJson={booking.servicesJson}
              />
            )}
            {tab === 'provider'    && <ChefTab chef={chef} booking={booking} vendor={vendor} />}
            {tab === 'team'        && <TeamTab booking={booking} bookingKind={bookingKind} token={token} vendor={vendor} />}
            {tab === 'otp'         && <OtpTab booking={booking} chef={chef} userId={userId} />}
            {tab === 'pay'         && <PayTab
                                        booking={booking}
                                        bookingKind={bookingKind}
                                        token={token}
                                        totalPaise={totalPaise}
                                        advancePaise={advancePaise}
                                        balancePaise={balancePaise}
                                        onRefresh={() => load(token)}
                                      />}
            {tab === 'pay' && bookingKind && <PaymentTimeline booking={booking} kind={bookingKind} />}
            {tab === 'rating'      && <RatingTab
                                        booking={booking}
                                        bookingKind={bookingKind}
                                        token={token}
                                        onRefresh={() => load(token)}
                                      />}
          </div>
        </div>
          );
        })()}

        {/* Collapsible chat panel (map now lives in the TrackingPanel above) */}
        <div className="bg-white rounded-xl border">
          <button
            onClick={() => setShowSecondary(s => !s)}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50"
          >
            <span className="text-sm font-bold text-gray-900">💬 {chatLabel}</span>
            <span className="text-gray-400 text-xs">{showSecondary ? 'Hide' : 'Show'}</span>
          </button>
          {showSecondary && (
            <div className="border-t flex flex-col" style={{ height: '340px' }}>
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                {messages.length === 0 ? (
                  <p className="text-center text-gray-400 text-sm py-8">No messages yet. Say hello!</p>
                ) : messages.map(msg => {
                  const isMine = msg.senderId === userId;
                  return (
                    <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${
                        isMine ? 'bg-orange-500 text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                      }`}>
                        <p className="text-sm">{msg.content}</p>
                        <p className={`text-[10px] mt-0.5 ${isMine ? 'text-orange-200' : 'text-gray-400'}`}>{formatTime(msg.createdAt)}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
              <div className="px-3 py-2 border-t flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={e => setNewMessage(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
                  placeholder="Type a message..."
                  className="flex-1 border rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400"
                />
                <button
                  onClick={handleSend}
                  disabled={!newMessage.trim() || sending}
                  className="bg-orange-500 text-white rounded-xl px-4 py-2 hover:bg-orange-600 transition disabled:opacity-50 text-sm font-semibold"
                >
                  Send
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <PeopleAlsoBooked />
    </div>
  );
}

/* ────── Service-only booking details (cake / decor / singer / pandit / staff / appliance) ────── */
function ServiceBookingDetails({ md }: { md: any }) {
  const Section = ({ title, icon, children }: { title: string; icon: string; children: any }) => (
    <div className="mb-6">
      <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-3 flex items-center gap-2">
        <span>{icon}</span>{title}
      </h3>
      {children}
    </div>
  );
  const Row = ({ label, value }: { label: string; value: any }) =>
    value === undefined || value === null || value === '' ? null : (
      <div className="flex justify-between gap-3 py-1.5 border-b border-dashed border-gray-100 last:border-0">
        <span className="text-sm text-gray-500">{label}</span>
        <span className="text-sm font-medium text-gray-900 text-right">{value}</span>
      </div>
    );

  let title = 'Order Details';
  let icon = '📋';
  let photoUrl: string | undefined;
  const rows: Array<[string, any]> = [];

  switch (md.type) {
    case 'DESIGNER_CAKE':
    case 'CAKE_DESIGNER':
      title = 'Cake Details'; icon = '🎂';
      photoUrl = cakePhoto(md);
      rows.push(['Design',         md.cakeLabel]);
      rows.push(['Weight',         md.weight]);
      rows.push(['Tier',           md.tier]);
      rows.push(['Flavour',        md.flavour]);
      rows.push(['Eggless',        md.eggless == null ? null : (md.eggless ? 'Yes' : 'No')]);
      rows.push(['Message on cake', md.messageOnCake ? `"${md.messageOnCake}"` : null]);
      break;
    case 'LIVE_MUSIC':
      title = 'Performance Details'; icon = '🎤';
      rows.push(['Genre',           md.genreLabel]);
      rows.push(['Sound equipment', md.preference === 'WITH_SOUND' ? 'Included' : md.preference === 'WITHOUT_SOUND' ? 'Customer arranges' : md.preference]);
      rows.push(['Performance',     md.performanceHours ? `${md.performanceHours} hrs` : null]);
      rows.push(['Occasion',        md.occasionLabel || md.occasion]);
      break;
    case 'EVENT_DECOR':
      title = 'Decor Details'; icon = '🌸';
      photoUrl = decorPhoto(md);
      rows.push(['Theme',  md.decorLabel]);
      rows.push(['Tier',   md.decorTier]);
      rows.push(['Setup',  md.setupHours ? `${md.setupHours} hrs` : null]);
      if (Array.isArray(md.inclusions) && md.inclusions.length) {
        rows.push(['Inclusions', md.inclusions.join(', ')]);
      }
      break;
    case 'PANDIT_PUJA':
      title = 'Puja Details'; icon = '🪔';
      photoUrl = pujaPhoto(md);
      rows.push(['Puja',          md.pujaLabel]);
      rows.push(['Tier',          md.pujaTier]);
      rows.push(['Language',      md.language]);
      rows.push(['Duration',      md.durationHours ? `${md.durationHours} hrs` : null]);
      rows.push(['Gotra',         md.gotra]);
      rows.push(['Sankalp names', md.familyNames]);
      if (Array.isArray(md.inclusions) && md.inclusions.length) {
        rows.push(['Inclusions', md.inclusions.join(', ')]);
      }
      if (Array.isArray(md.samagri) && md.samagri.length) {
        rows.push(['Samagri kit', md.samagri.join(', ')]);
      }
      break;
    case 'STAFF_HIRE':
      title = 'Staff Details'; icon = '🧑‍🍳';
      rows.push(['Role',     md.roleLabel]);
      rows.push(['Count',    md.count != null ? String(md.count) : null]);
      rows.push(['Hours',    md.hours ? `${md.hours} hrs` : null]);
      rows.push(['Occasion', md.occasionLabel || md.occasion]);
      break;
    case 'APPLIANCE_RENTAL':
      title = 'Appliance Rental'; icon = '🍳';
      rows.push(['Rental days', md.rentalDays != null ? String(md.rentalDays) : null]);
      rows.push(['Delivery',    md.deliveryDate]);
      rows.push(['Pickup',      md.pickupDate]);
      break;
    case 'TENT_HOUSE':
      title = 'Tent House'; icon = '⛺';
      break;
    case 'MEHENDI':
      title = 'Mehndi'; icon = '🌿';
      break;
    case 'MAKEUP_ARTIST':
      title = 'Makeup'; icon = '💄';
      break;
    case 'CARPENTER':
      title = 'Carpentry'; icon = '🪚';
      break;
    case 'INTERIOR_DESIGNER':
      title = 'Interiors'; icon = '🛋️';
      break;
    case 'VENUE':
      title = 'Venue Booking'; icon = '🏛️';
      for (const r of venueRows(md)) rows.push(r);
      if (md.quote?.note) rows.push(['Note from the venue', md.quote.note]);
      break;
    case 'DRIVER_HIRE':
      title = 'Driver Details'; icon = '🚗';
      for (const r of driverRows(md)) rows.push(r);
      if (md.partnerQuote) {
        if (md.estKm != null && md.trip?.service === 'WITH_CAR') rows.push(['Estimated km', String(md.estKm)]);
        rows.push(['Not included', md.trip?.service === 'WITH_CAR' ? 'Tolls, parking, permits (at actuals)' : 'Fuel, tolls, parking (paid by you)']);
      } else {
        rows.push(['Not included', 'Fuel, tolls, parking (paid by you)']);
      }
      break;
  }

  // Driver partner trips: estimate, then the odometer-based final bill.
  if (md.type === 'DRIVER_HIRE' && md.partnerQuote) {
    return (
      <div>
        <Section title={md.businessName ? `Trip with ${md.businessName}` : title} icon={icon}>
          <div className="bg-white border rounded-xl p-4">
            {rows.map(([k, v]) => <Row key={k} label={k} value={v} />)}
          </div>
        </Section>
        <DriverTripPanel booking={{ menuDescription: JSON.stringify(md), status: '' }} vendor={false} />
      </div>
    );
  }

  const breakdown = md.breakdown || {};

  // Direct storefront bookings: show what was booked + the customer's choices per item.
  if (storefrontLines(md).length > 0) {
    return (
      <div>
        <Section title={md.businessName ? `Booked with ${md.businessName}` : 'Your booking'} icon={icon}>
          <StorefrontBookedItems md={md} />
        </Section>
        {breakdown.total != null && (
          <Section title="Pricing breakdown" icon="₹">
            <div className="bg-white border rounded-xl p-4 text-sm space-y-1.5">
              <div className="flex justify-between font-bold">
                <span>Total</span><span>₹{(breakdown.total / 100).toLocaleString('en-IN')}</span>
              </div>
              {breakdown.advance > 0 && (
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Advance</span><span>₹{(breakdown.advance / 100).toLocaleString('en-IN')}</span>
                </div>
              )}
              {breakdown.balance > 0 && (
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Balance to the vendor</span><span>₹{(breakdown.balance / 100).toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>
          </Section>
        )}
      </div>
    );
  }

  return (
    <div>
      {photoUrl && (
        <div className="mb-5 rounded-2xl overflow-hidden border bg-gray-100 aspect-video max-w-md">
          <img src={photoUrl} alt={title} className="w-full h-full object-cover" loading="lazy"
               onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        </div>
      )}
      <Section title={title} icon={icon}>
        <div className="bg-white border rounded-xl p-4">
          {rows.length > 0 ? rows.map(([k, v]) => <Row key={k} label={k} value={v} />)
            : <p className="text-sm text-gray-400">Booking details not available.</p>}
        </div>
      </Section>
      {(breakdown.total || breakdown.advance || breakdown.balance || breakdown.gst) && (
        <Section title="Pricing breakdown" icon="₹">
          <div className="bg-white border rounded-xl p-4 text-sm space-y-1.5">
            {breakdown.serviceCharges != null && <Row label="Service charges" value={`₹${(breakdown.serviceCharges / 100).toLocaleString('en-IN')}`} />}
            {breakdown.driverFee      != null && <Row label="Driver fee" value={`₹${(breakdown.driverFee / 100).toLocaleString('en-IN')}`} />}
            {breakdown.luxurySurcharge > 0 && <Row label="Luxury car" value={`+ ₹${(breakdown.luxurySurcharge / 100).toLocaleString('en-IN')}`} />}
            {breakdown.nightCharges   > 0 && <Row label={md.mode === 'OUTSTATION' ? 'Night allowance' : 'Night charge'} value={`+ ₹${(breakdown.nightCharges / 100).toLocaleString('en-IN')}`} />}
            {breakdown.weightBase     != null && <Row label="Weight base"     value={`₹${(breakdown.weightBase / 100).toLocaleString('en-IN')}`} />}
            {breakdown.tierAdd        != null && breakdown.tierAdd > 0 && <Row label="Tier surcharge" value={`+ ₹${(breakdown.tierAdd / 100).toLocaleString('en-IN')}`} />}
            {breakdown.egglessAdd     != null && breakdown.egglessAdd > 0 && <Row label="Eggless surcharge" value={`+ ₹${(breakdown.egglessAdd / 100).toLocaleString('en-IN')}`} />}
            {breakdown.discount       != null && breakdown.discount > 0 && <Row label="Discount" value={`− ₹${(breakdown.discount / 100).toLocaleString('en-IN')}`} />}
            {breakdown.gst            != null && <Row label="GST" value={`₹${(breakdown.gst / 100).toLocaleString('en-IN')}`} />}
            {breakdown.total          != null && (
              <div className="flex justify-between pt-2 mt-2 border-t font-bold">
                <span>Total</span>
                <span>₹{(breakdown.total / 100).toLocaleString('en-IN')}</span>
              </div>
            )}
            {breakdown.advance        != null && breakdown.advance > 0 && (
              <div className="flex justify-between text-xs text-gray-500">
                <span>Advance ({Math.round((breakdown.advance / breakdown.total) * 100)}%)</span>
                <span>₹{(breakdown.advance / 100).toLocaleString('en-IN')}</span>
              </div>
            )}
            {breakdown.balance        != null && breakdown.balance > 0 && (
              <div className="flex justify-between text-xs text-gray-500">
                <span>Balance on delivery</span>
                <span>₹{(breakdown.balance / 100).toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

/* ────── Tab: Ingredients ────── */
function IngredientsTab({ menuItems, shoppingList, guests, menuName, menuDescription, addonsJson, appliancesJson, crockeryJson, servicesJson }: {
  menuItems: any[]; shoppingList: any; guests: number; menuName?: string; menuDescription?: string;
  addonsJson?: string; appliancesJson?: string; crockeryJson?: string; servicesJson?: string;
}) {
  // Service-only bookings (singer / decor / cake / pandit / staff / appliance)
  // don't have an ingredients shopping list — render their booking details
  // instead of the empty cooking-themed sections.
  let parsedMd: any = null;
  try { if (menuDescription) parsedMd = JSON.parse(menuDescription); } catch {}
  const SERVICE_TYPES = new Set(['LIVE_MUSIC', 'EVENT_DECOR', 'DESIGNER_CAKE', 'CAKE_DESIGNER', 'PANDIT_PUJA', 'STAFF_HIRE', 'APPLIANCE_RENTAL', 'DRIVER_HIRE', 'VENUE', 'TENT_HOUSE', 'MEHENDI', 'MAKEUP_ARTIST', 'CARPENTER', 'INTERIOR_DESIGNER']);
  if (parsedMd?.type && SERVICE_TYPES.has(parsedMd.type)) {
    return <ServiceBookingDetails md={parsedMd} />;
  }

  let services: Array<{ key: string; label: string; range?: string; notes?: string }> = [];
  try { if (servicesJson) services = JSON.parse(servicesJson); } catch {}
  const categories = shoppingList?.categories ?? [];

  // Chef bookings store appliances_json / crockery_json as JSON arrays of strings.
  // Event bookings still use addons_json { appliances, crockery }.
  let addons: any = null;
  try { if (addonsJson) addons = JSON.parse(addonsJson); } catch {}
  let chefApp: string[] = [];
  let chefCro: string[] = [];
  try { if (appliancesJson) chefApp = JSON.parse(appliancesJson); } catch {}
  try { if (crockeryJson)   chefCro = JSON.parse(crockeryJson);   } catch {}

  const appliances: string[] = chefApp.length ? chefApp : (addons?.appliances || []);
  const crockery: string[]   = chefCro.length ? chefCro : (addons?.crockery   || (guests ? [`${guests} × plates`, `${guests} × tumblers`, `${guests} × cutlery set`] : []));

  const Section = ({ title, icon, children }: { title: string; icon: string; children: any }) => (
    <div className="mb-6">
      <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide mb-3 flex items-center gap-2">
        <span>{icon}</span>{title}
      </h3>
      {children}
    </div>
  );

  return (
    <div>
      <Section title="Menu" icon="🍽️">
        {menuName && <p className="font-semibold text-gray-800 mb-2">{menuName}</p>}
        {menuDescription && <p className="text-sm text-gray-600 mb-3 whitespace-pre-wrap">{menuDescription}</p>}
        {menuItems.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {menuItems.map((m: any) => (
              <li key={m.id} className="flex items-center gap-2 text-sm text-gray-700">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                {m.name || m.dishName || m.itemName}
                {m.category && <span className="text-xs text-gray-400">({m.category})</span>}
              </li>
            ))}
          </ul>
        ) : (!menuDescription && !menuName) && (
          <p className="text-sm text-gray-400">Menu details not available.</p>
        )}
      </Section>

      <Section title="Appliances" icon="🔥">
        {appliances.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {appliances.map((a, i) => (
              <li key={i} className="text-xs px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">{a}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Standard kitchen setup expected (gas stove, utensils, basic tools).</p>
        )}
      </Section>

      <Section title="Crockery" icon="🍽">
        {crockery.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {crockery.map((c, i) => (
              <li key={i} className="text-xs px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">{c}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Crockery list not specified.</p>
        )}
      </Section>

      {services.length > 0 && (
        <Section title="Additional Services" icon="✨">
          <ul className="space-y-2">
            {services.map((s, i) => (
              <li key={i} className="flex items-start justify-between border rounded-lg px-3 py-2">
                <div>
                  <p className="text-sm font-semibold text-gray-800">{s.label}</p>
                  {s.notes && <p className="text-xs text-gray-500 mt-0.5">{s.notes}</p>}
                </div>
                {s.range && <span className="text-[11px] text-gray-500 font-semibold whitespace-nowrap">{s.range}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Ingredients" icon="🛒">
        {categories.length === 0 ? (
          <p className="text-sm text-gray-400">Shopping list unavailable. The cook will handle procurement.</p>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-gray-500">Estimated for {shoppingList?.guestCount || guests} guests</p>
            {categories.map((cat: any, ci: number) => (
              <div key={ci} className="border rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 border-b text-xs font-semibold uppercase tracking-wide text-gray-700">{cat.category}</div>
                <ul className="divide-y">
                  {cat.items.map((it: any, i: number) => (
                    <li key={i} className="px-3 py-2 flex items-center justify-between text-sm">
                      <span className="text-gray-800">
                        {it.name}
                        {it.isOptional && <span className="ml-2 text-[10px] text-gray-400 uppercase">optional</span>}
                      </span>
                      <span className="text-gray-600 font-mono text-xs">
                        {it.totalQuantity} {it.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

/* ────── Tab: Chef profile ────── */
function ChefTab({ chef, booking, vendor }: { chef: any; booking: any; vendor?: any }) {
  // Vendor-fulfilled bookings (pandit/decor/cake/singer/staff) have no ChefProfile —
  // render the assigned PartnerVendor's profile instead of the "not available" state.
  if (!chef && vendor) {
    const noun = partnerNounFromBooking(booking);
    const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
    const name = vendor.vendorBusinessName || booking.chefName || `Your ${noun}`;
    const rating = vendor.vendorRatingAvg != null ? Number(vendor.vendorRatingAvg) : null;
    const STATUS_LABEL: Record<string, string> = { ASSIGNED: 'Assigned', CONFIRMED: 'Confirmed', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };
    return (
      <div>
        <div className="flex items-start gap-4 mb-5">
          <div className="w-20 h-20 rounded-full bg-orange-100 flex items-center justify-center text-2xl font-bold text-orange-600">
            {(name || '?').charAt(0).toUpperCase()}
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-gray-900">{name}</h3>
            <p className="text-sm text-gray-500 mt-0.5">{Noun}{vendor.vendorCity ? ` · ${vendor.vendorCity}` : ''}</p>
            <div className="flex items-center gap-3 mt-2 text-sm flex-wrap">
              {rating != null && rating > 0 && (
                <span className="font-semibold text-gray-800">
                  ⭐ {rating.toFixed(1)}
                  {vendor.vendorRatingCount != null && vendor.vendorRatingCount > 0 && (
                    <span className="font-normal text-gray-500"> ({vendor.vendorRatingCount} review{vendor.vendorRatingCount === 1 ? '' : 's'})</span>
                  )}
                </span>
              )}
              {/* Only show jobs when the vendor has actually completed some — "0 jobs" reads as a red flag next to a rating */}
              {vendor.vendorJobsCompleted != null && vendor.vendorJobsCompleted > 0 && <span className="text-gray-500">{vendor.vendorJobsCompleted} job{vendor.vendorJobsCompleted === 1 ? '' : 's'} completed</span>}
              {vendor.status && <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{STATUS_LABEL[vendor.status] || vendor.status}</span>}
            </div>
          </div>
        </div>
        <ContactCard viewer="customer" phone={vendor.vendorPhone} email={vendor.vendorEmail}
          closed={['COMPLETED', 'CANCELLED'].includes(booking?.status)} />
        {vendor.vendorSlug && (
          <Link href={`/services/storefront/${vendor.vendorSlug}`} className="inline-block mt-4 text-sm text-orange-600 font-semibold hover:underline">
            View full profile &amp; reviews →
          </Link>
        )}
      </div>
    );
  }

  if (!chef) {
    // No ChefProfile and no assigned vendor yet — service-aware placeholder.
    const noun = partnerNounFromBooking(booking);
    const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
    const assignedName = booking.chefName || booking.vendorBusinessName;
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 mb-3">{Noun} profile not available yet.</p>
        {assignedName && <p className="text-sm text-gray-700">Assigned: <strong>{assignedName}</strong></p>}
      </div>
    );
  }
  return (
    <div>
      <div className="flex items-start gap-4 mb-5">
        {chef.profilePhotoUrl ? (
          <img src={chef.profilePhotoUrl} alt={chef.name} className="w-20 h-20 rounded-full object-cover" />
        ) : (
          <div className="w-20 h-20 rounded-full bg-orange-100 flex items-center justify-center text-2xl font-bold text-orange-600">
            {(chef.name || '?').charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex-1">
          <h3 className="text-lg font-bold text-gray-900">{chef.name}</h3>
          {chef.bio && <p className="text-sm text-gray-600 mt-1">{chef.bio}</p>}
          <div className="flex items-center gap-4 mt-2 text-sm">
            {chef.rating != null && <span className="font-semibold text-gray-800">⭐ {Number(chef.rating).toFixed(1)}</span>}
            {chef.reviewCount != null && <span className="text-gray-500">({chef.reviewCount} reviews)</span>}
            {chef.totalBookings != null && <span className="text-gray-500">• {chef.totalBookings} bookings</span>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-sm">
        {chef.yearsExperience != null && (
          <div className="border rounded-lg p-3"><p className="text-xs text-gray-500">Experience</p><p className="font-semibold text-gray-800">{chef.yearsExperience} yrs</p></div>
        )}
        {chef.city && (
          <div className="border rounded-lg p-3"><p className="text-xs text-gray-500">City</p><p className="font-semibold text-gray-800">{chef.city}</p></div>
        )}
        {chef.specialties && (
          <div className="border rounded-lg p-3 col-span-2"><p className="text-xs text-gray-500">Specialties</p><p className="font-semibold text-gray-800 text-sm">{chef.specialties}</p></div>
        )}
      </div>

      <Link href={`/cooks/${chef.id}`} className="inline-block text-sm text-orange-600 font-semibold hover:underline">
        View full profile →
      </Link>
    </div>
  );
}

/**
 * Map the menuDescription.type discriminator to a human partner noun used
 * across the OTP tab — keeps the copy correct whether the booking is for a
 * cook, pandit, cake designer, decor, singer, staff, or appliance rental.
 */
function partnerNounFromBooking(booking: any): string {
  try {
    const md = booking?.menuDescription ? JSON.parse(booking.menuDescription) : null;
    const t = md?.type as string | undefined;
    switch (t) {
      case 'PANDIT_PUJA':      return 'pandit';
      case 'CAKE_DESIGNER':
      case 'DESIGNER_CAKE':    return 'cake designer';
      case 'EVENT_DECOR':      return 'decor partner';
      case 'LIVE_MUSIC':       return 'performer';
      case 'STAFF_HIRE':       return 'staffing partner';
      case 'APPLIANCE_RENTAL': return 'rental partner';
      case 'DRIVER_HIRE':      return 'driver';
      case 'VENUE':            return 'venue';
      case 'TENT_HOUSE':       return 'tent house';
      case 'MEHENDI':          return 'mehndi artist';
      case 'MAKEUP_ARTIST':    return 'makeup artist';
      case 'CARPENTER':        return 'carpenter';
      case 'INTERIOR_DESIGNER': return 'interior designer';
      case 'COOK':
      case 'CHEF':             return 'cook';
      default:                  return 'cook';
    }
  } catch { return 'cook'; }
}

/* ────── Tab: Start-Job OTP ────── */
function OtpTab({ booking, chef, userId }: { booking: any; chef: any; userId: string }) {
  const [copied, setCopied] = useState(false);
  const otp = booking.startJobOtp;
  const jobStarted = booking.jobStartedAt;
  const partner = partnerNounFromBooking(booking);
  const partnerPhone: string = chef?.phone || booking.chefPhone || booking.vendorPhone || '';
  const partnerName: string = chef?.name || booking.chefName || booking.vendorBusinessName || `your ${partner}`;

  // The OTP exists to prove the provider is physically with the customer.
  // If the viewer is NOT the customer (i.e., the vendor opened this page),
  // we MUST hide the OTP — otherwise they could enter it from anywhere and
  // defeat the purpose. Vendors enter OTP via their own dashboard input.
  const isCustomer = !!userId && booking.customerId && userId === booking.customerId;
  if (!isCustomer && !jobStarted) {
    return (
      <div className="text-center py-10 max-w-sm mx-auto">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gray-100 text-gray-500 text-2xl mb-3">🔒</div>
        <h3 className="text-base font-semibold text-gray-800 mb-1">OTP visible to the customer only</h3>
        <p className="text-sm text-gray-500">
          When you arrive on site, ask the customer for the start-job OTP and enter it on
          your <Link href="/vendor/dashboard" className="text-orange-500 hover:underline">vendor dashboard</Link> to start the job.
        </p>
      </div>
    );
  }

  function copy() {
    if (!otp) return;
    navigator.clipboard?.writeText(otp);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  // wa.me requires digits only, no '+' or spaces. Indian numbers may arrive as '+91xxx' or '91xxx' or '9xxx' (10-digit).
  const waPhone = partnerPhone.replace(/\D/g, '').replace(/^0+/, '');
  const waNumber = waPhone.length === 10 ? `91${waPhone}` : waPhone;
  const shareMsg = otp
    ? `Hi ${partnerName}, my BhramanKaro start-job OTP is *${otp}*. Please enter this when you arrive to begin the job. Booking ref: ${booking.bookingRef ?? ''}.`
    : '';
  const waLink = otp && waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(shareMsg)}`
    : '';
  const smsLink = otp && partnerPhone
    ? `sms:${partnerPhone}?body=${encodeURIComponent(shareMsg)}`
    : '';

  if (jobStarted) {
    return (
      <div className="text-center py-10">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 text-green-600 text-3xl mb-3">✓</div>
        <h3 className="text-lg font-bold text-gray-900 mb-1">Job started</h3>
        <p className="text-sm text-gray-500">{partnerName} began work at {new Date(jobStarted).toLocaleString('en-IN')}</p>
      </div>
    );
  }

  if (!otp) {
    const status: string = booking.status || '';
    let reason = `OTP will be generated once the ${partner} accepts your booking.`;
    if (status === 'PENDING_PAYMENT')         reason = `Pay the advance first — your OTP is issued the moment the ${partner} confirms after payment.`;
    else if (status === 'PENDING')            reason = `Waiting for the ${partner} to accept your booking. Your start-job OTP appears here as soon as they do.`;
    else if (status === 'INQUIRY')            reason = `${partner.charAt(0).toUpperCase() + partner.slice(1)} is reviewing your event details and will send a quote. OTP appears after you pay the advance and they confirm.`;
    else if (status === 'QUOTED')             reason = `Quote received — pay the 60% advance to lock in the date. OTP appears as soon as the ${partner} confirms after payment.`;
    else if (status === 'CONFIRMED')          reason = 'Generating your start-job OTP — refresh in a moment. If it doesn\'t appear, contact support.';
    else if (status === 'CANCELLED')          reason = 'This booking was cancelled, so no OTP will be issued.';
    return (
      <div className="text-center py-10 max-w-sm mx-auto">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-100 text-amber-600 text-2xl mb-3">⏳</div>
        <h3 className="text-base font-bold text-gray-900 mb-1">Not yet</h3>
        <p className="text-sm text-gray-500">{reason}</p>
      </div>
    );
  }

  return (
    <div className="text-center py-6">
      <p className="text-xs uppercase tracking-widest text-gray-500 font-bold mb-2">Start-Job OTP</p>
      <p className="text-sm text-gray-600 mb-5">Share this with {partnerName} when they arrive.<br />They'll enter it to begin the job.</p>
      <div className="inline-flex items-center gap-3 mb-5">
        <div className="text-6xl font-black tracking-[0.3em] text-orange-600 font-mono bg-orange-50 px-6 py-4 rounded-2xl border-2 border-orange-200">
          {otp}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          onClick={copy}
          className="bg-gray-900 text-white text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-gray-800 transition"
        >
          {copied ? 'Copied ✓' : '📋 Copy'}
        </button>
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-green-500 text-white text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-green-600 transition"
          >
            💬 WhatsApp
          </a>
        )}
        {smsLink && (
          <a
            href={smsLink}
            className="bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-blue-600 transition"
          >
            ✉️ SMS
          </a>
        )}
        {partnerPhone && (
          <a
            href={`tel:${partnerPhone}`}
            className="border border-gray-300 text-gray-700 text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-gray-50 transition"
          >
            📞 Call
          </a>
        )}
      </div>
      {!partnerPhone && (
        <p className="text-[11px] text-gray-400 mt-3">Tell them this code when they arrive. Don&apos;t send it earlier.</p>
      )}
    </div>
  );
}

/* ────── Tab: Payment ────── */
/** What the customer may pay now. The balance never comes before the advance. */
function paymentStage(b: any, kind: 'chef' | 'event' | null): 'wait' | 'advance' | 'balance' | 'closed' {
  if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') return 'closed';
  if (kind === 'chef') {
    if (b.status === 'PENDING_PAYMENT') return 'advance';
    return b.status === 'PENDING' ? 'wait' : 'balance';
  }
  if (b.status === 'CONFIRMED' && b.advanceAmountPaise > 0) return 'advance';
  return ['CONFIRMED', 'ADVANCE_PAID', 'IN_PROGRESS', 'COMPLETED'].includes(b.status) ? 'balance' : 'wait';
}

function PayTab({ booking, bookingKind, token, totalPaise, advancePaise, balancePaise, onRefresh }: {
  booking: any; bookingKind: 'chef' | 'event' | null; token: string;
  totalPaise: number; advancePaise: number; balancePaise: number; onRefresh: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const paid = !!booking.balancePaidAt;
  const bookingId = booking.id;
  // A refundable deposit is paid together with the advance, but isn't part of the price
  const depositPaise = booking.depositPaise ?? 0;

  async function handlePay() {
    if (!bookingKind || submitting) return;
    setSubmitting(true);
    try {
      // This page may have been open for a while: check the booking again before taking money.
      const fresh = bookingKind === 'chef'
        ? await api.getChefBookingById(bookingId)
        : await api.getEventBookingById(bookingId);
      if (fresh.balancePaidAt || paymentStage(fresh, bookingKind) !== 'balance'
          || (fresh.balanceAmountPaise ?? balancePaise) !== balancePaise) {
        alert('This booking has changed. Please check the updated details.');
        setSubmitting(false);
        onRefresh();
        return;
      }
      // Open Razorpay first, then mark our row paid only after checkout
      // success — otherwise we'd flip balancePaidAt with no money transferred.
      const order = await api.createPaymentOrder(bookingId, balancePaise, token);
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay'));
          document.body.appendChild(s);
        });
      }
      const ref = booking.bookingRef ?? bookingId.slice(0, 8);
      const rzp = new (window as any).Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: 'INR',
        name: 'BhramanKaro',
        description: `Balance — ${ref}`,
        order_id: order.razorpayOrderId,
        handler: async (resp: any) => {
          try {
            if (bookingKind === 'chef') {
              await api.payChefBookingBalance(bookingId, resp.razorpay_order_id, resp.razorpay_payment_id, token);
            } else {
              await api.payEventBookingBalance(bookingId, resp.razorpay_order_id, resp.razorpay_payment_id, token);
            }
            onRefresh();
          } catch (e: any) {
            alert(e.message || 'Payment received but our records did not update — please contact support.');
          } finally { setSubmitting(false); }
        },
        prefill: { name: booking.customerName, contact: booking.customerPhone, email: booking.customerEmail },
        theme: { color: '#22c55e' },
        modal: { ondismiss: () => setSubmitting(false) },
      });
      rzp.on('payment.failed', (r: any) => {
        alert(r.error?.description || 'Payment failed');
        setSubmitting(false);
      });
      rzp.open();
    } catch (e: any) {
      alert(e.message || 'Could not start payment');
      setSubmitting(false);
    }
  }

  const stage = paymentStage(booking, bookingKind);
  if (paid && stage !== 'closed') {
    return (
      <div className="text-center py-10">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 text-green-600 text-3xl mb-3">✓</div>
        <h3 className="text-lg font-bold text-gray-900 mb-1">{booking.balanceCashAt ? 'Paid in cash' : 'Balance paid'}</h3>
        <p className="text-sm text-gray-500">on {new Date(booking.balancePaidAt).toLocaleString('en-IN')}</p>
      </div>
    );
  }

  if (stage !== 'balance') {
    return (
      <div className="max-w-md mx-auto text-center py-10">
        <h3 className="text-lg font-bold text-gray-900 mb-1">
          {stage === 'advance' ? `Pay ${formatPaise(advancePaise)} advance` : 'Nothing to pay now'}
        </h3>
        <p className="text-sm text-gray-500">
          {stage === 'advance' ? `The remaining ${formatPaise(balancePaise)} is paid later.`
            : stage === 'closed' ? 'This booking is closed.'
            : bookingKind === 'chef' ? 'Your booking is waiting to be accepted.'
            : 'Once your request is accepted, you pay only the advance first.'}
        </p>
        {stage === 'advance' && (
          <Link href={bookingKind === 'event' ? `/cooks/my-bookings?pay=${bookingId}`
              : `/cooks/book?chefId=${booking.chefId}&type=DAILY&resumeBookingId=${bookingId}`}
            className="inline-block mt-4 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl">
            Continue to pay
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="border rounded-xl divide-y">
        <div className="flex justify-between px-4 py-3 text-sm">
          <span className="text-gray-600">Total</span>
          <span className="font-semibold text-gray-900">{formatPaiseExact(totalPaise)}</span>
        </div>
        <div className="flex justify-between px-4 py-3 text-sm">
          <span className="text-gray-600">Advance paid</span>
          {/* After a price change the advance that was paid differs from the booking's current advance */}
          <span className="font-semibold text-green-600">− {formatPaiseExact(bookingKind === 'chef' && booking.advancePaidPaise > 0 ? booking.advancePaidPaise : Math.max(0, advancePaise - depositPaise))}</span>
        </div>
        <div className="flex justify-between px-4 py-3 bg-orange-50">
          <span className="font-bold text-gray-900">Balance due</span>
          <span className="font-bold text-orange-600 text-lg">{formatPaiseExact(balancePaise)}</span>
        </div>
      </div>
      {depositPaise > 0 && (
        <p className="text-xs text-gray-600 mt-3">
          You also paid a {formatPaiseExact(depositPaise)} refundable deposit with the advance. It is separate from the price above.
        </p>
      )}

      <button
        onClick={handlePay}
        disabled={submitting || balancePaise <= 0}
        className="w-full mt-5 bg-orange-500 text-white font-bold py-3 rounded-xl hover:bg-orange-600 disabled:opacity-50 transition"
      >
        {submitting ? 'Processing...' : balancePaise <= 0 ? 'Nothing to pay' : `Pay ${formatPaiseExact(balancePaise)}`}
      </button>
      <p className="text-[11px] text-gray-400 text-center mt-3">Secure payment via Razorpay</p>
    </div>
  );
}

/* ────── Tab: Rating ────── */
function RatingTab({ booking, bookingKind, token, onRefresh }: {
  booking: any; bookingKind: 'chef' | 'event' | null; token: string; onRefresh: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [aspects, setAspects] = useState({ quality: 0, punctuality: 0, value: 0 });
  const [submitting, setSubmitting] = useState(false);
  const bookingId = booking.id;
  const existing = booking.ratingGiven;

  async function submit() {
    if (!bookingKind || submitting) return;
    setSubmitting(true);
    try {
      if (bookingKind === 'chef') await api.rateChefBooking(bookingId, rating, comment, token);
      else                        await api.rateEventBooking(bookingId, rating, comment, token, {
        quality: aspects.quality || undefined, punctuality: aspects.punctuality || undefined, value: aspects.value || undefined,
      });
      onRefresh();
    } catch (e: any) {
      alert(e.message || 'Rating failed');
    } finally { setSubmitting(false); }
  }

  if (existing) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-gray-500 mb-2">You rated this booking</p>
        <div className="mb-3 flex justify-center"><Stars value={existing} size="lg" /></div>
        {booking.reviewComment && <p className="text-sm text-gray-700 italic max-w-md mx-auto">"{booking.reviewComment}"</p>}
        {booking.vendorReply && (
          <div className="mt-4 max-w-md mx-auto text-left border-l-2 border-gray-300 pl-4">
            <p className="text-xs font-semibold text-gray-900">Partner's response</p>
            <p className="text-sm text-gray-700 mt-1 whitespace-pre-wrap">{booking.vendorReply}</p>
          </div>
        )}
      </div>
    );
  }

  // Rating unlocks (mirrors backend EventBookingService.rateEvent):
  //   1. status === 'COMPLETED' (partner marked the job done)
  //   2. status in ['ADVANCE_PAID', 'IN_PROGRESS'] AND event date is today/past
  //      — partners frequently forget to mark complete, so customers can
  //      review the day after the event without chasing the partner.
  const eventDateRaw: string | undefined = booking.eventDate ?? booking.serviceDate;
  const eventHappened = !!eventDateRaw
    && (booking.status === 'ADVANCE_PAID' || booking.status === 'IN_PROGRESS')
    && new Date(eventDateRaw + 'T23:59:59').getTime() <= Date.now();
  const canRate = booking.status === 'COMPLETED' || eventHappened;

  if (!canRate) {
    const dateStr = eventDateRaw ? new Date(eventDateRaw).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
    let why = 'Rating unlocks once your service is complete.';
    if (booking.status === 'INQUIRY')         why = 'Rating unlocks once the service is delivered. Right now we\'re still matching you with a partner.';
    else if (booking.status === 'QUOTED')     why = 'Rating unlocks once the service is delivered. You\'ll get the rate prompt right after the event.';
    else if (booking.status === 'CONFIRMED')  why = 'Rating unlocks after the event. You\'ll be invited to rate as soon as your partner marks the job complete.';
    else if (booking.status === 'ADVANCE_PAID' || booking.status === 'IN_PROGRESS') {
      why = dateStr
        ? `Rating unlocks the day after your event on ${dateStr}.`
        : 'Rating unlocks the day of/after your event.';
    }
    else if (booking.status === 'CANCELLED')  why = 'This booking was cancelled, so there\'s nothing to rate.';
    return (
      <div className="text-center py-10 max-w-sm mx-auto">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-100 text-amber-600 text-2xl mb-3">⏳</div>
        <h3 className="text-base font-bold text-gray-900 mb-1">Not yet</h3>
        <p className="text-sm text-gray-500">{why}</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-4">
      <p className="text-center text-sm text-gray-600 mb-3">How was your experience?</p>
      <div className="flex justify-center mb-5"><StarInput value={rating} onChange={setRating} /></div>
      {bookingKind === 'event' && (
        <div className="space-y-2 mb-5 border-t border-b border-gray-100 py-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Optional</p>
          <StarInput size="md" showWord={false} label="Quality of work" value={aspects.quality} onChange={v => setAspects(a => ({ ...a, quality: v }))} />
          <StarInput size="md" showWord={false} label="Punctuality" value={aspects.punctuality} onChange={v => setAspects(a => ({ ...a, punctuality: v }))} />
          <StarInput size="md" showWord={false} label="Value for money" value={aspects.value} onChange={v => setAspects(a => ({ ...a, value: v }))} />
        </div>
      )}
      <textarea
        value={comment}
        onChange={e => setComment(e.target.value)}
        placeholder={`Share a few words about your ${partnerNounFromBooking(booking)}...`}
        rows={4}
        className="w-full border rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-400 resize-none"
      />
      <button
        onClick={submit}
        disabled={submitting}
        className="w-full mt-4 bg-orange-500 text-white font-bold py-3 rounded-xl hover:bg-orange-600 disabled:opacity-50 transition"
      >
        {submitting ? 'Submitting...' : 'Submit rating'}
      </button>
    </div>
  );
}

/* ────── Swiggy-style Tracking panel ────── */

type TrackingStage = 'confirmed' | 'enroute' | 'arrived' | 'started' | 'done';

function TrackingPanel({ bookingId, booking, bookingKind, chef, vendor, onBookingUpdated }: {
  bookingId: string; booking: any; bookingKind: 'chef' | 'event' | null; chef: any; vendor: any; onBookingUpdated: (bk: any) => void;
}) {
  const [tracking, setTracking] = useState<any>(booking);
  const [tick, setTick] = useState(0);

  // Refresh freshness pill each minute
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  // Active polling while the booking is en route / in progress.
  // Chef bookings use the dedicated /chef-bookings/{id}/tracking endpoint;
  // event bookings re-fetch the full booking (chef_lat/chef_lng live there
  // directly after V29 — vendor's pushed location lands on the same row).
  useEffect(() => {
    const isLive = booking.status === 'CONFIRMED' || booking.status === 'ADVANCE_PAID' || booking.status === 'IN_PROGRESS';
    if (!isLive) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const t = bookingKind === 'event'
          ? await api.getEventBookingById(bookingId)
          : await api.getBookingTracking(bookingId);
        if (!cancelled && t) { setTracking((prev: any) => ({ ...prev, ...t })); onBookingUpdated(t); }
      } catch {}
    };
    poll();
    const id = setInterval(poll, 15_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [bookingId, booking.status, bookingKind]);

  const chefLat = tracking.chefLat;
  const chefLng = tracking.chefLng;
  const hasLoc = chefLat && chefLng;
  const eta = tracking.etaMinutes;
  const updatedAt = tracking.locationUpdatedAt;
  const ageSec = updatedAt ? Math.max(0, Math.round((Date.now() - new Date(updatedAt).getTime()) / 1000)) : null;

  const current: TrackingStage =
    booking.status === 'COMPLETED' ? 'done' :
    booking.status === 'IN_PROGRESS' ? 'started' :
    (hasLoc && (eta != null && eta <= 2)) ? 'arrived' :
    hasLoc ? 'enroute' : 'confirmed';

  // Service-aware "in progress" stage — a pandit/decor/cake/singer booking
  // shouldn't read "Cooking 🔥".
  const startedMeta = (() => {
    if (booking?.menuDescription) {
      try {
        switch (JSON.parse(booking.menuDescription)?.type) {
          case 'PANDIT_PUJA':      return { label: 'Puja',       icon: '🪔' };
          case 'EVENT_DECOR':      return { label: 'Setup',      icon: '🌸' };
          case 'DESIGNER_CAKE':
          case 'CAKE_DESIGNER':    return { label: 'Baking',     icon: '🎂' };
          case 'LIVE_MUSIC':       return { label: 'Performing', icon: '🎤' };
          case 'STAFF_HIRE':       return { label: 'On duty',    icon: '🧑‍🍳' };
          case 'APPLIANCE_RENTAL': return { label: 'In use',     icon: '🍳' };
          case 'DRIVER_HIRE':      return { label: 'On the road', icon: '🚗' };
          case 'VENUE':            return { label: 'Event on',    icon: '🏛️' };
          case 'TENT_HOUSE':       return { label: 'Setting up',  icon: '⛺' };
          case 'MEHENDI':          return { label: 'Applying',    icon: '🌿' };
          case 'MAKEUP_ARTIST':    return { label: 'Getting ready', icon: '💄' };
          case 'CARPENTER':        return { label: 'Work in progress', icon: '🪚' };
          case 'INTERIOR_DESIGNER': return { label: 'Work in progress', icon: '🛋️' };
        }
      } catch { /* ignore */ }
    }
    return { label: 'Cooking', icon: '🔥' };
  })();

  const stages: { key: TrackingStage; label: string; icon: string }[] = [
    { key: 'confirmed', label: 'Confirmed',   icon: '✓' },
    { key: 'enroute',   label: 'On the way',  icon: '🛵' },
    { key: 'arrived',   label: 'Arrived',     icon: '📍' },
    { key: 'started',   label: startedMeta.label, icon: startedMeta.icon },
    { key: 'done',      label: 'Completed',   icon: '🎉' },
  ];
  const currentIdx = stages.findIndex(s => s.key === current);

  const chefPhone = chef?.phone || booking.chefPhone || vendor?.vendorPhone;
  const directionsHref = hasLoc ? `https://www.google.com/maps/dir/?api=1&destination=${chefLat},${chefLng}` : null;

  // Service-aware label so pandit/decor/cake bookings don't say "Your chef".
  // Prefers the actual provider name when known; otherwise picks a noun that
  // matches the service type from menuDescription.
  const providerLabel: string = chef?.name || vendor?.vendorBusinessName || (() => {
    if (booking?.menuDescription) {
      try {
        const md = JSON.parse(booking.menuDescription);
        switch (md?.type) {
          case 'PANDIT_PUJA':      return 'The pandit';
          case 'EVENT_DECOR':      return 'The decorator';
          case 'DESIGNER_CAKE':    return 'The baker';
          case 'LIVE_MUSIC':       return 'The performer';
          case 'STAFF_HIRE':       return 'The team';
          case 'APPLIANCE_RENTAL': return 'The team';
          case 'DRIVER_HIRE':      return 'Your driver';
          case 'VENUE':            return 'The venue';
          case 'TENT_HOUSE':       return 'The tent house';
          case 'MEHENDI':          return 'The mehndi artist';
          case 'MAKEUP_ARTIST':    return 'The makeup artist';
          case 'CARPENTER':        return 'The carpenter';
          case 'INTERIOR_DESIGNER': return 'The interior designer';
        }
      } catch { /* ignore */ }
    }
    return 'Your cook';
  })();

  // When the job is in progress but location isn't being pushed (vendor never
  // tapped Share Location, or paused it), give the customer something more
  // useful than the generic "shortly" line.
  const jobDate: string = String(booking.eventDate || booking.serviceDate || '').slice(0, 10);
  const beforeTheDay = !!jobDate && jobDate > new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const inProgressNoLoc = booking.status === 'IN_PROGRESS' && !hasLoc;
  const subtitle =
    current === 'done'     ? 'Thank you for booking with BhramanKaro.' :
    current === 'started'  ? (hasLoc
                                ? `${providerLabel} has started the job.`
                                : `${providerLabel} has started the job. Tap “Nudge for live location” if you'd like to track them.`) :
    current === 'arrived'  ? `${providerLabel} has arrived. Share the start-job OTP from the OTP tab.` :
    current === 'enroute'  ? `${providerLabel} is on the way${eta ? ` · ETA ${eta} min` : ''}.` :
    beforeTheDay            ? `${providerLabel} can share the live location on the day, shortly before the job.` :
                             `${providerLabel} will share location shortly.`;

  // WhatsApp nudge — uses the vendor card's phone if we have it.
  const vendorPhone: string | null = chefPhone || null;
  const nudgeWa = vendorPhone
    ? `https://wa.me/${vendorPhone.replace(/\D/g, '').replace(/^0+/, '').replace(/^(?!91)/, '91')}?text=${encodeURIComponent(
        `Hi, please share your live location on BhramanKaro for booking ${booking.bookingRef ?? ''} so I can track your arrival.`
      )}`
    : null;

  return (
    <div className="bg-white border rounded-2xl overflow-hidden mb-5 shadow-sm">
      {/* Heading */}
      <div className="px-5 pt-5 pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-bold text-gray-900">Live tracking</h2>
          {ageSec != null && current !== 'done' && (
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
              ageSec < 60 ? 'bg-green-50 text-green-700' : ageSec < 300 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'
            }`}>
              <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${ageSec < 60 ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`} />
              Updated {ageSec < 60 ? 'just now' : ageSec < 300 ? `${Math.round(ageSec/60)} min ago` : `${Math.round(ageSec/60)} min ago`}
            </span>
          )}
        </div>
        <p className="text-sm text-gray-600 mt-1">{subtitle}</p>
      </div>

      {/* Stage stepper */}
      <div className="px-5 pb-3">
        <div className="flex items-center">
          {stages.map((s, i) => {
            const done = i < currentIdx;
            const active = i === currentIdx;
            return (
              <div key={s.key} className="flex-1 flex items-center">
                <div className="flex flex-col items-center flex-1">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                    done ? 'bg-green-500 text-white' :
                    active ? 'bg-orange-500 text-white ring-4 ring-orange-100 animate-pulse' :
                    'bg-gray-100 text-gray-400'
                  }`}>
                    {done ? '✓' : s.icon}
                  </div>
                  <span className={`text-[10px] mt-1 text-center whitespace-nowrap font-medium ${
                    active ? 'text-orange-600' : done ? 'text-gray-700' : 'text-gray-400'
                  }`}>{s.label}</span>
                </div>
                {i < stages.length - 1 && (
                  <div className={`h-0.5 flex-1 -mt-4 transition-colors ${i < currentIdx ? 'bg-green-500' : 'bg-gray-200'}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Map + ETA */}
      {current !== 'done' && (
        <div className="border-t grid grid-cols-1 md:grid-cols-3 gap-0">
          <div className="md:col-span-2">
            {hasLoc ? (
              <iframe
                key={`${chefLat}-${chefLng}`}
                src={`https://www.google.com/maps?q=${chefLat},${chefLng}&z=15&output=embed`}
                width="100%"
                height="280"
                style={{ border: 0, display: 'block' }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className="h-64 flex flex-col items-center justify-center gap-3 text-gray-400 text-sm bg-gray-50 px-4 text-center">
                <div>{beforeTheDay ? `The map shows here once ${providerLabel} shares the location on the day` : `Waiting for ${providerLabel} to share location`}</div>
                {inProgressNoLoc && nudgeWa && (
                  <a
                    href={nudgeWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-green-500 text-white text-xs font-semibold px-3 py-2 rounded-lg hover:bg-green-600 transition"
                  >
                    💬 Nudge for live location
                  </a>
                )}
              </div>
            )}
          </div>
          <div className="p-4 flex flex-col gap-3 border-l bg-gray-50/50">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-bold mb-1">ETA</p>
              <p className="text-3xl font-black text-gray-900">{eta != null && eta > 0 ? `${eta}` : '—'}<span className="text-sm font-semibold text-gray-500 ml-1">min</span></p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-gray-500 font-bold mb-1">Booking ref</p>
              <p className="text-sm font-mono text-gray-800">{booking.bookingRef || booking.id?.slice(0, 8)}</p>
            </div>
            <div className="flex flex-col gap-2 mt-auto">
              {chefPhone && (
                <a href={`tel:${chefPhone}`} className="bg-green-500 text-white text-sm font-semibold px-3 py-2 rounded-lg text-center hover:bg-green-600 transition">
                  📞 Call {chef?.name || vendor?.vendorBusinessName || (bookingKind === 'event' ? 'provider' : 'chef')}
                </a>
              )}
              {directionsHref && (
                <a href={directionsHref} target="_blank" rel="noopener noreferrer"
                   className="bg-white border border-gray-300 text-gray-800 text-sm font-semibold px-3 py-2 rounded-lg text-center hover:bg-gray-50 transition">
                  🗺️ Directions
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ────── Tab: Team (Service staff assigned to this event booking) ────── */

const STAFF_ROLE_META = STAFF_ROLES;

function TeamTab({ booking, bookingKind, token, vendor }: { booking: any; bookingKind: 'chef' | 'event' | null; token: string; vendor?: any }) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [rateModal, setRateModal] = useState<any | null>(null);
  const [rateStars, setRateStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [rateSaving, setRateSaving] = useState(false);

  const canRate = booking?.status === 'COMPLETED';

  async function refresh() {
    if (!booking?.id) return;
    setLoading(true);
    try {
      const list = await api.getEventStaff(booking.id, token).catch(() => []);
      setAssignments(list || []);
    } finally { setLoading(false); }
  }

  useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [booking?.id]);

  async function onArrived(a: any) {
    const otp = prompt(`Ask the staff to show their ID and hand over the OTP below.\n\nEnter the 4-digit OTP for ${staffProfiles[a.staffId]?.name || 'this staff member'}:`);
    if (!otp) return;
    setActionId(a.staffId);
    try {
      await api.checkInEventStaff(booking.id, a.staffId, otp, token);
      await refresh();
    } catch (e: any) {
      alert(e?.message || 'Invalid OTP');
    } finally {
      setActionId(null);
    }
  }

  async function submitRate() {
    if (!rateModal) return;
    setRateSaving(true);
    try {
      await api.rateEventStaff(booking.id, rateModal.staffId, rateStars, rateComment || undefined, token);
      setRateModal(null);
      setRateComment('');
      setRateStars(5);
      await refresh();
    } catch (e: any) {
      alert(e?.message || 'Failed to save rating');
    } finally {
      setRateSaving(false);
    }
  }

  if (bookingKind !== 'event') {
    return <p className="text-sm text-gray-500">Service staff only applies to event bookings.</p>;
  }

  if (loading) {
    return <div className="py-8 text-center text-gray-400 text-sm">Loading your service team…</div>;
  }

  if (assignments.length === 0 && vendor) {
    return (
      <div className="py-6 text-center">
        <div className="text-4xl mb-2">🤝</div>
        <p className="font-semibold text-gray-900">{vendor.vendorBusinessName}</p>
        <p className="text-sm text-gray-500 mb-3">is assigned to your booking. If they bring extra staff, you&apos;ll see them here.</p>
        {vendor.vendorPhone && <ContactCard viewer="customer" phone={vendor.vendorPhone} bare closed={['COMPLETED', 'CANCELLED'].includes(booking.status)} />}
      </div>
    );
  }

  if (assignments.length === 0) {
    return (
      <div className="py-10 text-center">
        <div className="text-4xl mb-2">🧑‍🍳</div>
        <p className="text-sm text-gray-500">No staff assigned yet — your service provider will pick from their team and add them here before the event.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
        <p className="font-semibold mb-1">How this works</p>
        <p>When a staff member arrives, tap <b>Arrived</b> and enter the 4-digit OTP shown below. Each staff member has a unique OTP — share the matching one only with that person on arrival.</p>
      </div>

      <div className="divide-y border rounded-xl overflow-hidden">
        {assignments.map((a: any) => {
          const meta = STAFF_ROLE_META[a.role] || { label: a.role, icon: '🧑' };
          const checkedIn = !!a.checkInAt;
          const noShow = !!a.noShow;
          return (
            <div key={a.id} className="p-4 flex items-center gap-3">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${checkedIn ? 'bg-green-100' : noShow ? 'bg-red-100' : 'bg-gray-100'}`}>
                {meta.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-gray-900">{a.name || meta.label}</span>
                  <span className="text-[10px] uppercase tracking-wide bg-orange-50 text-orange-700 px-2 py-0.5 rounded">{meta.label}</span>
                  {checkedIn && <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded">Arrived ✓</span>}
                  {noShow && <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded">No-show</span>}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {!checkedIn && !noShow && (
                    <span>OTP to share on arrival: <span className="font-mono font-bold tracking-widest text-gray-900">{a.checkInOtp}</span></span>
                  )}
                  {checkedIn && <span>Checked in at {new Date(a.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>}
                  {typeof a.rating === 'number' && a.rating > 0 && (
                    <span className="ml-2 text-yellow-600">{'★'.repeat(a.rating)}{'☆'.repeat(5 - a.rating)}</span>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                {!checkedIn && !noShow && (
                  <button
                    onClick={() => onArrived(a)}
                    disabled={actionId === a.staffId}
                    className="text-xs bg-green-500 hover:bg-green-600 text-white px-3 py-1.5 rounded-lg font-semibold disabled:opacity-40">
                    {actionId === a.staffId ? '…' : 'Arrived'}
                  </button>
                )}
                {canRate && (
                  <button
                    onClick={() => { setRateModal(a); setRateStars(a.rating || 5); setRateComment(a.ratingComment || ''); }}
                    className="text-xs border border-yellow-400 text-yellow-700 hover:bg-yellow-50 px-3 py-1.5 rounded-lg font-semibold">
                    {a.rating ? 'Edit rating' : 'Rate'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {rateModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => !rateSaving && setRateModal(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1">Rate staff</h3>
            <p className="text-xs text-gray-500 mb-4">How was {rateModal.name || STAFF_ROLE_META[rateModal.role]?.label || rateModal.role}?</p>
            <div className="flex justify-center gap-1 mb-4">
              {[1,2,3,4,5].map(n => (
                <button key={n} onClick={() => setRateStars(n)} className="text-4xl">
                  {n <= rateStars ? '⭐' : '☆'}
                </button>
              ))}
            </div>
            <textarea value={rateComment} onChange={e => setRateComment(e.target.value)}
              placeholder="Optional comment"
              rows={3} className="w-full border rounded-lg px-3 py-2 text-sm resize-none mb-4" />
            <div className="flex gap-3">
              <button onClick={() => setRateModal(null)} disabled={rateSaving}
                className="flex-1 border rounded-xl py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-40">Cancel</button>
              <button onClick={submitRate} disabled={rateSaving}
                className="flex-1 bg-orange-500 hover:bg-orange-600 text-white rounded-xl py-2.5 text-sm font-semibold disabled:opacity-40">
                {rateSaving ? 'Saving…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ────── Bespoke vendor chip ────── */
function VendorChip({ bookingId, token, request }: { bookingId: string; token: string; request: boolean }) {
  const [vendor, setVendor] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.getEventActiveVendor(bookingId, token).then(v => {
      setVendor(v);
      setLoaded(true);
    });
  }, [bookingId, token]);

  if (!loaded || !vendor) return null;
  const waiting = request && vendor.status === 'ASSIGNED';

  const statusStyle: Record<string, string> = {
    ASSIGNED:  'bg-amber-100 text-amber-700',
    CONFIRMED: 'bg-blue-100 text-blue-700',
    DELIVERED: 'bg-green-100 text-green-700',
  };

  return (
    <div className="bg-white rounded-xl border p-4 mb-4 flex items-center gap-3 flex-wrap">
      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center text-white text-lg">
        🤝
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs text-gray-500">{waiting ? 'Your request is with' : 'Service partner assigned'}</div>
        <div className="font-semibold text-gray-900 truncate">{vendor.vendorBusinessName}</div>
        {vendor.vendorPhone && <ContactCard viewer="customer" phone={vendor.vendorPhone} bare />}
      </div>
      <span className={`text-xs font-medium px-3 py-1 rounded-full ${statusStyle[vendor.status] || 'bg-gray-100 text-gray-700'}`}>
        {waiting ? 'Waiting for reply' : vendor.status}
      </span>
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it
export default function ChefBookingDetailPage() {
  return (
    <Suspense fallback={null}>
      <ChefBookingDetailPageContent />
    </Suspense>
  );
}
