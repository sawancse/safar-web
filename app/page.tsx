import SearchBar from '@/components/SearchBar';
import RecentSearches from '@/components/RecentSearches';
import StillInterested from '@/components/StillInterested';
import Recommendations from '@/components/Recommendations';
import TrendingListings from '@/components/TrendingListings';
import WorkspaceChip from '@/components/WorkspaceChip';
import { OrganizationJsonLd, WebsiteJsonLd } from '@/components/JsonLd';
import Link from 'next/link';

const PROPERTY_TYPES = [
  { key: 'HOME',       label: 'Homes',         icon: '🏡' },
  { key: 'ROOM',       label: 'Rooms',         icon: '🛏️' },
  { key: 'VILLA',      label: 'Villas',        icon: '🏰' },
  { key: 'HOTEL',      label: 'Hotels',        icon: '🏨' },
  { key: 'RESORT',     label: 'Resorts',       icon: '🌴' },
  { key: 'HOMESTAY',   label: 'Homestays',     icon: '🏘️' },
  { key: 'PG',         label: 'PG',            icon: '🛌' },
  { key: 'COLIVING',   label: 'Co-living',     icon: '👥' },
  { key: 'FARMSTAY',   label: 'Farm Stays',    icon: '🌾' },
  { key: 'HOSTEL',     label: 'Hostels',       icon: '🎒' },
  { key: 'UNIQUE',     label: 'Unique Stays',  icon: '✨' },
  { key: 'COMMERCIAL', label: 'Commercial',    icon: '🏢' },
];

/** Only kinds that have vendors today. */
const EVENT_SERVICES = [
  { type: 'DRIVER_HIRE',   label: 'Car & driver', icon: '🚗' },
  { type: 'PANDIT',        label: 'Pandit',       icon: '🪔' },
  { type: 'DECORATOR',     label: 'Decorator',    icon: '🌸' },
  { type: 'TENT_HOUSE',    label: 'Tent house',   icon: '⛺' },
  { type: 'MEHENDI',       label: 'Mehndi',       icon: '🌿' },
  { type: 'MAKEUP_ARTIST', label: 'Makeup',       icon: '💄' },
  { type: 'CAKE_DESIGNER', label: 'Cakes',        icon: '🎂' },
  { type: 'SINGER',        label: 'Singers',      icon: '🎤' },
];

export default async function HomePage() {

  return (
    <>
      <OrganizationJsonLd />
      <WebsiteJsonLd />
      {/* ── Hero Section (Booking.com style) ── */}
      <section className="relative z-50 overflow-visible bg-[#003B95]">
        {/* Subtle pattern overlay */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmZmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDE4YzEuNjU3IDAgMy0xLjM0MyAzLTNzLTEuMzQzLTMtMy0zLTMgMS4zNDMtMyAzIDEuMzQzIDMgMyAzem0tMjQgMjRjMS42NTcgMCAzLTEuMzQzIDMtM3MtMS4zNDMtMy0zLTMtMyAxLjM0My0zIDMgMS4zNDMgMyAzIDN6Ii8+PC9nPjwvZz48L3N2Zz4=')] opacity-50" />

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-14 sm:pt-16 sm:pb-16">
          {/* Vendors / hosts: their dashboard one tap away (nothing for guests) */}
          <WorkspaceChip />

          {/* Headline — left aligned like Booking.com */}
          <div className="max-w-2xl">
            <h1 className="text-white text-3xl sm:text-[42px] font-bold leading-tight tracking-[-0.02em]">
              Find your next stay
            </h1>
            <p className="text-white/80 text-base sm:text-lg mt-2 leading-relaxed">
              Search deals on homes, hotels, PGs & much more...
            </p>
          </div>

          {/* Search Bar — full width */}
          <div className="mt-8">
            <SearchBar />
          </div>

          {/* Property types — compact horizontal scroll on mobile, wrap on desktop */}
          <div className="flex flex-nowrap sm:flex-wrap gap-1.5 sm:gap-2 mt-6 overflow-x-auto scrollbar-hide max-w-3xl">
            {PROPERTY_TYPES.map(({ key, label, icon }) => (
              <Link key={key} href={`/search?type=${key}`}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full whitespace-nowrap text-xs sm:text-sm font-medium bg-white/90 text-[#003B95] hover:bg-white hover:shadow-md hover:scale-105 transition-all duration-150 shadow-sm shrink-0">
                <span className="text-sm leading-none">{icon}</span>
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Event services strip ── */}
      <section className="border-b border-orange-200 bg-orange-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Wedding, puja or trip coming up?</h2>
              <p className="text-sm text-gray-700">Compare local vendors and prices, and pay online by UPI or card.</p>
            </div>
            <Link href="/services#enquiry"
              className="rounded-xl bg-[#003B95] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#002b6e]">
              Tell us what you need
            </Link>
          </div>
          <div className="mt-4 -mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide sm:mx-0 sm:flex-wrap sm:px-0">
            {EVENT_SERVICES.map(({ type, label, icon }) => (
              <Link key={type} href={`/services/search?type=${type}`}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-orange-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-900 hover:border-orange-500">
                <span aria-hidden>{icon}</span>{label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Searches */}
      <RecentSearches />

      {/* Still Interested */}
      <StillInterested />

      {/* Property type tabs + Trending listings */}
      <TrendingListings />

      {/* Recommendations */}
      <div className="bg-gray-50 py-4">
        <Recommendations />
      </div>

      {/* ── Why BhramanKaro Section ── */}
      <section className="bg-gradient-to-b from-slate-50 to-white py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-orange-500 text-sm font-semibold tracking-wide uppercase mb-2">For hosts</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              Why hosts choose BhramanKaro
            </h2>
            <p className="text-slate-500 mt-3 max-w-lg mx-auto">
              Online bookings and payments, with full control over your property.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: '💳',
                title: 'Online bookings and payments',
                desc: 'Guests book and pay by UPI or card. You see every booking and payout in your dashboard.',
                accent: 'from-green-500/10 to-emerald-500/5',
                border: 'border-green-200',
              },
              {
                icon: '📅',
                title: 'Your calendar and tenants in one place',
                desc: 'Manage rooms, dates, PG tenants, rent bills and invoices from one dashboard.',
                accent: 'from-blue-500/10 to-indigo-500/5',
                border: 'border-blue-200',
              },
              {
                icon: '🛡️',
                title: 'Checked by our team',
                desc: 'We review every listing before it goes live, so guests can book with confidence.',
                accent: 'from-orange-500/10 to-amber-500/5',
                border: 'border-orange-200',
              },
            ].map((item) => (
              <div key={item.title}
                className={`relative overflow-hidden rounded-2xl border ${item.border} bg-gradient-to-br ${item.accent} p-8 hover:shadow-lg transition-shadow`}>
                <div className="text-4xl mb-5">{item.icon}</div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">{item.title}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-12">
            <a href="/host"
              className="inline-flex items-center gap-2 bg-slate-900 text-white px-8 py-3.5 rounded-xl font-semibold text-base hover:bg-slate-800 transition shadow-lg shadow-slate-900/20">
              Start your 90-day free trial
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
