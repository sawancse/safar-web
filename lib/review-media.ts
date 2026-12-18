/** Photos and videos attached to a review (limits mirror ReviewMediaPolicy in the backend). */

export const MAX_REVIEW_PHOTOS = 10;
export const MAX_REVIEW_VIDEOS = 2;
export const MAX_REVIEW_VIDEO_MB = 50;
export const REVIEW_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

const MAX_SOURCE_PHOTO_MB = 30;
const MAX_EDGE_PX = 1920;

export type ReviewMediaValue = { photoUrls: string[]; videoUrls: string[] };
export const EMPTY_REVIEW_MEDIA: ReviewMediaValue = { photoUrls: [], videoUrls: [] };

/** Booking rows carry the links comma-separated; review rows carry arrays. */
export function mediaList(v?: string | string[] | null): string[] {
  if (!v) return [];
  return (Array.isArray(v) ? v : v.split(',')).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s));
}

/**
 * Shrinks a phone photo to a sensible size before upload. Re-encoding also drops the photo's
 * hidden data (GPS location, phone model), which should not be published with a review.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (file.size > MAX_SOURCE_PHOTO_MB * 1024 * 1024) {
    throw new Error(`Photo is over ${MAX_SOURCE_PHOTO_MB} MB`);
  }
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('This photo could not be read. Please use a JPG or PNG'));
      img.src = src;
    });
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This photo could not be processed');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error('This photo could not be processed');
    return new File([blob], 'review.jpg', { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(src);
  }
}

/**
 * Blanks the GPS position phones write into MP4 / MOV files. The coordinates are overwritten with
 * zeros of the same length, so nothing else in the file moves and the video itself is untouched.
 */
export async function prepareVideo(file: File): Promise<File> {
  if (file.type === 'video/webm') return file;
  // The position lives in the top-level "moov" box; walk the boxes without loading the whole video.
  let at = 0;
  while (at + 8 <= file.size) {
    const head = new DataView(await file.slice(at, at + 16).arrayBuffer());
    const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    let size = head.getUint32(0);
    if (size === 1 && head.byteLength >= 16) size = head.getUint32(8) * 2 ** 32 + head.getUint32(12);
    else if (size === 0) size = file.size - at;
    if (size < 8) break;
    if (type === 'moov') {
      const bytes = new Uint8Array(await file.slice(at, at + size).arrayBuffer());
      const text = new TextDecoder('latin1').decode(bytes);
      const position = /[+-]\d{1,3}\.\d+[+-]\d{1,3}\.\d+(?:[+-]\d+(?:\.\d+)?)?/g;
      let found = false;
      for (let m = position.exec(text); m; m = position.exec(text)) {
        found = true;
        for (let i = m.index; i < m.index + m[0].length; i++) {
          if (bytes[i] >= 0x30 && bytes[i] <= 0x39) bytes[i] = 0x30;
        }
      }
      if (!found) return file;
      return new File([file.slice(0, at), bytes, file.slice(at + size)], file.name, { type: file.type });
    }
    at += size;
  }
  return file;
}
