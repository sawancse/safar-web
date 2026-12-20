'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

/** Multi-photo picker: upload several at once, reorder, set cover, remove. */
export default function PhotoPicker({ photos, max, folder, onChange, onAppend, onBusy }: {
  photos: string[]; max: number; folder: string; onChange: (p: string[]) => void;
  onAppend: (urls: string[]) => void; onBusy: (b: boolean) => void;
}) {
  const [pending, setPending] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    const room = max - photos.length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`Only ${room} more photo${room === 1 ? '' : 's'} allowed — extra files skipped`);
    const ok = files.slice(0, Math.max(0, room)).filter(f => {
      if (!f.type.startsWith('image/')) { problems.push(`${f.name}: not an image`); return false; }
      if (f.size > 10 * 1024 * 1024) { problems.push(`${f.name}: over 10 MB`); return false; }
      return true;
    });
    if (!ok.length) { setErr(problems.join(' · ') || null); return; }

    setErr(null); setPending(ok.length); onBusy(true);
    const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
    // Upload in parallel; keep the order they were picked in.
    const results = await Promise.allSettled(ok.map(f => api.uploadGenericFile(f, folder, t)));
    const urls: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value) urls.push(r.value);
      else problems.push(`${ok[i].name}: upload failed`);
    });
    // Append to the latest list (the user may have removed/reordered photos while these uploaded).
    onAppend(urls);
    setPending(0); onBusy(false);
    setErr(problems.length ? problems.join(' · ') : null);
  }

  function move(i: number, to: number) {
    if (to < 0 || to >= photos.length) return;
    const next = [...photos];
    const [p] = next.splice(i, 1);
    next.splice(to, 0, p);
    onChange(next);
  }

  const full = photos.length >= max;

  return (
    <div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {photos.map((url, i) => (
          <div key={url} className={`relative group rounded-lg overflow-hidden border ${i === 0 ? 'border-orange-500 ring-2 ring-orange-200' : 'border-gray-200'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Photo ${i + 1}`} className="w-full aspect-square object-cover" />
            {i === 0 && <span className="absolute top-1 left-1 text-[10px] font-semibold bg-orange-500 text-white px-1.5 py-0.5 rounded">Cover</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 text-white text-xs">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="px-2 py-1 disabled:opacity-30" aria-label="Move left">◀</button>
              {i !== 0 && (
                <button type="button" onClick={() => move(i, 0)} className="px-1 py-1 text-[10px]" aria-label="Make cover">★</button>
              )}
              <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))} className="px-2 py-1 hover:text-red-300" aria-label="Remove photo">✕</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} className="px-2 py-1 disabled:opacity-30" aria-label="Move right">▶</button>
            </div>
          </div>
        ))}
        {Array.from({ length: pending }).map((_, i) => (
          <div key={`p${i}`} className="aspect-square rounded-lg border border-dashed border-orange-300 bg-orange-50 flex items-center justify-center text-[11px] text-orange-600 animate-pulse">
            Uploading…
          </div>
        ))}
        {!full && pending === 0 && (
          <label className="aspect-square flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50/40 transition text-center px-1">
            <span className="text-xl">📷</span>
            <span className="text-[11px] font-semibold text-gray-700">{photos.length ? 'Add more' : 'Add photos'}</span>
            <span className="text-[10px] text-gray-500">select several</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={pick} />
          </label>
        )}
      </div>
      <p className="text-[11px] text-gray-500 mt-1">JPG / PNG, under 10 MB each. ★ makes a photo the cover.</p>
      {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
    </div>
  );
}
