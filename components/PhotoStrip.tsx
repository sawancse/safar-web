'use client';

import { useEffect, useState } from 'react';

/** A scrolling row of photos; tapping one opens it full screen. */
export default function PhotoStrip({ photos, alt }: { photos: string[]; alt: string }) {
  const [broken, setBroken] = useState<string[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const shown = photos.filter(p => !broken.includes(p));
  const n = shown.length;
  const isOpen = open !== null;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowLeft') setOpen(i => (i === null ? i : (i - 1 + n) % n));
      if (e.key === 'ArrowRight') setOpen(i => (i === null ? i : (i + 1) % n));
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', onKey); };
  }, [isOpen, n]);

  if (n === 0) return null;
  const at = open === null ? 0 : Math.min(open, n - 1);

  return (
    <>
      <div className="flex gap-2 overflow-x-auto snap-x pb-1">
        {shown.map((p, i) => (
          <button key={p} type="button" onClick={() => setOpen(i)} aria-label={`Open ${alt} photo ${i + 1} of ${n}`}
            className="shrink-0 snap-start w-40 sm:w-52 aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p} alt={`${alt} – photo ${i + 1}`} loading="lazy" className="w-full h-full object-cover"
              onError={() => setBroken(b => [...b, p])} />
          </button>
        ))}
      </div>
      {isOpen && (
        <div role="dialog" aria-modal="true" aria-label={`${alt} photos`} onClick={() => setOpen(null)}
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={shown[at]} src={shown[at]} alt={`${alt} – photo ${at + 1}`} onClick={e => e.stopPropagation()} className="max-w-full max-h-[85vh] object-contain" />
          <button type="button" autoFocus onClick={() => setOpen(null)} aria-label="Close photos"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/20 text-white text-xl">✕</button>
          {n > 1 && (
            <>
              <button type="button" aria-label="Previous photo" onClick={e => { e.stopPropagation(); setOpen((at - 1 + n) % n); }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 text-white text-2xl">‹</button>
              <button type="button" aria-label="Next photo" onClick={e => { e.stopPropagation(); setOpen((at + 1) % n); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 text-white text-2xl">›</button>
              <span className="absolute bottom-5 text-sm text-white">{at + 1} / {n}</span>
            </>
          )}
        </div>
      )}
    </>
  );
}
