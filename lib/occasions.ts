// Occasions + tent-house booking options. Keys match the server
// (services-service EventDetails.OCCASIONS / TENT_FUNCTIONS / SITE_TYPES …).

export type Option = { key: string; label: string; icon?: string };

/** Occasions a storefront booking can be tagged with — wedding functions first. */
export const BOOKING_OCCASIONS: Option[] = [
  { key: 'WEDDING',       label: 'Wedding',        icon: '💍' },
  { key: 'HALDI',         label: 'Haldi',          icon: '💛' },
  { key: 'MEHENDI',       label: 'Mehndi',         icon: '🌿' },
  { key: 'SANGEET',       label: 'Sangeet',        icon: '🎶' },
  { key: 'ENGAGEMENT',    label: 'Engagement',     icon: '💎' },
  { key: 'RECEPTION',     label: 'Reception',      icon: '🥂' },
  { key: 'SHADI_KA_GHAR', label: 'Shadi ka Ghar',  icon: '🏠' },
  { key: 'BIRTHDAY',      label: 'Birthday',       icon: '🎂' },
  { key: 'ANNIVERSARY',   label: 'Anniversary',    icon: '💝' },
  { key: 'BABY_SHOWER',   label: 'Baby Shower',    icon: '👶' },
  { key: 'HOUSEWARMING',  label: 'Housewarming',   icon: '🏡' },
  { key: 'POOJA',         label: 'Pooja / Puja',   icon: '🪔' },
  { key: 'JAGRATA',       label: 'Jagrata',        icon: '🔱' },
  { key: 'NAVRATRI',      label: 'Navratri',       icon: '🕉️' },
  { key: 'FESTIVAL',      label: 'Festival',       icon: '🎆' },
  { key: 'KITTY_PARTY',   label: 'Kitty Party',    icon: '🎉' },
  { key: 'COCKTAIL',      label: 'Cocktail Night', icon: '🍹' },
  { key: 'CORPORATE',     label: 'Corporate',      icon: '💼' },
  { key: 'BBQ',           label: 'BBQ Party',      icon: '🔥' },
  { key: 'FAREWELL',      label: 'Farewell',       icon: '👋' },
  { key: 'OTHER',         label: 'Other',          icon: '🎊' },
];

/** Functions one tent can be booked for (a tent often stays up for several). */
export const TENT_FUNCTIONS: Option[] = [
  { key: 'HALDI',      label: 'Haldi',      icon: '💛' },
  { key: 'MEHENDI',    label: 'Mehndi',     icon: '🌿' },
  { key: 'SANGEET',    label: 'Sangeet',    icon: '🎶' },
  { key: 'WEDDING',    label: 'Wedding',    icon: '💍' },
  { key: 'RECEPTION',  label: 'Reception',  icon: '🥂' },
  { key: 'ENGAGEMENT', label: 'Engagement', icon: '💎' },
  { key: 'JAGRATA',    label: 'Jagrata',    icon: '🔱' },
  { key: 'OTHER',      label: 'Other',      icon: '🎊' },
];

export const SITE_TYPES: Option[] = [
  { key: 'HOME',      label: 'Home / gali' },
  { key: 'TERRACE',   label: 'Terrace' },
  { key: 'LAWN',      label: 'Lawn / garden' },
  { key: 'OPEN_PLOT', label: 'Open plot' },
  { key: 'FARMHOUSE', label: 'Farmhouse' },
  { key: 'OTHER',     label: 'Other' },
];

export const GROUND_TYPES: Option[] = [
  { key: 'MUD',      label: 'Mud / kaccha' },
  { key: 'GRASS',    label: 'Grass' },
  { key: 'CONCRETE', label: 'Concrete / tiles' },
  { key: 'OTHER',    label: 'Other' },
];

export const POWER_OPTIONS: Option[] = [
  { key: 'MAINS',          label: 'Mains power available' },
  { key: 'NEED_GENERATOR', label: 'Need a generator' },
  { key: 'UNSURE',         label: 'Not sure' },
];

const ALL = [...BOOKING_OCCASIONS, ...TENT_FUNCTIONS, ...SITE_TYPES, ...GROUND_TYPES, ...POWER_OPTIONS];

/** Label for any key above; falls back to Title Case. */
export function optionLabel(key?: string | null): string {
  if (!key) return '';
  const hit = ALL.find(o => o.key === key);
  if (hit) return hit.label;
  return key.toLowerCase().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** Rows ([label, value]) describing md.tent on booking pages. */
export function tentRows(md: any): [string, string | null][] {
  const t = md?.tent;
  if (!t) return [];
  const site = t.site || {};
  const rupees = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;
  return [
    ['Functions', Array.isArray(t.functions) ? t.functions.map(optionLabel).join(', ') : null],
    ['Setup', t.setupDate || null],
    ['Removal', t.removalDate || null],
    ['Days', t.days ? `${t.days} (package covers ${t.includedDays ?? 1})` : null],
    ['Extra days', t.extraDays ? `${t.extraDays} × ${rupees(t.extraDayPaise)} = ${rupees(t.extraPaise)}` : null],
    ['Site', site.siteType ? optionLabel(site.siteType) : null],
    ['Ground', site.groundType ? optionLabel(site.groundType) : null],
    ['Area', site.areaSqft ? `${Number(site.areaSqft).toLocaleString('en-IN')} sq ft` : null],
    ['Guests', site.guests ? String(site.guests) : null],
    ['Power', site.power ? optionLabel(site.power) : null],
  ];
}
