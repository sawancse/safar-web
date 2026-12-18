'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mediaList } from '@/lib/review-media';

export type MediaItem = {
  kind: 'photo' | 'video'; url: string;
  author?: string | null; rating?: number | null; comment?: string | null;
};

type Source = {
  photos?: string | string[] | null; videos?: string | string[] | null;
  author?: string | null; rating?: number | null; comment?: string | null;
};

/** One review's attachments as viewer items, videos first. */
export function toMediaItems({ photos, videos, ...who }: Source): MediaItem[] {
  return [
    ...mediaList(videos).map(url => ({ kind: 'video' as const, url, ...who })),
    ...mediaList(photos).map(url => ({ kind: 'photo' as const, url, ...who })),
  ];
}

/** Thumbnails that open a full-screen viewer. With `max`, the last tile shows how many more there are. */
export function ReviewMedia({ items, max, size = 'md' }: { items: MediaItem[]; max?: number; size?: 'md' | 'lg' }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!items.length) return null;
  const shown = max && items.length > max ? items.slice(0, max) : items;
  const hidden = items.length - shown.length;
  const box = size === 'lg' ? 'w-24 h-24 sm:w-32 sm:h-32' : 'w-20 h-20';

  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {shown.map((m, i) => (
          <li key={`${m.url}-${i}`}>
            <button type="button" onClick={() => setOpen(i)}
              aria-label={`Open ${m.kind} ${i + 1} of ${items.length}${m.author ? ` from ${m.author}` : ''}`}
              className={`relative block ${box} rounded-lg overflow-hidden bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 hover:opacity-90`}>
              {m.kind === 'photo' ? (
                <img src={m.url} alt="" loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <>
                  <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1}
                    className="w-full h-full object-cover bg-black pointer-events-none" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center pl-0.5">▶</span>
                  </span>
                </>
              )}
              {hidden > 0 && i === shown.length - 1 && (
                <span className="absolute inset-0 bg-black/60 text-white font-bold flex items-center justify-center">+{hidden}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <MediaViewer items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

function MediaViewer({ items, index, onIndex, onClose }: {
  items: MediaItem[]; index: number; onIndex: (i: number) => void; onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const m = items[index];
  const go = (d: number) => onIndex((index + d + items.length) % items.length);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (items.length > 1 && e.key === 'ArrowRight') go(1);
      else if (items.length > 1 && e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const arrow = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/50 hover:bg-black/80 text-white text-2xl flex items-center justify-center';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Review photos and videos"
      className="fixed inset-0 z-[100] bg-black/95 flex flex-col text-white" onClick={onClose}>
      <div className="flex items-center justify-between px-4 py-3" onClick={e => e.stopPropagation()}>
        <span className="text-sm">{index + 1} / {items.length}</span>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/30">✕</button>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2"
        onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          const dx = touchX.current === null ? 0 : e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          // Dragging a video's seek bar must not change slides.
          if (m.kind === 'photo' && items.length > 1 && Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}>
        {m.kind === 'photo' ? (
          <img src={m.url} alt={m.author ? `Photo from ${m.author}` : 'Review photo'}
            className="max-w-full max-h-full object-contain" onClick={e => e.stopPropagation()} />
        ) : (
          <video key={m.url} src={m.url} controls autoPlay playsInline
            className="max-w-full max-h-full" onClick={e => e.stopPropagation()} />
        )}
        {items.length > 1 && (
          <>
            <button type="button" aria-label="Previous" className={`${arrow} left-3`}
              onClick={e => { e.stopPropagation(); go(-1); }}>‹</button>
            <button type="button" aria-label="Next" className={`${arrow} right-3`}
              onClick={e => { e.stopPropagation(); go(1); }}>›</button>
          </>
        )}
      </div>

      {(m.author || m.comment) && (
        <div className="px-4 py-4 max-w-2xl w-full mx-auto text-sm" onClick={e => e.stopPropagation()}>
          <p className="font-semibold">
            {m.author}
            {m.rating ? <span className="ml-2 text-amber-400">{'★'.repeat(Math.round(m.rating))}</span> : null}
          </p>
          {m.comment && <p className="mt-1 text-white/80 line-clamp-3">{m.comment}</p>}
        </div>
      )}
    </div>,
    document.body,
  );
}
