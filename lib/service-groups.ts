// The one list of what we offer, by group. Used by /services and by every menu in the Navbar.
// Only link to pages that exist.

export type ServiceItem = {
  label: string;
  href: string;
  emoji: string;
  note: string;
  type?: string;                              // ServiceListingType, for the live rating
  img?: string;
  subs?: { label: string; href: string }[];   // more specific choices inside this service
  onRequest?: boolean;                        // no listed partners yet; shown smaller
};

export type ServiceGroup = { id: string; label: string; emoji: string; items: ServiceItem[] };

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?w=600&auto=format&fit=crop&q=70`;
const pexels = (id: string) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=600`;

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: 'venue-decor', label: 'Venue, tent & decor', emoji: '🎪', items: [
      { label: 'Wedding venues', href: '/services/venues', emoji: '🏛️', note: 'Halls, lawns and mandapams', type: 'VENUE', img: unsplash('1519167758481-83f550bb49b3') },
      { label: 'Tent house', href: '/services/tent-house', emoji: '⛺', note: 'Tents, chairs, lights, stage', type: 'TENT_HOUSE', img: unsplash('1464366400600-7168b8af9bc3'), subs: [{ label: 'Tents by city', href: '/tent' }] },
      { label: 'Event decor', href: '/services/decor', emoji: '🌸', note: 'Birthday, haldi, wedding decor', type: 'DECORATOR', img: unsplash('1519741497674-611481863552') },
      { label: 'Appliance rental', href: '/services/appliances', emoji: '🍳', note: 'Grills, dispensers and more', type: 'APPLIANCE_RENTAL', img: unsplash('1556910633-5099dc3971e4') },
      { label: 'Crockery', href: '/services/crockery', emoji: '🍽️', note: '', onRequest: true },
      { label: 'Fine dine setup', href: '/services/fine-dine', emoji: '🕯️', note: '', onRequest: true },
      { label: 'Bouquets & gifts', href: '/services/bouquet', emoji: '💐', note: '', onRequest: true },
      { label: 'Valet parking', href: '/services/valet', emoji: '🅿️', note: '', onRequest: true },
    ],
  },
  {
    id: 'food-staff', label: 'Food & staff', emoji: '🍽️', items: [
      { label: 'Cooks & caterers', href: '/cooks', emoji: '👨‍🍳', note: 'Home cooks and event catering', img: unsplash('1556909114-f6e7ad7d3136') },
      { label: 'Designer cakes', href: '/services/cake', emoji: '🎂', note: 'Birthday and wedding cakes', type: 'CAKE_DESIGNER', img: unsplash('1578985545062-69928b1d9587') },
      { label: 'Event staff', href: '/services/staff-hire', emoji: '🧑‍🍳', note: 'Help for serving and cleaning', type: 'STAFF_HIRE', img: unsplash('1559329007-40df8a9345d8'), subs: [
        { label: 'Waiters', href: '/services/staff-hire?role=waiter' },
        { label: 'Bartenders', href: '/services/staff-hire?role=bartender' },
        { label: 'Cleaners', href: '/services/staff-hire?role=cleaner' },
      ] },
    ],
  },
  {
    id: 'beauty', label: 'Makeup & mehndi', emoji: '💄', items: [
      { label: 'Makeup artists', href: '/services/makeup', emoji: '💄', note: 'Bridal, party and engagement', type: 'MAKEUP_ARTIST', img: unsplash('1487412947147-5cebf100ffc2') },
      { label: 'Mehndi artists', href: '/services/mehndi', emoji: '🌿', note: 'Bridal, Arabic and festival', type: 'MEHENDI', img: pexels('34245192') },
    ],
  },
  {
    id: 'music-photo', label: 'Music & photos', emoji: '🎤', items: [
      { label: 'Live singers', href: '/services/live-music', emoji: '🎤', note: 'Singers and bands', type: 'SINGER', img: unsplash('1470229722913-7c0e2dbbafd3') },
      { label: 'Photographer', href: '/services/photographer', emoji: '📷', note: '', onRequest: true },
      { label: 'Videographer', href: '/services/videographer', emoji: '🎬', note: '', onRequest: true },
      { label: 'DJ & sound', href: '/services/dj', emoji: '🎧', note: '', onRequest: true },
      { label: 'Anchor / MC', href: '/services/mc', emoji: '🎙️', note: '', onRequest: true },
      { label: 'Entertainer', href: '/services/entertainer', emoji: '🎩', note: '', onRequest: true },
    ],
  },
  {
    id: 'puja', label: 'Pandit & puja', emoji: '🪔', items: [
      { label: 'Pandit ji', href: '/services/pandit', emoji: '🪔', note: 'Pujas, weddings and havans', type: 'PANDIT', img: unsplash('1604580864964-0462f5d5b1a8'), subs: [
        { label: 'Griha Pravesh', href: '/services/pandit/griha_pravesh_standard' },
        { label: 'Satyanarayan', href: '/services/pandit/satyanarayan_small' },
        { label: 'Wedding', href: '/services/pandit/wedding_pandit' },
        { label: 'Vehicle puja', href: '/services/pandit/car_puja' },
        { label: 'Namkaran', href: '/services/pandit/namkaran' },
      ] },
    ],
  },
  {
    id: 'drivers', label: 'Drivers', emoji: '🚗', items: [
      { label: 'Hire a driver', href: '/services/driver-hire', emoji: '🚗', note: 'City, outstation and weddings', type: 'DRIVER_HIRE', img: unsplash('1449965408869-eaa3f722e40d'), subs: [
        { label: 'In the city', href: '/services/driver-hire?mode=local' },
        { label: 'Outstation', href: '/services/driver-hire?mode=outstation' },
      ] },
    ],
  },
  {
    id: 'home', label: 'Home repair & interiors', emoji: '🛠️', items: [
      { label: 'Carpenters', href: '/services/carpenter', emoji: '🪚', note: 'Wardrobes, kitchens, repairs', type: 'CARPENTER', img: pexels('18947392') },
      { label: 'Interior designers', href: '/services/interiors', emoji: '🛋️', note: 'Full home, kitchen and rooms', type: 'INTERIOR_DESIGNER', img: unsplash('1618221195710-dd6b41faaea6') },
    ],
  },
  {
    id: 'property-legal', label: 'Property, loans & legal', emoji: '📄', items: [
      { label: 'Sale agreement', href: '/services/agreement', emoji: '📝', note: 'E-stamping and e-signing' },
      { label: 'Home loan', href: '/services/homeloan', emoji: '🏦', note: 'Check eligibility and rates' },
      { label: 'Legal verification', href: '/services/legal', emoji: '⚖️', note: 'Title search and property checks' },
      { label: 'Insurance', href: '/services/insurance', emoji: '🛡️', note: 'Trip, home and more' },
    ],
  },
];

/** Not services, but they live in the same menu. */
export const MORE_LINKS: ServiceItem[] = [
  { label: 'Plan a full party', href: '/services/events', emoji: '🎉', note: '' },
  { label: 'Experiences', href: '/experiences', emoji: '✨', note: '' },
  { label: 'Medical stays', href: '/medical', emoji: '🏥', note: '' },
  { label: 'Aashray', href: '/aashray', emoji: '🏠', note: '' },
  { label: 'Buy / sell property', href: '/buy', emoji: '🏡', note: '' },
  { label: 'New projects', href: '/projects', emoji: '🏗️', note: '' },
];
