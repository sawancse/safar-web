/**
 * Per-service-type wizard config. Each entry defines the steps a vendor walks
 * through to publish a listing of that type. The shared <OnboardingWizard>
 * component reads from this config — we add a new service type by adding a
 * new key here, no component code changes.
 *
 * Field shape: each step has a list of fields with `key`, `label`, `type`
 * (text/textarea/number/select/multiselect/file/etc), and optional
 * `required`. Type-specific fields (flavoursOffered, genres, traditions, ...)
 * use `target: 'typeAttributes'` so the create/update payload nests them
 * under typeAttributes rather than the parent.
 *
 * KYC docs are surfaced as their own step with `type: 'kyc-doc'`. The wizard
 * uploads them via uploadServiceListingKyc() and validates against the per-
 * type required-doc list before submit.
 */

export type WizardFieldType =
  | 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'boolean' | 'kyc-doc' | 'image'
  | 'list';                                   // comma-separated text → string[]

export type WizardField = {
  key: string;
  label: string;
  type: WizardFieldType;
  target?: 'shared' | 'typeAttributes';     // default 'shared' — goes onto parent
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  // For kyc-doc only:
  documentType?: string;                     // FSSAI, AADHAAR, PAN, etc.
};

export type WizardStep = {
  key: string;
  title: string;
  description?: string;
  fields: WizardField[];
};

export type WizardConfig = {
  serviceType: string;                       // ServiceListingType enum name
  displayName: string;
  hero: { emoji: string; tagline: string };
  pricingPattern: string;                    // PER_UNIT_TIERED, PER_TIME_BLOCK, FLAT_PER_ITEM, QUOTE_ON_REQUEST
  calendarMode: 'DAY_GRAIN' | 'SLOT_GRAIN';
  defaultLeadTimeHours: number;
  requiredKyc: string[];                     // documentType values that must be uploaded before submit
  steps: WizardStep[];
};

const COMMON_BUSINESS_FIELDS: WizardField[] = [
  { key: 'businessName',  label: 'Business name',           type: 'text',     required: true,  placeholder: 'e.g. Sweet Symphony Bakery' },
  { key: 'vendorSlug',    label: 'URL slug (lowercase, dashes)', type: 'text', required: true, placeholder: 'sweet-symphony-bakery', helpText: 'Lives at /services/{type}/{slug}' },
  { key: 'tagline',       label: 'Tagline (one line)',      type: 'text',     placeholder: 'Bespoke wedding cakes since 2018' },
  { key: 'aboutMd',       label: 'About / story',           type: 'textarea', helpText: 'Tell customers what makes you unique. Markdown supported.' },
  { key: 'foundedYear',   label: 'Founded year',            type: 'number' },
  { key: 'heroImageUrl',  label: 'Hero photo',              type: 'image',    helpText: 'Browse a photo from your device — we\'ll upload it for you.' },
];

const COMMON_COVERAGE_FIELDS: WizardField[] = [
  { key: 'homeCity',          label: 'Home city',         type: 'text',  required: true, placeholder: 'Hyderabad' },
  { key: 'homePincode',       label: 'Pincode',           type: 'text' },
  { key: 'cities',            label: 'Other cities you serve', type: 'list', placeholder: 'Mysore, Hosur', helpText: 'Comma-separated. Your home city is always included.' },
  { key: 'servicePincodes',   label: 'Only these pincodes (optional)', type: 'list', placeholder: '560087, 560037', helpText: 'Leave empty to serve your whole city. You can change this later under Service area.' },
  { key: 'deliveryRadiusKm',  label: 'Delivery radius (km from home)', type: 'number', helpText: 'Beyond this, customer must arrange pickup' },
  { key: 'outstationCapable', label: 'Will you travel outstation for weddings?', type: 'boolean' },
];

export const WIZARD_CONFIGS: Record<string, WizardConfig> = {

  // ────────────────── CAKE_DESIGNER ──────────────────────
  CAKE_DESIGNER: {
    serviceType: 'CAKE_DESIGNER',
    displayName: 'Cake Designer',
    hero: { emoji: '🎂', tagline: 'Sell bespoke cakes through BhramanKaro' },
    pricingPattern: 'PER_UNIT_TIERED',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 48,
    requiredKyc: ['AADHAAR', 'PAN', 'FSSAI'],
    steps: [
      {
        key: 'business',
        title: 'About your bakery',
        description: 'How customers will find and recognize you',
        fields: COMMON_BUSINESS_FIELDS,
      },
      {
        key: 'bakery-details',
        title: 'Bakery details',
        fields: [
          {
            key: 'bakeryType', label: 'Bakery type', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'HOME_BAKER',  label: 'Home baker' },
              { value: 'COMMERCIAL',  label: 'Commercial bakery' },
              { value: 'CLOUD_KITCHEN', label: 'Cloud kitchen' },
            ],
          },
          { key: 'ovenCapacityKgPerDay', label: 'Daily oven capacity (kg)', type: 'number', target: 'typeAttributes' },
          { key: 'maxTierCount', label: 'Max number of tiers', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'egglessCapable', label: 'Eggless options available?', type: 'boolean', target: 'typeAttributes' },
          { key: 'veganCapable',   label: 'Vegan options available?',   type: 'boolean', target: 'typeAttributes' },
          {
            key: 'flavoursOffered', label: 'Flavours offered', type: 'multiselect', target: 'typeAttributes',
            options: [
              'CHOCOLATE','VANILLA','RED_VELVET','BUTTERSCOTCH','FRESH_FRUIT','CHEESECAKE',
              'MOUSSE','DRY_FRUIT','MANGO','BLACK_FOREST','PINEAPPLE',
            ].map(v => ({ value: v, label: v.replace(/_/g, ' ').toLowerCase() })),
          },
          {
            key: 'designStyles', label: 'Design styles', type: 'multiselect', target: 'typeAttributes',
            options: ['FONDANT','BUTTERCREAM','CREAM_CHEESE','PHOTO_PRINT','SCULPTED','THEME_CAKE']
              .map(v => ({ value: v, label: v.replace(/_/g,' ').toLowerCase() })),
          },
          {
            key: 'deliveryMode', label: 'How do customers receive cakes?', type: 'select', target: 'typeAttributes',
            options: [
              { value: 'SELF',         label: 'I deliver in person' },
              { value: 'PARTNER',      label: 'Delivery partner (Dunzo / Porter)' },
              { value: 'PICKUP_ONLY',  label: 'Customer picks up' },
            ],
          },
        ],
      },
      {
        key: 'coverage',
        title: 'Service area',
        fields: COMMON_COVERAGE_FIELDS,
      },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'FSSAI is legally required to sell food on BhramanKaro (Food Safety Act). Aadhaar + PAN are standard ID + tax docs.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'fssai',   label: 'FSSAI license', type: 'kyc-doc', documentType: 'FSSAI', required: true,
            helpText: 'Mandatory. Get one at fssai.gov.in if you don\'t have it.' },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST' },
        ],
      },
    ],
  },

  // ────────────────── SINGER ──────────────────────────
  SINGER: {
    serviceType: 'SINGER',
    displayName: 'Singer / Performer',
    hero: { emoji: '🎤', tagline: 'Get booked for weddings, sangeet nights, corporate events' },
    pricingPattern: 'PER_TIME_BLOCK',
    calendarMode: 'SLOT_GRAIN',
    defaultLeadTimeHours: 168,                  // 7 days
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About your act', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'performance',
        title: 'Performance details',
        fields: [
          {
            key: 'actType', label: 'Act type', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'SOLO',   label: 'Solo' },
              { value: 'DUO',    label: 'Duo' },
              { value: 'BAND',   label: 'Band' },
              { value: 'TROUPE', label: 'Troupe (3+ performers)' },
            ],
          },
          {
            key: 'genres', label: 'Genres', type: 'multiselect', target: 'typeAttributes',
            options: ['SUFI','QAWALI','BHAJAN','BOLLYWOOD','HINDUSTANI','CARNATIC','PUNJABI','GHAZAL','FOLK','WESTERN']
              .map(v => ({ value: v, label: v })),
          },
          {
            key: 'languages', label: 'Languages', type: 'multiselect', target: 'typeAttributes',
            options: ['HINDI','PUNJABI','URDU','TAMIL','BENGALI','MARATHI','GUJARATI','TELUGU','KANNADA','SANSKRIT','ENGLISH']
              .map(v => ({ value: v, label: v })),
          },
          { key: 'religiousCapable', label: 'Available for religious events (Sufi/Bhajan)?', type: 'boolean', target: 'typeAttributes' },
          {
            key: 'equipmentOwned', label: 'Sound equipment', type: 'select', target: 'typeAttributes',
            options: [
              { value: 'FULL_PA',  label: 'I bring full PA system' },
              { value: 'PARTIAL',  label: 'Partial (mic only)' },
              { value: 'NONE',     label: 'Customer arranges all sound' },
            ],
          },
          { key: 'setupTimeMinutes', label: 'Sound check / setup time (min)', type: 'number', target: 'typeAttributes', placeholder: '30' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST' },
          { key: 'iprs',    label: 'IPRS / PPL music license (optional)', type: 'kyc-doc', documentType: 'IPRS',
            helpText: 'Required for commercial public performance. Defer if you don\'t have one yet.' },
        ],
      },
    ],
  },

  // ────────────────── PANDIT ──────────────────────────
  PANDIT: {
    serviceType: 'PANDIT',
    displayName: 'Pandit / Acharya',
    hero: { emoji: '🪔', tagline: 'Offer pujas through BhramanKaro' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 24,
    requiredKyc: ['AADHAAR', 'PAN', 'LINEAGE_PROOF'],
    steps: [
      { key: 'business', title: 'About you', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'tradition',
        title: 'Tradition & specialization',
        description: 'Customers filter by tradition + language + puja type — be precise so the right families find you.',
        fields: [
          {
            key: 'tradition', label: 'Tradition / sampradaya', type: 'select', target: 'typeAttributes', required: true,
            options: [
              'SMARTA','VAISHNAV','SHAIVITE','SHAKTA','SINDHI','ARYA_SAMAJ',
              'KASHMIRI_PANDIT','IYER','IYENGAR','MAITHIL','BHATT','SARASWAT',
            ].map(v => ({ value: v, label: v.replace(/_/g, ' ') })),
          },
          { key: 'panditGotra', label: 'Your gotra', type: 'text', target: 'typeAttributes', placeholder: 'Bharadwaj, Kashyap, etc.' },
          {
            key: 'textLanguages', label: 'Languages of recitation', type: 'multiselect', target: 'typeAttributes',
            options: ['SANSKRIT','HINDI','TAMIL','BENGALI','MARATHI','GUJARATI','TELUGU','KANNADA','MALAYALAM','PUNJABI']
              .map(v => ({ value: v, label: v })),
          },
          {
            key: 'shastraSpecializations', label: 'Shastra specializations', type: 'multiselect', target: 'typeAttributes',
            options: ['KARMA_KANDA','JYOTISH','VEDIC','TANTRIC','ASTROLOGY','VASTU']
              .map(v => ({ value: v, label: v.replace(/_/g, ' ') })),
          },
          {
            key: 'pujaTypesOffered', label: 'Pujas you offer', type: 'multiselect', target: 'typeAttributes',
            helpText: 'Pick all that apply. Each can become a service item with its own price + tier.',
            options: [
              'GRIHA_PRAVESH','SATYANARAYAN','WEDDING','MUNDAN','ANNAPRASHAN','ANNIVERSARY',
              'SHRADDHA','NAVAGRAHA','RUDRABHISHEK','GANESH_HOMA','LAKSHMI_PUJA','SARASWATI_PUJA',
            ].map(v => ({ value: v, label: v.replace(/_/g, ' ') })),
          },
          {
            key: 'samagriProvided', label: 'Samagri (puja kit) provided?', type: 'select', target: 'typeAttributes',
            options: [
              { value: 'ALL',     label: 'I bring everything' },
              { value: 'PARTIAL', label: 'I bring some — customer arranges rest' },
              { value: 'NONE',    label: 'Customer arranges all samagri' },
            ],
          },
          {
            key: 'onlineViaVideoCall', label: 'Available for online (video-call) pujas?', type: 'boolean', target: 'typeAttributes',
            helpText: 'Many families have moved to online for daily pujas + Shraddha.',
          },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'Lineage proof = guru-shishya parampara letter, Vedic institution certificate, or temple affiliation letter. Anything that establishes your right to perform vedic ceremonies.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'lineage', label: 'Lineage / institution proof', type: 'kyc-doc', documentType: 'LINEAGE_PROOF', required: true,
            helpText: 'Required. Admin reviews manually.' },
        ],
      },
    ],
  },

  // ────────────────── DECORATOR ──────────────────────────
  DECORATOR: {
    serviceType: 'DECORATOR',
    displayName: 'Decorator',
    hero: { emoji: '🌸', tagline: 'Decorate weddings, sangeet, parties, corporate events' },
    pricingPattern: 'QUOTE_ON_REQUEST',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 72,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About your service', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'capabilities',
        title: 'Style & capabilities',
        fields: [
          {
            key: 'decorStyles', label: 'Decoration styles', type: 'multiselect', target: 'typeAttributes', required: true,
            options: ['PUNJABI','SOUTH_INDIAN','MARWARI','BENGALI','MODERN','RUSTIC','FUSION','THEME','MINIMALIST','ROYAL','FLORAL','BOHEMIAN']
              .map(v => ({ value: v, label: v.replace(/_/g, ' ').toLowerCase() })),
          },
          {
            key: 'setupCapabilities', label: 'Setup capabilities', type: 'multiselect', target: 'typeAttributes',
            options: ['FLORAL','LIGHTING','STAGE','MANDAP','SEATING','CENTERPIECES','BACKDROP','PROPS','BALLOONS','LED_WALLS']
              .map(v => ({ value: v, label: v.replace(/_/g, ' ').toLowerCase() })),
          },
          { key: 'indoorCapable',  label: 'Indoor venues?',  type: 'boolean', target: 'typeAttributes' },
          { key: 'outdoorCapable', label: 'Outdoor venues?', type: 'boolean', target: 'typeAttributes' },
          { key: 'largestEventHandledPax', label: 'Largest event handled (guests)', type: 'number', target: 'typeAttributes', placeholder: '500' },
          { key: 'crewSizeDefault', label: 'Default crew size', type: 'number', target: 'typeAttributes', placeholder: '4' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Required if your turnover crosses ₹20L.' },
          { key: 'insurance', label: 'Liability insurance (optional)', type: 'kyc-doc', documentType: 'INSURANCE',
            helpText: 'Recommended for jobs with electricals or heavy props.' },
        ],
      },
    ],
  },

  // ────────────────── STAFF_HIRE ──────────────────────────
  STAFF_HIRE: {
    serviceType: 'STAFF_HIRE',
    displayName: 'Staff Agency',
    hero: { emoji: '🧑‍🍳', tagline: 'Supply waiters, bartenders, cooks for events' },
    pricingPattern: 'PER_TIME_BLOCK',
    calendarMode: 'SLOT_GRAIN',
    defaultLeadTimeHours: 48,
    requiredKyc: ['AADHAAR', 'PAN', 'POLICE_VERIFICATION'],
    steps: [
      { key: 'business', title: 'About your agency', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'roster',
        title: 'Roster & capabilities',
        fields: [
          {
            key: 'agencyType', label: 'Agency type', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'INDIVIDUAL_FREELANCER', label: 'Solo freelancer' },
              { value: 'SMALL_AGENCY',          label: 'Small agency (2-10 staff)' },
              { value: 'LARGE_AGENCY',          label: 'Large agency (10+ staff)' },
            ],
          },
          {
            key: 'rolesOffered', label: 'Roles you supply', type: 'multiselect', target: 'typeAttributes', required: true,
            options: ['WAITER','BARTENDER','SERVER','KITCHEN_HELPER','HOSTESS','VALET','SECURITY','CLEANER','DJ_ASSISTANT','PHOTOGRAPHER_ASSISTANT']
              .map(v => ({ value: v, label: v.replace(/_/g, ' ').toLowerCase() })),
          },
          { key: 'minCountPerBooking', label: 'Minimum staff per booking', type: 'number', target: 'typeAttributes', placeholder: '2' },
          { key: 'maxCountPerBooking', label: 'Maximum staff per booking', type: 'number', target: 'typeAttributes', placeholder: '20' },
          { key: 'experienceYearsAvg', label: 'Average experience of your staff (years)', type: 'number', target: 'typeAttributes', placeholder: '3' },
          { key: 'uniformProvided', label: 'Uniform provided?', type: 'boolean', target: 'typeAttributes' },
          {
            key: 'languagesSpoken', label: 'Languages your staff speak', type: 'multiselect', target: 'typeAttributes',
            options: ['HINDI','ENGLISH','TAMIL','BENGALI','MARATHI','GUJARATI','TELUGU','KANNADA','PUNJABI']
              .map(v => ({ value: v, label: v })),
          },
          {
            key: 'dressCodesSupported', label: 'Dress codes supported', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'FORMAL_BLACK', label: 'Formal black' },
              { value: 'SAREE',        label: 'Saree' },
              { value: 'KURTA',        label: 'Kurta' },
              { value: 'EVENT_THEME',  label: 'Event-theme (custom)' },
            ],
          },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'Police verification is mandatory because staff enter customer homes. Get it from your local police station.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'police',  label: 'Police verification certificate', type: 'kyc-doc', documentType: 'POLICE_VERIFICATION', required: true,
            helpText: 'Required. Cover all staff in your roster.' },
          { key: 'gst',     label: 'GST (if applicable)', type: 'kyc-doc', documentType: 'GST' },
        ],
      },
    ],
  },

  // ────────────────── DRIVER_HIRE ─────────────────────────
  DRIVER_HIRE: {
    serviceType: 'DRIVER_HIRE',
    displayName: 'Driver Partner',
    hero: { emoji: '🚗', tagline: 'Drive customers\' own cars: in-city by the hour, outstation by the day' },
    pricingPattern: 'PER_TIME_BLOCK',
    calendarMode: 'SLOT_GRAIN',
    defaultLeadTimeHours: 12,
    requiredKyc: ['AADHAAR', 'PAN', 'DRIVING_LICENSE', 'POLICE_VERIFICATION'],
    steps: [
      { key: 'business', title: 'About you', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'drivers',
        title: 'Drivers & trips',
        fields: [
          {
            key: 'agencyType', label: 'You are', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'INDIVIDUAL_DRIVER', label: 'An individual driver' },
              { value: 'SMALL_AGENCY',      label: 'Small agency (2-10 drivers)' },
              { value: 'LARGE_AGENCY',      label: 'Large agency (10+ drivers)' },
            ],
          },
          {
            key: 'tripTypes', label: 'Trips you take', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'LOCAL',      label: 'In-city (by the hour)' },
              { value: 'OUTSTATION', label: 'Outstation (by the day)' },
              { value: 'AIRPORT',    label: 'Airport pickup / drop' },
              { value: 'EVENT',      label: 'Weddings & events' },
            ],
          },
          {
            key: 'carTypes', label: 'Cars you can drive', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'HATCHBACK', label: 'Hatchback' },
              { value: 'SEDAN',     label: 'Sedan' },
              { value: 'SUV',       label: 'SUV / MUV' },
              { value: 'LUXURY',    label: 'Luxury' },
            ],
          },
          {
            key: 'transmissions', label: 'Gearbox', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'MANUAL',    label: 'Manual' },
              { value: 'AUTOMATIC', label: 'Automatic' },
            ],
          },
          { key: 'driverCount',        label: 'Drivers on your roster', type: 'number', target: 'typeAttributes', placeholder: '1' },
          { key: 'experienceYearsAvg', label: 'Average driving experience (years)', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'outstationMaxDays',  label: 'Longest outstation trip you take (days)', type: 'number', target: 'typeAttributes', placeholder: '7' },
          { key: 'uniformProvided',    label: 'Drivers wear a uniform?', type: 'boolean', target: 'typeAttributes' },
          {
            key: 'languagesSpoken', label: 'Languages your drivers speak', type: 'multiselect', target: 'typeAttributes',
            options: ['HINDI','ENGLISH','TAMIL','BENGALI','MARATHI','GUJARATI','TELUGU','KANNADA','PUNJABI']
              .map(v => ({ value: v, label: v })),
          },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'A valid driving licence and police verification are mandatory because you drive customers\' cars.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'dl',      label: 'Driving licence', type: 'kyc-doc', documentType: 'DRIVING_LICENSE', required: true,
            helpText: 'Agencies: upload licences for every driver as one PDF.' },
          { key: 'police',  label: 'Police verification certificate', type: 'kyc-doc', documentType: 'POLICE_VERIFICATION', required: true },
          { key: 'gst',     label: 'GST (if applicable)', type: 'kyc-doc', documentType: 'GST' },
        ],
      },
    ],
  },

  // ────────────────── VENUE ───────────────────────────────
  VENUE: {
    serviceType: 'VENUE',
    displayName: 'Wedding & Event Venue',
    hero: { emoji: '🏛️', tagline: 'List your banquet hall, lawn or resort: per-plate menus, dates by lunch / dinner' },
    pricingPattern: 'PER_UNIT_TIERED',
    calendarMode: 'SLOT_GRAIN',
    defaultLeadTimeHours: 72,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About your venue', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'venue',
        title: 'Venue details',
        description: 'After approval, set your menu packages (per plate), venue rental, guest limits and halls from your vendor dashboard.',
        fields: [
          {
            key: 'venueType', label: 'Type of venue', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'BANQUET_HALL',      label: 'Banquet hall' },
              { value: 'LAWN',              label: 'Lawn / open ground' },
              { value: 'RESORT',            label: 'Resort' },
              { value: 'HOTEL',             label: 'Hotel' },
              { value: 'FARMHOUSE',         label: 'Farmhouse' },
              { value: 'KALYANA_MANDAPAM',  label: 'Kalyana mandapam / marriage hall' },
              { value: 'HERITAGE',          label: 'Heritage / palace' },
              { value: 'ROOFTOP',           label: 'Rooftop' },
              { value: 'CONVENTION_CENTRE', label: 'Convention centre' },
            ],
          },
          { key: 'locality', label: 'Locality / area', type: 'text', target: 'typeAttributes', required: true, placeholder: 'Gachibowli' },
          { key: 'address',  label: 'Full address',    type: 'textarea', target: 'typeAttributes', required: true },
          { key: 'roomsCount',      label: 'Guest rooms on site', type: 'number', target: 'typeAttributes', placeholder: '0' },
          { key: 'parkingCapacity', label: 'Parking (cars)',      type: 'number', target: 'typeAttributes', placeholder: '100' },
          { key: 'outsideCateringAllowed', label: 'Outside caterers allowed?', type: 'boolean', target: 'typeAttributes' },
          { key: 'outsideDecorAllowed',    label: 'Outside decorators allowed?', type: 'boolean', target: 'typeAttributes' },
          { key: 'alcoholAllowed',         label: 'Alcohol allowed?',            type: 'boolean', target: 'typeAttributes' },
          { key: 'djAllowed',              label: 'DJ / music allowed?',         type: 'boolean', target: 'typeAttributes' },
          { key: 'lateNightAllowed',       label: 'Events past 10 pm allowed?',  type: 'boolean', target: 'typeAttributes' },
          {
            key: 'amenities', label: 'Amenities', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'AC',           label: 'Air-conditioned' },
              { value: 'BRIDAL_ROOM',  label: 'Bridal / changing room' },
              { value: 'POWER_BACKUP', label: 'Power backup' },
              { value: 'VALET',        label: 'Valet parking' },
              { value: 'STAGE',        label: 'Stage' },
              { value: 'POOL',         label: 'Pool' },
              { value: 'WHEELCHAIR',   label: 'Wheelchair access' },
              { value: 'HAVAN_SPACE',  label: 'Space for havan / mandap' },
            ],
          },
        ],
      },
      {
        key: 'coverage',
        title: 'Location',
        fields: [
          { key: 'homeCity',    label: 'City',    type: 'text', required: true, placeholder: 'Hyderabad' },
          { key: 'homePincode', label: 'Pincode', type: 'text', required: true },
        ],
      },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'ID of the owner or manager. Add GST, and FSSAI if you run in-house catering.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (if applicable)',   type: 'kyc-doc', documentType: 'GST' },
          { key: 'fssai',   label: 'FSSAI (in-house catering)', type: 'kyc-doc', documentType: 'FSSAI' },
        ],
      },
    ],
  },

  // ────────────────── TENT_HOUSE ─────────────────────────
  TENT_HOUSE: {
    serviceType: 'TENT_HOUSE',
    displayName: 'Tent House',
    hero: { emoji: '⛺', tagline: 'Shamiana, pandal and tent setups for weddings and functions' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 72,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About your tent house', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'capabilities',
        title: 'Tents & supplies',
        description: 'After approval, add each package from your vendor dashboard (e.g. "Waterproof pandal 40×60 ft, 2 days, with 200 chairs") with its price per event.',
        fields: [
          {
            key: 'tentTypes', label: 'Tents you set up', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'WATERPROOF_PANDAL', label: 'Waterproof pandal' },
              { value: 'SHAMIANA',          label: 'Shamiana' },
              { value: 'GERMAN_HANGER',     label: 'German hanger / aluminium structure' },
              { value: 'DOME',              label: 'Dome tent' },
              { value: 'CANOPY',            label: 'Canopy / gazebo' },
              { value: 'MANDAP',            label: 'Mandap' },
            ],
          },
          {
            key: 'supplies', label: 'What else you supply', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'CHAIRS',            label: 'Chairs' },
              { value: 'TABLES',            label: 'Tables' },
              { value: 'SOFAS',             label: 'Sofas / stage seating' },
              { value: 'STAGE',             label: 'Stage' },
              { value: 'LIGHTING',          label: 'Lighting' },
              { value: 'GENERATOR',         label: 'Generator' },
              { value: 'COOLERS_FANS',      label: 'Coolers / fans / heaters' },
              { value: 'CARPETS',           label: 'Carpets / flooring' },
              { value: 'CROCKERY',          label: 'Crockery' },
              { value: 'CATERING_COUNTERS', label: 'Catering counters' },
            ],
          },
          { key: 'setupIncluded', label: 'Your crew sets up and takes down the tent?', type: 'boolean', target: 'typeAttributes' },
          { key: 'maxCoveredAreaSqft', label: 'Largest area you can cover (sq ft)', type: 'number', target: 'typeAttributes', placeholder: '5000' },
          { key: 'largestEventHandledPax', label: 'Largest event handled (guests)', type: 'number', target: 'typeAttributes', placeholder: '800' },
          { key: 'crewSizeDefault', label: 'Default crew size', type: 'number', target: 'typeAttributes', placeholder: '8' },
        ],
      },
      {
        key: 'days',
        title: 'Days & pricing',
        description: 'Customers pick a setup date and a removal date. Your package prices cover the days below; longer bookings add your extra-day charge. You confirm the final price on every request before the customer pays.',
        fields: [
          { key: 'includedDays', label: 'Days your package price covers', type: 'number', target: 'typeAttributes', placeholder: '2',
            helpText: 'From the day the tent goes up to the day it comes down. Most tent houses include 2 days.' },
          { key: 'extraDayRupees', label: 'Charge per extra day (₹)', type: 'number', target: 'typeAttributes', placeholder: '3000',
            helpText: 'Leave empty if you prefer to quote extra days yourself when you accept the request.' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Required if your turnover crosses ₹20L.' },
          { key: 'insurance', label: 'Liability insurance (optional)', type: 'kyc-doc', documentType: 'INSURANCE',
            helpText: 'Recommended: tents, wiring and generators carry risk.' },
        ],
      },
    ],
  },

  // ────────────────── MEHENDI ────────────────────────────
  MEHENDI: {
    serviceType: 'MEHENDI',
    displayName: 'Mehndi Artist',
    hero: { emoji: '🌿', tagline: 'Bridal and guest mehndi for weddings, sangeet and festivals' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 48,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About you', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'styles',
        title: 'Styles & team',
        description: 'After approval, add your packages from your vendor dashboard, e.g. "Bridal: full hands + feet" with a fixed price, and "Guest mehndi, per hand" that customers book by quantity.',
        fields: [
          {
            key: 'mehendiStyles', label: 'Styles you do', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'BRIDAL',      label: 'Bridal' },
              { value: 'ARABIC',      label: 'Arabic' },
              { value: 'RAJASTHANI',  label: 'Rajasthani' },
              { value: 'INDO_ARABIC', label: 'Indo-Arabic' },
              { value: 'MARWARI',     label: 'Marwari' },
              { value: 'PORTRAIT',    label: 'Portrait / figure' },
              { value: 'MINIMAL',     label: 'Minimal' },
              { value: 'GLITTER',     label: 'Glitter / colour' },
            ],
          },
          { key: 'organicHenna',      label: 'You use natural / organic henna cones?', type: 'boolean', target: 'typeAttributes' },
          { key: 'teamSize',          label: 'Artists you can send to one event', type: 'number', target: 'typeAttributes', placeholder: '3' },
          { key: 'guestHandsPerHour', label: 'Guest hands per hour (per artist, simple designs)', type: 'number', target: 'typeAttributes', placeholder: '8' },
          { key: 'experienceYears',   label: 'Years of experience', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'travelsToVenue',    label: 'You come to the customer\'s home / venue?', type: 'boolean', target: 'typeAttributes' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Required if your turnover crosses ₹20L.' },
        ],
      },
    ],
  },

  // ────────────────── MAKEUP_ARTIST ──────────────────────────
  MAKEUP_ARTIST: {
    serviceType: 'MAKEUP_ARTIST',
    displayName: 'Makeup Artist',
    hero: { emoji: '💄', tagline: 'Bridal, engagement and party makeup for weddings and celebrations' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 48,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About you', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'styles',
        title: 'Styles & team',
        description: 'After approval, add your packages from your vendor dashboard, e.g. "Bridal HD makeup + hairstyling" with a fixed price, and "Party makeup, per person" that customers book by quantity.',
        fields: [
          {
            key: 'makeupStyles', label: 'Makeup you do', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'BRIDAL',     label: 'Bridal' },
              { value: 'ENGAGEMENT', label: 'Engagement / reception' },
              { value: 'PARTY',      label: 'Party / guest' },
              { value: 'HD',         label: 'HD makeup' },
              { value: 'AIRBRUSH',   label: 'Airbrush' },
              { value: 'NATURAL',    label: 'Natural / minimal' },
              { value: 'GROOM',      label: 'Groom' },
              { value: 'PHOTOSHOOT', label: 'Pre-wedding / photoshoot' },
            ],
          },
          {
            key: 'servicesOffered', label: 'Also included / on offer', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'HAIRSTYLING',     label: 'Hairstyling' },
              { value: 'SAREE_DRAPING',   label: 'Saree draping' },
              { value: 'DUPATTA_SETTING', label: 'Dupatta / jewellery setting' },
              { value: 'NAIL_ART',        label: 'Nail art' },
              { value: 'LASHES',          label: 'Lashes & lenses' },
              { value: 'TRIAL',           label: 'Trial session before the day' },
            ],
          },
          { key: 'brandsUsed',      label: 'Brands you use', type: 'text', target: 'typeAttributes', placeholder: 'MAC, Huda Beauty, Kryolan' },
          { key: 'teamSize',        label: 'Artists you can send to one event', type: 'number', target: 'typeAttributes', placeholder: '2' },
          { key: 'experienceYears', label: 'Years of experience', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'travelsToVenue',  label: 'You come to the customer\'s home / venue?', type: 'boolean', target: 'typeAttributes' },
          { key: 'hasStudio',       label: 'You have a studio / salon customers can visit?', type: 'boolean', target: 'typeAttributes' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Required if your turnover crosses ₹20L.' },
        ],
      },
    ],
  },

  // ────────────────── COOK (V66) ──────────────────────────
  // On approval this creates the cook's page (/cooks/{id}). The team is added afterwards,
  // in the dashboard under "Cooking & team".
  COOK: {
    serviceType: 'COOK',
    displayName: 'Cook',
    hero: { emoji: '👨‍🍳', tagline: 'Cook daily meals at home, by the month, or for events' },
    pricingPattern: 'PER_TIME_BLOCK',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 24,
    requiredKyc: ['AADHAAR', 'PAN', 'FSSAI'],
    steps: [
      {
        key: 'business', title: 'About you',
        fields: COMMON_BUSINESS_FIELDS.filter(f => f.key !== 'foundedYear').map(f =>
          f.key === 'businessName' ? { ...f, label: 'Your name or business name', placeholder: 'e.g. Sunita Home Kitchen' }
          : f.key === 'vendorSlug' ? { ...f, placeholder: 'sunita-home-kitchen', helpText: 'Used for your QR code link' }
          : f.key === 'tagline' ? { ...f, placeholder: 'Home-style North Indian food since 2018' }
          : f.key === 'heroImageUrl' ? { ...f, label: 'Your photo' } : f),
      },
      {
        key: 'cooking', title: 'Cooking & rates',
        description: 'After approval you can add your team (assistant cooks, helpers, waiters) and photos of your food from your dashboard.',
        fields: [
          {
            key: 'chefType', label: 'What kind of cook are you?', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'DOMESTIC',         label: 'Home cook (daily meals)' },
              { value: 'PROFESSIONAL',     label: 'Professional chef' },
              { value: 'EVENT_SPECIALIST', label: 'Event cook / caterer' },
            ],
          },
          {
            key: 'cuisines', label: 'What do you cook?', type: 'multiselect', target: 'typeAttributes', required: true,
            options: ['SOUTH_INDIAN', 'NORTH_INDIAN', 'BENGALI', 'MAHARASHTRIAN', 'GUJARATI', 'PUNJABI', 'HYDERABADI', 'KERALA',
              'CHINESE', 'CONTINENTAL', 'MUGHLAI', 'STREET_FOOD', 'DESSERTS', 'VEGAN', 'JAIN']
              .map(v => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') })),
          },
          { key: 'specialties',       label: 'Your best dishes', type: 'text', target: 'typeAttributes', placeholder: 'Biryani, tandoori, sweets' },
          { key: 'experienceYears',   label: 'Years of experience', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'languages',         label: 'Languages you speak', type: 'text', target: 'typeAttributes', placeholder: 'Hindi, English' },
          { key: 'dailyRateRupees',   label: 'Rate per day (₹)', type: 'number', target: 'typeAttributes', required: true, placeholder: '800' },
          { key: 'monthlyRateRupees', label: 'Rate per month (₹)', type: 'number', target: 'typeAttributes', placeholder: '15000', helpText: 'If you take monthly customers.' },
          { key: 'eventPlateRupees',  label: 'Lowest price per plate for events (₹)', type: 'number', target: 'typeAttributes', placeholder: '250', helpText: 'If you cook for events.' },
          { key: 'eventMinPax',       label: 'Smallest event (guests)', type: 'number', target: 'typeAttributes', placeholder: '20' },
          { key: 'eventMaxPax',       label: 'Largest event (guests)', type: 'number', target: 'typeAttributes', placeholder: '200' },
        ],
      },
      {
        key: 'coverage', title: 'Where you work',
        fields: [
          ...COMMON_COVERAGE_FIELDS.filter(f => f.key === 'homeCity' || f.key === 'homePincode'),
          { key: 'localities', label: 'Areas you go to', type: 'text', target: 'typeAttributes', placeholder: 'Whitefield, Indiranagar' },
        ],
      },
      {
        key: 'kyc', title: 'KYC documents',
        description: 'We check these before your page goes live.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'fssai',   label: 'FSSAI food licence', type: 'kyc-doc', documentType: 'FSSAI', required: true,
            helpText: 'You can apply for one at foscos.fssai.gov.in.' },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST' },
        ],
      },
    ],
  },

  // ────────────────── CARPENTER (V44) ──────────────────────
  // Priced after a site visit: listings start as REQUEST_FIRST; the vendor schedules
  // a visit, measures, then sends the quote (POST /chef-events/{id}/vendor-visit).
  CARPENTER: {
    serviceType: 'CARPENTER',
    displayName: 'Carpenter',
    hero: { emoji: '🪚', tagline: 'Furniture, wardrobes, modular kitchens and repairs: get local jobs' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 24,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About you', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'work',
        title: 'Your work',
        description: 'After approval, add your services from your vendor dashboard with a starting price, e.g. "Site visit & measurement ₹199", "Sliding wardrobe, per running ft, from ₹1,400", "Furniture repair visit ₹499". Customers send a request, you visit and measure, then send the final price.',
        fields: [
          {
            key: 'workTypes', label: 'Work you take on', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'FURNITURE',       label: 'Custom furniture' },
              { value: 'WARDROBE',        label: 'Wardrobes' },
              { value: 'MODULAR_KITCHEN', label: 'Modular kitchen' },
              { value: 'BED',             label: 'Beds & storage' },
              { value: 'TV_UNIT',         label: 'TV units & shelves' },
              { value: 'DOOR_WINDOW',     label: 'Doors & windows' },
              { value: 'PARTITION',       label: 'Partitions & panelling' },
              { value: 'FALSE_CEILING',   label: 'False ceiling' },
              { value: 'POLISHING',       label: 'Polishing' },
              { value: 'ASSEMBLY',        label: 'Furniture assembly' },
              { value: 'REPAIR',          label: 'Repairs' },
            ],
          },
          {
            key: 'materials', label: 'Materials you work with', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'PLYWOOD',    label: 'Plywood' },
              { value: 'MDF',        label: 'MDF' },
              { value: 'HDHMR',      label: 'HDHMR' },
              { value: 'SOLID_WOOD', label: 'Solid wood' },
              { value: 'LAMINATE',   label: 'Laminate' },
              { value: 'VENEER',     label: 'Veneer' },
              { value: 'ACRYLIC',    label: 'Acrylic' },
            ],
          },
          { key: 'teamSize',         label: 'Carpenters in your team', type: 'number', target: 'typeAttributes', placeholder: '3' },
          { key: 'experienceYears',  label: 'Years of experience', type: 'number', target: 'typeAttributes', placeholder: '8' },
          { key: 'hasWorkshop',      label: 'You have your own workshop?', type: 'boolean', target: 'typeAttributes' },
          { key: 'doesSmallRepairs', label: 'You take small repair jobs too?', type: 'boolean', target: 'typeAttributes' },
          { key: 'warrantyMonths',   label: 'Warranty on your work (months)', type: 'number', target: 'typeAttributes', placeholder: '12' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Required if your turnover crosses ₹20L.' },
        ],
      },
    ],
  },

  // ────────────────── INTERIOR_DESIGNER (V44) ──────────────────
  INTERIOR_DESIGNER: {
    serviceType: 'INTERIOR_DESIGNER',
    displayName: 'Interior Designer',
    hero: { emoji: '🛋️', tagline: 'Home and office interiors: get project enquiries from homeowners near you' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 24,
    requiredKyc: ['AADHAAR', 'PAN'],
    steps: [
      { key: 'business', title: 'About your studio', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'practice',
        title: 'Your practice',
        description: 'After approval, add your services from your vendor dashboard with a starting price, e.g. "Design consultation ₹999", "2BHK full interiors, from ₹3,50,000", "Modular kitchen, from ₹1,20,000". Customers send a request, you visit the site, then send the final quote.',
        fields: [
          {
            key: 'designStyles', label: 'Styles you design in', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'MODERN',       label: 'Modern' },
              { value: 'CONTEMPORARY', label: 'Contemporary' },
              { value: 'MINIMAL',      label: 'Minimal' },
              { value: 'TRADITIONAL',  label: 'Traditional Indian' },
              { value: 'SCANDINAVIAN', label: 'Scandinavian' },
              { value: 'INDUSTRIAL',   label: 'Industrial' },
              { value: 'LUXURY',       label: 'Luxury' },
              { value: 'BOHO',         label: 'Boho' },
            ],
          },
          {
            key: 'servicesOffered', label: 'What you take on', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'FULL_HOME',       label: 'Full home interiors' },
              { value: 'MODULAR_KITCHEN', label: 'Modular kitchen' },
              { value: 'WARDROBES',       label: 'Wardrobes & storage' },
              { value: 'LIVING_ROOM',     label: 'Living room' },
              { value: 'BEDROOM',         label: 'Bedrooms' },
              { value: 'FALSE_CEILING',   label: 'False ceiling & lighting' },
              { value: 'OFFICE',          label: 'Office interiors' },
              { value: 'RENOVATION',      label: 'Renovation' },
              { value: 'CONSULTATION',    label: 'Design consultation only' },
            ],
          },
          {
            key: 'projectTypes', label: 'Property types', type: 'multiselect', target: 'typeAttributes',
            options: [
              { value: 'APARTMENT',         label: 'Apartments' },
              { value: 'VILLA',             label: 'Villas' },
              { value: 'INDEPENDENT_HOUSE', label: 'Independent houses' },
              { value: 'OFFICE',            label: 'Offices' },
              { value: 'RETAIL',            label: 'Shops & retail' },
            ],
          },
          { key: 'minProjectBudgetRupees', label: 'Smallest project you take (₹)', type: 'number', target: 'typeAttributes', placeholder: '150000' },
          { key: 'executionIncluded', label: 'You also build it (design + execution)?', type: 'boolean', target: 'typeAttributes',
            helpText: 'Leave off if you only design and the customer hires the contractor.' },
          { key: 'provides3dDesigns', label: 'You share 3D designs before work starts?', type: 'boolean', target: 'typeAttributes' },
          { key: 'warrantyYears',     label: 'Warranty on your work (years)', type: 'number', target: 'typeAttributes', placeholder: '5' },
          { key: 'teamSize',          label: 'People in your team', type: 'number', target: 'typeAttributes', placeholder: '6' },
          { key: 'experienceYears',   label: 'Years of experience', type: 'number', target: 'typeAttributes', placeholder: '7' },
          { key: 'iiidMember',        label: 'IIID member?', type: 'boolean', target: 'typeAttributes' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST certificate (optional)', type: 'kyc-doc', documentType: 'GST',
            helpText: 'Most design studios have one. Required if your turnover crosses ₹20L.' },
        ],
      },
    ],
  },

  // ────────────────── APPLIANCE_RENTAL ──────────────────────
  APPLIANCE_RENTAL: {
    serviceType: 'APPLIANCE_RENTAL',
    displayName: 'Kitchen & Utensil Rental',
    hero: { emoji: '🍳', tagline: 'Rent out grills, induction kadai, dispensers, utensils & crockery for events' },
    pricingPattern: 'FLAT_PER_ITEM',
    calendarMode: 'DAY_GRAIN',
    defaultLeadTimeHours: 24,
    requiredKyc: ['AADHAAR', 'PAN', 'GST'],
    steps: [
      { key: 'business', title: 'About your rental business', fields: COMMON_BUSINESS_FIELDS },
      {
        key: 'inventory',
        title: 'What you rent out',
        description: 'After approval you can add each item (e.g. "Electric grill", "Induction kadai – large") with its per-day rate from your vendor dashboard.',
        fields: [
          {
            key: 'rentalCategories', label: 'Categories you stock', type: 'multiselect', target: 'typeAttributes', required: true,
            options: [
              { value: 'COOKING',  label: 'Cooking (grills, stoves, induction, tandoor)' },
              { value: 'WARMING',  label: 'Warming (chafing dishes, warmers)' },
              { value: 'PREP',     label: 'Prep (mixers, grinders, processors)' },
              { value: 'BEVERAGE', label: 'Beverage (urns, dispensers)' },
              { value: 'UTENSILS', label: 'Utensils (kadai, pots, knives, chopping boards)' },
              { value: 'CROCKERY', label: 'Crockery & cutlery' },
              { value: 'SERVING',  label: 'Serving (trays, buffet stands)' },
            ],
          },
          {
            key: 'deliveryMode', label: 'How do items reach the customer?', type: 'select', target: 'typeAttributes', required: true,
            options: [
              { value: 'SELF',        label: 'I deliver and pick up' },
              { value: 'PARTNER',     label: 'Delivery partner (Porter / Dunzo)' },
              { value: 'PICKUP_ONLY', label: 'Customer picks up from my location' },
            ],
          },
          { key: 'setupAssistance',  label: 'Setup / demo at venue?',             type: 'boolean', target: 'typeAttributes' },
          { key: 'cleaningIncluded', label: 'Cleaning after return included?',    type: 'boolean', target: 'typeAttributes',
            helpText: 'If no, customers must return items washed.' },
          { key: 'minRentalDays',    label: 'Minimum rental (days)',              type: 'number',  target: 'typeAttributes', placeholder: '1' },
          { key: 'maxEventPax',      label: 'Largest event you can equip (guests)', type: 'number', target: 'typeAttributes', placeholder: '300' },
        ],
      },
      { key: 'coverage', title: 'Service area', fields: COMMON_COVERAGE_FIELDS },
      {
        key: 'kyc',
        title: 'KYC documents',
        description: 'GST is required because rentals are a commercial supply.',
        fields: [
          { key: 'aadhaar', label: 'Aadhaar', type: 'kyc-doc', documentType: 'AADHAAR', required: true },
          { key: 'pan',     label: 'PAN',     type: 'kyc-doc', documentType: 'PAN',     required: true },
          { key: 'gst',     label: 'GST certificate', type: 'kyc-doc', documentType: 'GST', required: true },
        ],
      },
    ],
  },
};
