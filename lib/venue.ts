// Wedding / event venues (serviceType VENUE; bookings have menuDescription.type = 'VENUE').
// Shared by browse, venue page, vendor pricing page and booking views.

export const VENUE_TYPES: Record<string, string> = {
  BANQUET_HALL: 'Banquet hall',
  LAWN: 'Lawn',
  RESORT: 'Resort',
  HOTEL: 'Hotel',
  FARMHOUSE: 'Farmhouse',
  KALYANA_MANDAPAM: 'Kalyana mandapam',
  HERITAGE: 'Heritage / palace',
  ROOFTOP: 'Rooftop',
  CONVENTION_CENTRE: 'Convention centre',
};

export const VENUE_AMENITIES: Record<string, string> = {
  AC: 'Air-conditioned',
  BRIDAL_ROOM: 'Bridal room',
  POWER_BACKUP: 'Power backup',
  VALET: 'Valet parking',
  STAGE: 'Stage',
  POOL: 'Pool',
  WHEELCHAIR: 'Wheelchair access',
  HAVAN_SPACE: 'Havan / mandap space',
};

export type VenueSession = 'LUNCH' | 'DINNER' | 'FULL_DAY';
export const SESSIONS: { key: VenueSession; label: string; hint: string }[] = [
  { key: 'LUNCH', label: 'Lunch', hint: 'about 11 am – 4 pm' },
  { key: 'DINNER', label: 'Dinner', hint: 'about 7 pm – 11 pm' },
  { key: 'FULL_DAY', label: 'Full day', hint: 'the whole day' },
];
export const sessionLabel = (s?: string) => SESSIONS.find(x => x.key === s)?.label ?? s ?? '';

export const OCCASIONS: { key: string; label: string }[] = [
  { key: 'WEDDING', label: 'Wedding' },
  { key: 'RECEPTION', label: 'Reception' },
  { key: 'ENGAGEMENT', label: 'Engagement' },
  { key: 'SANGEET', label: 'Sangeet' },
  { key: 'MEHENDI', label: 'Mehendi' },
  { key: 'HALDI', label: 'Haldi' },
  { key: 'BIRTHDAY', label: 'Birthday' },
  { key: 'ANNIVERSARY', label: 'Anniversary' },
  { key: 'CORPORATE', label: 'Corporate event' },
  { key: 'OTHER', label: 'Other' },
];

export type VenuePackage = { id: string; name: string; type: 'VEG' | 'NON_VEG'; perPlatePaise: number; includes?: string };
/** A fixed price per event the customer can tick: tent, stage, decoration… */
export type VenueExtra = { id: string; name: string; pricePaise: number; includes?: string };
export type VenueSpace = { name: string; kind: string; seated: number; floating: number };
export type VenuePricing = {
  sessions: VenueSession[];
  rentalPaise: Partial<Record<VenueSession, number>>;
  minGuests: number;
  maxGuests: number;
  packages: VenuePackage[];
  cateringOptional: boolean;
  spaces: VenueSpace[];
  extras?: VenueExtra[]; // missing on cards saved before extras existed
  notes?: string;
};
export type VenueInfo = {
  venueType?: string; locality?: string; address?: string;
  roomsCount?: number; parkingCapacity?: number;
  outsideCateringAllowed?: boolean; outsideDecorAllowed?: boolean; alcoholAllowed?: boolean;
  djAllowed?: boolean; lateNightAllowed?: boolean;
  amenities?: string[]; photos?: string[];
  pricing?: VenuePricing | null;
  vegPlatePaise?: number | null; nonvegPlatePaise?: number | null; maxGuests?: number | null;
};

export const rupees = (paise?: number | null) =>
  paise == null ? '' : '₹' + Math.round(paise / 100).toLocaleString('en-IN');

/** Mirrors VenueRateCard.estimate on the server (the server's price is the one charged). */
export function estimateVenue(p: VenuePricing, session: VenueSession, guests: number, packageId: string | null, extraIds: string[] = []) {
  const billable = Math.max(guests, p.minGuests);
  const pkg = packageId ? p.packages.find(x => x.id === packageId) ?? null : null;
  const food = pkg ? billable * pkg.perPlatePaise : 0;
  const rental = p.rentalPaise?.[session] ?? 0;
  const extras = (p.extras ?? []).filter(x => extraIds.includes(x.id));
  const extrasTotal = extras.reduce((n, x) => n + x.pricePaise, 0);
  return { billable: pkg ? billable : guests, pkg, food, rental, extras, total: food + rental + extrasTotal };
}

/** "Dinner · 300 guests · Gold Veg" */
export function venueHeading(md: any): string {
  const v = md?.venue ?? {};
  const parts = [v.sessionLabel || sessionLabel(v.session) || 'Venue'];
  if (v.guests) parts.push(`${v.guests} guests`);
  parts.push(v.packageName ? v.packageName : 'Venue only');
  return parts.join(' · ');
}

/** Label/value rows for a read-only details panel. Empty values are dropped. */
export function venueRows(md: any): [string, string][] {
  const v = md?.venue ?? {};
  const occasion = OCCASIONS.find(o => o.key === v.occasion)?.label;
  const rows: [string, string | null | undefined][] = [
    ['Occasion', occasion],
    ['Session', v.sessionLabel || sessionLabel(v.session)],
    ['Guests', v.guests != null ? String(v.guests) + (v.billableGuests > v.guests ? ` (billed for ${v.billableGuests} minimum)` : '') : null],
    ['Menu', v.packageName ? `${v.packageName} · ${v.packageType === 'NON_VEG' ? 'Non-veg' : 'Veg'} · ${rupees(v.perPlatePaise)}/plate` : 'Venue only (no catering)'],
    ['Food', v.foodPaise ? rupees(v.foodPaise) : null],
    ['Venue rental', v.rentalPaise ? rupees(v.rentalPaise) : null],
    ...((v.extras ?? []) as VenueExtra[]).map((x): [string, string] => [x.name, rupees(x.pricePaise)]),
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
