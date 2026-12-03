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

export const LINK_TYPES = Object.keys(LINK_META) as LinkType[];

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
    if (!url) continue;
    const type: LinkType = LINK_TYPES.includes(l?.type) ? l.type : detectLinkType(url);
    out.push({ type, url });
    if (out.length >= MAX_ITEM_LINKS) break;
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

/** All photos for an item, cover first, de-duplicated (handles items saved before galleries). */
export function itemPhotos(item: { heroPhotoUrl?: string | null; photos?: string[] | null }): string[] {
  const all = [item.heroPhotoUrl, ...(item.photos ?? [])].filter((p): p is string => !!p && !!p.trim());
  return Array.from(new Set(all));
}
