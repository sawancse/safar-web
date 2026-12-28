// Shared cake catalog for the landing gallery and the order flow.
// Keep both sides reading from the same source so clicking a specific cake
// on /services/cake pre-selects it on the order page.

export type CakeTier = 'STANDARD' | 'PREMIUM' | 'LUXURY';

export type CakeDesign = {
  key: string;
  label: string;
  tier: CakeTier;
  photoUrl: string;
  /** Loose occasion tags used to group cakes on the landing gallery. */
  tags: string[];
};

export const WEIGHTS = [
  { key: '0.5', label: '0.5 KG',   basePaise: 100000 },  // ₹1,000
  { key: '1',   label: '1 KG',     basePaise: 180000 },  // ₹1,800
  { key: '1.5', label: '1.5 KG',   basePaise: 250000 },  // ₹2,500
  { key: '2',   label: '2 KG',     basePaise: 320000 },  // ₹3,200
  { key: '3',   label: '3 KG',     basePaise: 450000 },  // ₹4,500
  { key: '5',   label: '5 KG',     basePaise: 700000 },  // ₹7,000
];

export const FLAVOURS = [
  'Vanilla', 'Chocolate', 'Butterscotch', 'Black Forest', 'Strawberry',
  'Pineapple', 'Red Velvet', 'Mango', 'Coffee', 'Blueberry',
];

export const TIER_SURCHARGE: Record<CakeTier, number> = {
  STANDARD:     0,
  PREMIUM:  50000,
  LUXURY:  150000,
};

export const CAKES: CakeDesign[] = [
  // Anniversary
  { key: 'anniv_two_tier_gold',  label: 'Two-tier Gold',         tier: 'PREMIUM', photoUrl: '/service-photos/cakes/gold-tiers.jpg', tags: ['anniversary','two-tier'] },
  { key: 'anniv_rose_garden',    label: 'Rose Garden',           tier: 'LUXURY',  photoUrl: '/service-photos/cakes/floral-tiers.jpg', tags: ['anniversary','gold'] },
  { key: 'anniv_classic_heart',  label: 'Classic Heart',         tier: 'STANDARD',photoUrl: '/service-photos/cakes/red-velvet-heart.jpg', tags: ['anniversary'] },
  { key: 'anniv_floral_vintage', label: 'Floral Vintage',        tier: 'PREMIUM', photoUrl: '/service-photos/cakes/berry-flowers.jpg', tags: ['anniversary','floral'] },
  { key: 'anniv_silver',         label: 'Silver Jubilee',        tier: 'LUXURY',  photoUrl: '/service-photos/cakes/two-tier-roses.jpg', tags: ['anniversary'] },
  { key: 'anniv_golden',         label: 'Golden Jubilee',        tier: 'LUXURY',  photoUrl: '/service-photos/cakes/couple-chocolate.jpg', tags: ['anniversary','gold'] },

  // Birthday
  { key: 'birthday_chocolate',   label: 'Chocolate Drip',        tier: 'STANDARD',photoUrl: '/service-photos/cakes/chocolate-drip.jpg', tags: ['birthday','chocolate'] },
  { key: 'birthday_photo_print', label: 'Photo-print Cake',      tier: 'PREMIUM', photoUrl: '/service-photos/cakes/balloon-message.jpg', tags: ['birthday','photo'] },
  { key: 'birthday_number',      label: 'Number / Letter shape', tier: 'PREMIUM', photoUrl: '/service-photos/cakes/first-birthday.jpg', tags: ['birthday'] },
  { key: 'birthday_classic',     label: 'Classic Vanilla',       tier: 'STANDARD',photoUrl: '/service-photos/cakes/red-ribbon.jpg', tags: ['birthday'] },
  { key: 'birthday_premium',     label: 'Premium Buttercream',   tier: 'PREMIUM', photoUrl: '/service-photos/cakes/buttercream-flowers.jpg', tags: ['birthday'] },
  { key: 'birthday_rainbow',     label: 'Rainbow',               tier: 'PREMIUM', photoUrl: '/service-photos/cakes/rainbow-layers.jpg', tags: ['birthday'] },

  // Kids
  { key: 'kids_unicorn',         label: 'Unicorn',               tier: 'PREMIUM', photoUrl: '/service-photos/cakes/ice-cream-cone.jpg', tags: ['kids','birthday'] },
  { key: 'kids_superhero',       label: 'Superhero',             tier: 'PREMIUM', photoUrl: '/service-photos/cakes/blue-star.jpg', tags: ['kids','birthday'] },
  { key: 'kids_princess',        label: 'Princess',              tier: 'PREMIUM', photoUrl: '/service-photos/cakes/pink-butterfly.jpg', tags: ['kids','birthday'] },
  { key: 'kids_cartoon',         label: 'Cartoon Character',     tier: 'PREMIUM', photoUrl: '/service-photos/cakes/dino-cupcakes.jpg', tags: ['kids'] },

  // Baby shower
  { key: 'baby_girl_pink',       label: 'Baby Girl Pink',        tier: 'PREMIUM', photoUrl: '/service-photos/cakes/pink-rosette.jpg', tags: ['baby_shower'] },
  { key: 'baby_boy_blue',        label: 'Baby Boy Blue',         tier: 'PREMIUM', photoUrl: '/service-photos/cakes/blue-two-tier.jpg', tags: ['baby_shower'] },
  { key: 'baby_pastel',          label: 'Pastel Neutral',        tier: 'PREMIUM', photoUrl: '/service-photos/cakes/macaron.jpg', tags: ['baby_shower'] },

  // Wedding
  { key: 'wedding_three_tier',   label: 'Three-tier Classic',    tier: 'LUXURY',  photoUrl: '/service-photos/cakes/gold-tiers.jpg', tags: ['wedding','tiered'] },
  { key: 'wedding_mini',         label: 'Mini Wedding Tower',    tier: 'PREMIUM', photoUrl: '/service-photos/cakes/couple-white.jpg', tags: ['wedding'] },
  { key: 'wedding_floral',       label: 'Floral Cascade',        tier: 'LUXURY',  photoUrl: '/service-photos/cakes/floral-tiers.jpg', tags: ['wedding','floral'] },
  { key: 'wedding_fondant',      label: 'Fondant Designer',      tier: 'LUXURY',  photoUrl: '/service-photos/cakes/buttercream-flowers.jpg', tags: ['wedding','fondant'] },

  // Specialty
  { key: 'other_bachelor',       label: 'Bachelor Party',        tier: 'PREMIUM', photoUrl: '/service-photos/cakes/cookies-cream.jpg', tags: ['other','bachelor'] },
  { key: 'other_farewell',       label: 'Office Farewell',       tier: 'STANDARD',photoUrl: '/service-photos/cakes/cupcakes.jpg', tags: ['other'] },
  { key: 'other_promotion',      label: 'Promotion',             tier: 'STANDARD',photoUrl: '/service-photos/cakes/cherry-chocolate.jpg', tags: ['other'] },
  { key: 'other_floral',         label: 'Floral Buttercream',    tier: 'PREMIUM', photoUrl: '/service-photos/cakes/berry-flowers.jpg', tags: ['other','floral'] },
];

export const CATEGORIES: { key: string; label: string; tagline: string; tag: string }[] = [
  { key: 'anniversary',  label: 'Anniversary Cakes',       tagline: 'From silver to golden jubilees',       tag: 'anniversary' },
  { key: 'birthday',     label: 'Birthday Cakes',          tagline: 'Classic to custom, fondant to photo',  tag: 'birthday'    },
  { key: 'kids',         label: 'Kids Birthday Cakes',     tagline: 'Cartoons, characters, themed',         tag: 'kids'        },
  { key: 'baby_shower',  label: 'Baby Shower Cakes',       tagline: 'Pink, blue and neutral pastels',       tag: 'baby_shower' },
  { key: 'wedding',      label: 'Wedding Cakes',           tagline: 'Tiered towers, fondant couture',       tag: 'wedding'     },
  { key: 'other',        label: 'Specialty Cakes',         tagline: 'Bachelor, farewell, promotion & more', tag: 'other'       },
];

export function cakesForCategory(category: string): CakeDesign[] {
  const cat = CATEGORIES.find(c => c.key === category);
  if (!cat) return [];
  return CAKES.filter(c => c.tags.includes(cat.tag));
}

/** Photo for a booking: today's catalog photo, as older bookings stored links to wrong pictures. */
export function cakePhoto(md: { cakeKey?: string; cakePhotoUrl?: string }): string | undefined {
  return CAKES.find(c => c.key === md.cakeKey)?.photoUrl ?? md.cakePhotoUrl;
}
