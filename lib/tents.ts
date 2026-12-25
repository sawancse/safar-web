/** Tent pages, one storefront per city: /tent/purnia. Run by BhramanKaro; only real tent houses are listed on them. */
import { citySlug } from './city-slug';

export type Lang = 'hi' | 'en';
export type TentShape = 'shamiana' | 'pagoda' | 'hangar' | 'dome' | 'mandap' | 'pandal';
export type EventId = 'wedding' | 'reception' | 'haldi' | 'engagement' | 'birthday' | 'puja' | 'corporate';

export type TentCity = {
  slug: string; name: string; aliases?: string[]; lang: Lang;
  layout: 'split' | 'stage' | 'left' | 'band'; shape: TentShape; sky: 'day' | 'night' | 'rain';
  /** bg = page colour, ink = text on it, a/b = tent cloth, trim = edges and lights */
  bg: string; ink: string; a: string; b: string; trim: string;
  h1: string; line: string; tipTitle: string; tip: string; events: EventId[];
};

const ALL: EventId[] = ['wedding', 'reception', 'haldi', 'engagement', 'birthday', 'puja', 'corporate'];
const first = (...e: EventId[]): EventId[] => [...e, ...ALL.filter(x => !e.includes(x))];

export const TENT_CITIES: TentCity[] = [
  { slug: 'triveniganj', name: 'त्रिवेणीगंज', lang: 'hi', layout: 'split', shape: 'shamiana', sky: 'day',
    bg: '#FFC22E', ink: '#5B0F24', a: '#D3203E', b: '#FFF4DC', trim: '#F58A07', events: first('wedding', 'haldi'),
    h1: 'त्रिवेणीगंज की शादी का शामियाना', line: 'पंडाल, कुर्सी, स्टेज और रोशनी। तारीख बताइए, हम टेंट हाउस से बात करके आपको कॉल करेंगे।',
    tipTitle: 'जाड़े की शादी में', tip: 'दिसंबर और जनवरी में कोहरा और ठंड रहती है। चारों तरफ से बंद पंडाल लीजिए और रास्ते पर भी रोशनी लगवाइए, ताकि बारात को दिक्कत न हो।' },
  { slug: 'pipra', name: 'पिपरा', lang: 'hi', layout: 'stage', shape: 'mandap', sky: 'day',
    bg: '#F7D94C', ink: '#4A2A00', a: '#E8890C', b: '#FFF8E1', trim: '#2F7D3B', events: first('haldi', 'wedding'),
    h1: 'पिपरा में हल्दी से विदाई तक का टेंट', line: 'घर के आँगन का छोटा मंडप हो या पूरी शादी का पंडाल, अपनी ज़रूरत बताइए।',
    tipTitle: 'आँगन में कार्यक्रम हो तो', tip: 'आँगन की लंबाई और चौड़ाई नापकर रखिए और गेट की चौड़ाई भी देख लीजिए। इससे टेंट हाउस फोन पर ही बता सकता है कि कौन सा टेंट लगेगा।' },
  { slug: 'simrahi', name: 'सिमराही', aliases: ['simrahi-bazar', 'raghopur'], lang: 'hi', layout: 'left', shape: 'pagoda', sky: 'day',
    bg: '#B93A22', ink: '#FFF1DC', a: '#FFC533', b: '#FFF4DC', trim: '#FFE07A', events: first('wedding', 'birthday'),
    h1: 'सिमराही में हर मौके का टेंट', line: 'शादी, जन्मदिन, पूजा या दुकान का उद्घाटन। छोटे और बड़े, दोनों तरह के टेंट के लिए पूछिए।',
    tipTitle: 'बाज़ार के पास कार्यक्रम हो तो', tip: 'सड़क किनारे टेंट लगाने से पहले जगह की इजाज़त ले लीजिए। सामान उतारने का समय सुबह जल्दी रखिए, जब भीड़ कम होती है।' },
  { slug: 'supaul', name: 'सुपौल', lang: 'hi', layout: 'band', shape: 'pandal', sky: 'night',
    bg: '#5B0F24', ink: '#FFE3A3', a: '#D3203E', b: '#FFD56B', trim: '#FFC533', events: first('reception', 'wedding'),
    h1: 'सुपौल में रिसेप्शन का रोशन पंडाल', line: 'स्टेज, सोफा, रोशनी और खाने के काउंटर। मेहमानों की गिनती बताइए, हम सही टेंट ढूँढने में मदद करेंगे।',
    tipTitle: 'रात के रिसेप्शन में', tip: 'जनरेटर किराए में शामिल है या अलग, यह पहले पूछिए। डीज़ल का खर्च कौन देगा, यह भी लिखवा लीजिए।' },
  { slug: 'madhepura', name: 'मधेपुरा', lang: 'hi', layout: 'stage', shape: 'shamiana', sky: 'day',
    bg: '#14604E', ink: '#FFF3D6', a: '#F58A07', b: '#FFF4DC', trim: '#FFC533', events: first('puja', 'wedding'),
    h1: 'मधेपुरा में पूजा और शादी का पंडाल', line: 'गृह प्रवेश, कथा, जागरण या शादी। बैठने की दरी से लेकर भोज के काउंटर तक का इंतज़ाम पूछिए।',
    tipTitle: 'पूजा और भोज साथ हो तो', tip: 'हवन की जगह कपड़े से दूर और हवादार रखिए। भोज के लिए अलग हिस्सा लीजिए, ताकि पूजा की जगह साफ रहे।' },
  { slug: 'saharsa', name: 'सहरसा', aliases: ['saharsha'], lang: 'hi', layout: 'split', shape: 'pandal', sky: 'day',
    bg: '#BFE6D3', ink: '#123D33', a: '#1F8A70', b: '#FFFFFF', trim: '#F58A07', events: first('wedding', 'puja'),
    h1: 'सहरसा में तख्त और फर्श वाला पंडाल', line: 'खेत या खुले मैदान में शादी है? पंडाल के साथ फर्श, कुर्सी और रोशनी के लिए भी पूछिए।',
    tipTitle: 'ज़मीन नरम हो तो', tip: 'बारिश के बाद खेत की मिट्टी नरम रहती है। तख्त या उठा हुआ फर्श लगवाइए और खंभों की पकड़ जाँचने को कहिए।' },
  { slug: 'purnia', name: 'पूर्णिया', aliases: ['purnea'], lang: 'hi', layout: 'left', shape: 'pandal', sky: 'rain',
    bg: '#1F4E79', ink: '#FFFFFF', a: '#FFC533', b: '#FFF4DC', trim: '#8FD3E8', events: first('wedding', 'reception'),
    h1: 'पूर्णिया में बारिश के लिए तैयार पंडाल', line: 'वाटरप्रूफ पंडाल, बंद दीवारें और उठा हुआ फर्श। मौसम देखकर सही टेंट पूछिए।',
    tipTitle: 'जून से सितंबर के बीच', tip: 'वाटरप्रूफ छत और पानी निकलने की नाली, दोनों पक्का कीजिए। बिजली के तार और जनरेटर ज़मीन से ऊपर रखवाइए।' },
  { slug: 'katihar', name: 'कटिहार', lang: 'hi', layout: 'band', shape: 'pagoda', sky: 'day',
    bg: '#F9B384', ink: '#3B1240', a: '#7B2D8B', b: '#FFF4DC', trim: '#FFC533', events: first('engagement', 'wedding'),
    h1: 'कटिहार में सगाई और शादी का टेंट', line: 'छोटी सगाई से बड़ी शादी तक। मेहमानों की गिनती और बजट बताइए, हम पूछकर कॉल करेंगे।',
    tipTitle: 'ट्रेन से मेहमान आ रहे हों तो', tip: 'सामान रखने और आराम करने के लिए एक छोटा अलग टेंट लीजिए। उसमें कुर्सी, पंखा और पानी का इंतज़ाम रखिए।' },
  { slug: 'kolkata', name: 'Kolkata', aliases: ['calcutta'], lang: 'en', layout: 'stage', shape: 'shamiana', sky: 'night',
    bg: '#A8142A', ink: '#FFFFFF', a: '#FFFFFF', b: '#D3203E', trim: '#FFD56B', events: first('wedding', 'puja'),
    h1: 'A wedding pandal for your Kolkata home or lawn', line: 'From a rooftop aiburobhat to a full wedding pandal. Tell us the date and we’ll look for a tent house.',
    tipTitle: 'Rooftops and April storms', tip: 'For a rooftop, ask how the frame is weighted, since poles can’t go into the ground. In April and May, evening storms are common, so ask for tied-down side walls.' },
  { slug: 'bangalore', name: 'Bangalore', aliases: ['bengaluru'], lang: 'en', layout: 'left', shape: 'dome', sky: 'day',
    bg: '#CDE8A6', ink: '#1C3B1A', a: '#FFFFFF', b: '#E9F5EC', trim: '#F97316', events: first('corporate', 'engagement', 'birthday'),
    h1: 'Garden tents for Bangalore evenings', line: 'Layout birthdays, garden engagements and office events. Tell us the size and we’ll look for the right tent.',
    tipTitle: 'Apartment lawns and evening rain', tip: 'Get your association’s permission for the lawn, the music and the generator first. Evening showers are common from May to October, so choose a covered walkway to the food.' },
  { slug: 'hyderabad', name: 'Hyderabad', lang: 'en', layout: 'split', shape: 'hangar', sky: 'night',
    bg: '#0F3D3E', ink: '#F8E3B0', a: '#F8E3B0', b: '#2C7A78', trim: '#FFC533', events: first('reception', 'wedding'),
    h1: 'A grand reception tent in Hyderabad', line: 'Pillar-free halls for a big walima or reception, with a stage, sofas and separate dining.',
    tipTitle: 'Big guest lists', tip: 'A German hanger has no poles in the middle, so every table can see the stage. For April and May, ask for coolers or AC and enough generator power to run them.' },
  { slug: 'chennai', name: 'Chennai', aliases: ['madras'], lang: 'en', layout: 'band', shape: 'mandap', sky: 'rain',
    bg: '#7A1F5C', ink: '#FFE9C7', a: '#FFC533', b: '#FFF4DC', trim: '#3E9B4F', events: first('wedding', 'puja'),
    h1: 'A Chennai mandapam that plans for rain', line: 'Muhurtham stage, flower pillars and covered dining. Tell us the date and we’ll look for a tent house.',
    tipTitle: 'October to December', tip: 'This is Chennai’s main rainy season. Ask for a waterproof roof over the stage, the dining and the path between them, with a raised floor.' },
  { slug: 'delhi', name: 'Delhi', aliases: ['new-delhi'], lang: 'en', layout: 'stage', shape: 'hangar', sky: 'night',
    bg: '#1B2150', ink: '#FFD9E2', a: '#F48FB1', b: '#FFF4F7', trim: '#FFD56B', events: first('wedding', 'haldi', 'reception'),
    h1: 'A warm tent for a Delhi winter wedding', line: 'Closed walls, carpets, heaters and a lit entrance. Tell us your guest count and date.',
    tipTitle: 'December and January nights', tip: 'Ask for closed side walls, carpet over the whole floor and outdoor-safe heaters with proper airflow. Keep a covered spot at the gate for guests arriving in fog.' },
];

export const tentCity = (slug: string) => TENT_CITIES.find(c => c.slug === slug || c.aliases?.includes(slug));
/** The storefront for a vendor's city name, whichever way they spell it. */
export const tentCityFor = (name: string) => tentCity(citySlug(name));

/** `en` is what our team reads in admin. */
export const EVENTS: Record<EventId, { en: string; hi: string; tent: Record<Lang, string>; need: Record<Lang, string[]> }> = {
  wedding: { en: 'Wedding', hi: 'शादी',
    tent: { en: 'Waterproof pandal or German hanger, with a mandap', hi: 'वाटरप्रूफ पंडाल, साथ में मंडप' },
    need: { en: ['Mandap and varmala stage', 'Chairs, and sofas for family', 'Lighting and entrance gate', 'Generator', 'Catering counters and tables', 'Carpets or raised floor'],
      hi: ['मंडप और वरमाला का स्टेज', 'कुर्सियाँ, घरवालों के लिए सोफा', 'रोशनी और स्वागत गेट', 'जनरेटर', 'खाने के काउंटर और टेबल', 'दरी या उठा हुआ फर्श'] } },
  reception: { en: 'Reception', hi: 'रिसेप्शन',
    tent: { en: 'German hanger or large pandal', hi: 'बड़ा पंडाल या जर्मन हैंगर' },
    need: { en: ['Stage with sofa for the couple', 'Round tables and chairs', 'Stage and entrance lighting', 'Separate dining area', 'Generator', 'Coolers, fans or heaters'],
      hi: ['जोड़े के लिए सोफा वाला स्टेज', 'गोल टेबल और कुर्सियाँ', 'स्टेज और गेट की रोशनी', 'खाने की अलग जगह', 'जनरेटर', 'कूलर, पंखा या हीटर'] } },
  haldi: { en: 'Haldi and mehndi', hi: 'हल्दी और मेहंदी',
    tent: { en: 'Small shamiana or open canopy', hi: 'छोटा शामियाना या खुला कैनोपी' },
    need: { en: ['Low seating and cushions', 'Yellow cloth and flower backdrop', 'Washable floor cover', 'Fans', 'A snacks counter'],
      hi: ['नीची बैठक और गद्दे', 'पीला कपड़ा और फूलों का पर्दा', 'धुलने वाली दरी', 'पंखे', 'नाश्ते का काउंटर'] } },
  engagement: { en: 'Engagement', hi: 'सगाई',
    tent: { en: 'Peaked canopy or dome tent', hi: 'नोक वाला टेंट या डोम टेंट' },
    need: { en: ['Small stage with backdrop', 'Sofa for the couple', 'Chairs for guests', 'Warm lighting', 'Dining tables'],
      hi: ['पर्दे वाला छोटा स्टेज', 'जोड़े के लिए सोफा', 'मेहमानों की कुर्सियाँ', 'रोशनी', 'खाने की टेबल'] } },
  birthday: { en: 'Birthday', hi: 'जन्मदिन',
    tent: { en: 'Canopy or small shamiana', hi: 'कैनोपी या छोटा शामियाना' },
    need: { en: ['Cake table and backdrop', 'Chairs, with small ones for children', 'Lights and music point', 'A snacks counter'],
      hi: ['केक की टेबल और पर्दा', 'कुर्सियाँ, बच्चों के लिए छोटी', 'रोशनी और म्यूज़िक का पॉइंट', 'नाश्ते का काउंटर'] } },
  puja: { en: 'Puja or griha pravesh', hi: 'पूजा और गृह प्रवेश',
    tent: { en: 'Shamiana with open sides', hi: 'खुला शामियाना' },
    need: { en: ['Platform for the puja', 'Carpets for floor seating', 'Chairs for elders', 'Open, airy space for the havan', 'Counters for prasad and food'],
      hi: ['पूजा की चौकी', 'बैठने के लिए दरी', 'बुज़ुर्गों के लिए कुर्सियाँ', 'हवन के लिए खुली जगह', 'प्रसाद और भोज के काउंटर'] } },
  corporate: { en: 'Office or public event', hi: 'दफ़्तर या सभा',
    tent: { en: 'German hanger or dome', hi: 'जर्मन हैंगर या डोम' },
    need: { en: ['Stage and podium', 'Rows of chairs', 'Sound and screen space', 'Registration desk', 'Generator'],
      hi: ['स्टेज और पोडियम', 'कुर्सियों की कतारें', 'साउंड और स्क्रीन की जगह', 'नाम लिखने की टेबल', 'जनरेटर'] } },
};

/** Rough space for guests who sit and eat, without the stage and kitchen. */
export const SQFT_PER_GUEST = 12;
export const GUESTS = [100, 250, 500, 1000];
