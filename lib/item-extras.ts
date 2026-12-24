/**
 * Extra, vendor-supplied details for a storefront service item, stored in the
 * item's free-form `options` JSON (no DB column needed):
 *
 *   options.links    — [{ type, url }] social / video / website links
 *   options.includes — ["Stage setup", "2 hours performance", ...]
 *
 * Gallery photos live in the item's own `photos` array; photos[0] is the cover
 * and is mirrored into `heroPhotoUrl` for older clients.
 *
 * Everything here is vendor input shown on a public page, so links are only
 * ever rendered after `safeUrl()` (http/https only — blocks javascript: etc.).
 */

export const MAX_ITEM_PHOTOS = 10;
export const MAX_ITEM_LINKS = 6;
export const MAX_ITEM_INCLUDES = 12;

export type LinkType = 'INSTAGRAM' | 'YOUTUBE' | 'FACEBOOK' | 'WHATSAPP' | 'WEBSITE' | 'OTHER';

export type ItemLink = { type: LinkType; url: string };

export const LINK_META: Record<LinkType, { label: string; icon: string; placeholder: string }> = {
  INSTAGRAM: { label: 'Instagram', icon: '📸', placeholder: 'https://instagram.com/reel/…' },
  YOUTUBE:   { label: 'YouTube',   icon: '▶️', placeholder: 'https://youtube.com/watch?v=…' },
  FACEBOOK:  { label: 'Facebook',  icon: '👍', placeholder: 'https://facebook.com/…' },
  WHATSAPP:  { label: 'WhatsApp catalogue', icon: '💬', placeholder: 'https://wa.me/c/…' },
  WEBSITE:   { label: 'Website',   icon: '🌐', placeholder: 'https://yourwebsite.com/…' },
  OTHER:     { label: 'Other link', icon: '🔗', placeholder: 'https://…' },
};

/** WhatsApp links would show the vendor's number to everyone, so they can't be added. */
export const LINK_TYPES = (Object.keys(LINK_META) as LinkType[]).filter(t => t !== 'WHATSAPP');

/** Returns a normalised http(s) URL, or null if the input isn't a safe web link. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`; // "instagram.com/x" -> https://
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Uploaded-image URL check: http(s) only (allows localhost, for dev uploads). */
export function safeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Guess the platform from a pasted URL. */
export function detectLinkType(url: string): LinkType {
  const host = (() => { try { return new URL(safeUrl(url) ?? '').hostname.toLowerCase(); } catch { return ''; } })();
  if (/(^|\.)instagram\.com$|(^|\.)instagr\.am$/.test(host)) return 'INSTAGRAM';
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(host)) return 'YOUTUBE';
  if (/(^|\.)facebook\.com$|(^|\.)fb\.(com|watch)$/.test(host)) return 'FACEBOOK';
  if (/(^|\.)wa\.me$|(^|\.)whatsapp\.com$/.test(host)) return 'WHATSAPP';
  return 'WEBSITE';
}

/** Read links from item options, dropping anything malformed or unsafe. */
export function readLinks(options: Record<string, any> | null | undefined): ItemLink[] {
  const raw = options?.links;
  if (!Array.isArray(raw)) return [];
  const out: ItemLink[] = [];
  for (const l of raw) {
    const url = safeUrl(l?.url);
    if (!url || detectLinkType(url) === 'WHATSAPP') continue;
    const type: LinkType = LINK_TYPES.includes(l?.type) ? l.type : detectLinkType(url);
    out.push({ type, url });
    if (out.length >= MAX_ITEM_LINKS) break;
  }
  return out;
}

/* ── Uploaded videos (options.videos) ─────────────────────────────────── */

export const MAX_ITEM_VIDEOS = 3;
export const MAX_VIDEO_MB = 50;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

/** options.videos — clips the vendor uploaded themselves (for vendors with no Instagram/YouTube). */
export type ItemVideo = { url: string };

export function readVideos(options: Record<string, any> | null | undefined): ItemVideo[] {
  const raw = options?.videos;
  if (!Array.isArray(raw)) return [];
  const out: ItemVideo[] = [];
  for (const v of raw) {
    const url = safeImageUrl(v?.url);
    if (url) out.push({ url });
    if (out.length >= MAX_ITEM_VIDEOS) break;
  }
  return out;
}

export function readIncludes(options: Record<string, any> | null | undefined): string[] {
  const raw = options?.includes;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is string => typeof s === 'string' && !!s.trim())
    .map(s => s.trim().slice(0, 120)).slice(0, MAX_ITEM_INCLUDES);
}

/* ── Artists / line-up (BookMyShow-style) ─────────────────────────────── */

export const MAX_ITEM_ARTISTS = 20;

/** options.artists — the people who perform/deliver this item. */
export type Artist = { name: string; role?: string; photoUrl?: string; link?: string };

export const ARTIST_ROLE_SUGGESTIONS = [
  'Lead singer', 'Singer', 'Playback singer', 'Guitarist', 'Keyboardist', 'Drummer',
  'Tabla player', 'Flautist', 'Violinist', 'DJ', 'Anchor / Emcee', 'Dancer', 'Choreographer',
  'Comedian', 'Magician', 'Band', 'Pandit', 'Chef', 'Decorator', 'Photographer',
];

/** Read artists from item options, dropping nameless entries and unsafe links. */
export function readArtists(options: Record<string, any> | null | undefined): Artist[] {
  const raw = options?.artists;
  if (!Array.isArray(raw)) return [];
  const out: Artist[] = [];
  for (const a of raw) {
    const name = typeof a?.name === 'string' ? a.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const role = typeof a?.role === 'string' && a.role.trim() ? a.role.trim().slice(0, 60) : undefined;
    const photoUrl = safeImageUrl(a?.photoUrl) ?? undefined;
    const link = safeUrl(a?.link) ?? undefined;
    out.push({ name, role, photoUrl, link });
    if (out.length >= MAX_ITEM_ARTISTS) break;
  }
  return out;
}

/** "Arijit, Shreya +2" style short line-up for cards. */
export function lineupSummary(artists: Artist[], show = 2): string {
  if (!artists.length) return '';
  const names = artists.slice(0, show).map(a => a.name).join(', ');
  return artists.length > show ? `${names} +${artists.length - show}` : names;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
}

/* ── Booking choices (mirrors services-service ItemChoices.java) ─────────
 * options.booking = { genres[], sound: { mode: CHOICE|INCLUDED|NONE, withPricePaise },
 *                     arrivalTime, songRequests }
 * Every SINGER item gets choices even without setup. The server re-validates
 * and prices "with sound" itself — this copy is for the form + price preview.
 */

export const STANDARD_GENRES = [
  'Bollywood', 'Sufi', 'Ghazal', 'Classical', 'Semi-classical', 'Devotional / Bhajan',
  'Folk', 'Punjabi', 'Retro / Old Hindi', 'Western / English', 'Rock', 'Pop',
  'Jazz', 'Carnatic', 'Regional',
];
export const MAX_SONG_REQUESTS_CHARS = 1000;

export type SoundMode = 'CHOICE' | 'INCLUDED' | 'NONE';

export type BookingConfig = {
  enabled: boolean;
  genres: string[];
  soundMode: SoundMode;
  soundWithPricePaise: number;
  arrivalTime: boolean;
  songRequests: boolean;
};

export type BookingChoices = { genre?: string; sound?: 'WITH' | 'WITHOUT'; arrivalTime?: string; songRequests?: string };

export function bookingConfig(options: Record<string, any> | null | undefined, serviceType?: string): BookingConfig {
  const b = options?.booking;
  const singer = (serviceType ?? '').toUpperCase() === 'SINGER';
  const configured = !!b && typeof b === 'object' && !Array.isArray(b);
  if (!singer && !configured) {
    return { enabled: false, genres: [], soundMode: 'NONE', soundWithPricePaise: 0, arrivalTime: false, songRequests: false };
  }
  const genres: string[] = [];
  if (configured && Array.isArray(b.genres)) {
    for (const g of b.genres) {
      const s = typeof g === 'string' ? g.trim() : '';
      if (s && s.length <= 40 && !genres.some(x => x.toLowerCase() === s.toLowerCase())) genres.push(s);
    }
  }
  let soundMode: SoundMode = singer ? 'CHOICE' : 'NONE';
  let withPrice = 0;
  if (configured && b.sound && typeof b.sound === 'object') {
    const m = String(b.sound.mode ?? soundMode).toUpperCase();
    if (m === 'CHOICE' || m === 'INCLUDED' || m === 'NONE') soundMode = m;
    withPrice = Math.max(0, Math.min(10_000_000, Math.floor(Number(b.sound.withPricePaise) || 0)));
  }
  if (soundMode !== 'CHOICE') withPrice = 0;
  return {
    enabled: true,
    genres: genres.length ? genres : (singer ? STANDARD_GENRES : []),
    soundMode,
    soundWithPricePaise: withPrice,
    arrivalTime: configured && typeof b.arrivalTime === 'boolean' ? b.arrivalTime : singer,
    songRequests: configured && typeof b.songRequests === 'boolean' ? b.songRequests : singer,
  };
}

/** Customer-facing problem with the choices, or null if they're complete. */
export function choicesProblem(cfg: BookingConfig, c: BookingChoices | undefined, title: string): string | null {
  if (!cfg.enabled) return null;
  if (cfg.genres.length && !c?.genre) return `Select a genre for "${title}"`;
  if (cfg.soundMode === 'CHOICE' && !c?.sound) return `Choose with or without sound equipment for "${title}"`;
  if (cfg.arrivalTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(c?.arrivalTime ?? '')) return `Enter the arrival time for "${title}"`;
  if ((c?.songRequests ?? '').length > MAX_SONG_REQUESTS_CHARS) return `Song requests for "${title}" are too long`;
  return null;
}

/** Extra charge per qty from the choices (preview only — server is authoritative). */
export function choicesAddonPaise(cfg: BookingConfig, c: BookingChoices | undefined): number {
  return cfg.soundMode === 'CHOICE' && c?.sound === 'WITH' ? cfg.soundWithPricePaise : 0;
}

/** All photos for an item, cover first, de-duplicated (handles items saved before galleries). */
export function itemPhotos(item: { heroPhotoUrl?: string | null; photos?: string[] | null }): string[] {
  const all = [item.heroPhotoUrl, ...(item.photos ?? [])].filter((p): p is string => !!p && !!p.trim());
  return Array.from(new Set(all));
}
