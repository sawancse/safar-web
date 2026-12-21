/** YouTube links pasted in vendor text → embeddable videos. */

export type YouTubeVideo = { id: string; short: boolean; url: string };

const YT = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})[^\s]*/g;

/** Unique YouTube videos in the text, in order (max `limit`). */
export function youTubeVideos(text: string | null | undefined, limit = 12): YouTubeVideo[] {
  if (!text) return [];
  const out: YouTubeVideo[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(YT)) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ id: m[1], short: m[0].includes('/shorts/'), url: m[0] });
    if (out.length >= limit) break;
  }
  return out;
}

/** The text with YouTube links taken out (shown as players instead, up to youTubeVideos' limit) and blank runs tidied. */
export function withoutYouTubeLinks(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(YT, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
