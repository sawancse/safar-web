'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import {
  MAX_REVIEW_PHOTOS, MAX_REVIEW_VIDEOS, MAX_REVIEW_VIDEO_MB, REVIEW_VIDEO_TYPES,
  preparePhoto, prepareVideo, type ReviewMediaValue,
} from '@/lib/review-media';

type Item = {
  id: number; kind: 'photo' | 'video'; file: File; preview: string;
  status: 'waiting' | 'uploading' | 'done' | 'failed'; progress: number; url?: string; error?: string;
};

/**
 * "Add photos and videos" for every review form. Files upload as soon as they are picked, one at a
 * time; the parent gets the finished links through onChange and should block Submit while busy.
 */
export default function ReviewMediaUploader({ onChange, onBusy, disabled }: {
  onChange: (v: ReviewMediaValue) => void;
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState('');
  const nextId = useRef(1);
  const running = useRef(false);
  const alive = useRef(true);
  const previews = useRef<string[]>([]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      previews.current.forEach(p => URL.revokeObjectURL(p));
    };
  }, []);

  const patch = (id: number, p: Partial<Item>) =>
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...p } : i)));

  // Upload queue: one file at a time keeps slow mobile connections usable.
  useEffect(() => {
    const done = items.filter(i => i.status === 'done' && i.url);
    onChange({
      photoUrls: done.filter(i => i.kind === 'photo').map(i => i.url!),
      videoUrls: done.filter(i => i.kind === 'video').map(i => i.url!),
    });
    onBusy(items.some(i => i.status === 'waiting' || i.status === 'uploading'));

    const next = items.find(i => i.status === 'waiting');
    if (!next || running.current) return;
    running.current = true;
    patch(next.id, { status: 'uploading', progress: 0 });
    (async () => {
      let result: Partial<Item>;
      try {
        const file = next.kind === 'photo' ? await preparePhoto(next.file) : await prepareVideo(next.file);
        const token = localStorage.getItem('access_token') ?? '';
        const url = await api.uploadGenericFileWithProgress(file, 'reviews', token,
          pct => { if (alive.current) patch(next.id, { progress: pct }); });
        result = { status: 'done', url };
      } catch (e: any) {
        result = { status: 'failed', error: e?.message || 'Upload failed' };
      }
      running.current = false;
      if (alive.current) patch(next.id, result);
    })();
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const photos = items.filter(i => i.kind === 'photo').length;
  const videos = items.filter(i => i.kind === 'video').length;

  function add(kind: Item['kind'], e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    const problems: string[] = [];
    const ok = files.filter(f => {
      if (kind === 'photo' && !f.type.startsWith('image/')) {
        problems.push(`${f.name} is not a photo`);
        return false;
      }
      if (kind === 'video' && !REVIEW_VIDEO_TYPES.includes(f.type)) {
        problems.push(`${f.name}: please pick an MP4, MOV or WebM video`);
        return false;
      }
      if (kind === 'video' && f.size > MAX_REVIEW_VIDEO_MB * 1024 * 1024) {
        problems.push(`${f.name} is ${Math.round(f.size / 1048576)} MB. The limit is ${MAX_REVIEW_VIDEO_MB} MB, so please trim it`);
        return false;
      }
      return true;
    });
    const room = kind === 'photo' ? MAX_REVIEW_PHOTOS - photos : MAX_REVIEW_VIDEOS - videos;
    if (ok.length > room) {
      problems.push(kind === 'photo' ? `You can add up to ${MAX_REVIEW_PHOTOS} photos` : `You can add up to ${MAX_REVIEW_VIDEOS} videos`);
    }
    setNotice(problems.join('. '));
    const added = ok.slice(0, Math.max(0, room)).map((file): Item => {
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      return { id: nextId.current++, kind, file, preview, status: 'waiting', progress: 0 };
    });
    if (added.length) setItems(prev => [...prev, ...added]);
  }

  const look = 'items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-800 cursor-pointer hover:border-orange-400 hover:bg-orange-50 transition focus-within:ring-2 focus-within:ring-orange-400';
  const button = `relative inline-flex ${look}`;
  // Camera shortcuts only make sense on phones and tablets.
  const cameraButton = `relative hidden [@media(pointer:coarse)]:inline-flex ${look}`;

  return (
    <div className={disabled ? 'opacity-60 pointer-events-none' : ''}>
      <p className="text-sm font-semibold text-gray-800">Add photos and videos <span className="font-normal text-gray-500">(optional)</span></p>
      <p className="text-xs text-gray-500 mt-0.5 mb-3">Show others what it was really like. They appear publicly with your review.</p>

      <div className="flex flex-wrap gap-2">
        {photos < MAX_REVIEW_PHOTOS && (
          <>
            <label className={button}>📷 Add photos
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={e => add('photo', e)} />
            </label>
            <label className={cameraButton}>Take a photo
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => add('photo', e)} />
            </label>
          </>
        )}
        {videos < MAX_REVIEW_VIDEOS && (
          <>
            <label className={button}>🎬 Add video
              <input type="file" accept={REVIEW_VIDEO_TYPES.join(',')} multiple className="sr-only" onChange={e => add('video', e)} />
            </label>
            <label className={cameraButton}>Record a video
              <input type="file" accept="video/*" capture="environment" className="sr-only" onChange={e => add('video', e)} />
            </label>
          </>
        )}
      </div>

      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
          {items.map(i => (
            <li key={i.id} className="relative aspect-square rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
              {i.kind === 'photo'
                ? <img src={i.preview} alt="Your photo" className="w-full h-full object-cover" />
                : <video src={`${i.preview}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover bg-black" />}
              {i.kind === 'video' && i.status === 'done' && (
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">▶ Video</span>
              )}
              {(i.status === 'waiting' || i.status === 'uploading') && (
                <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center px-3 text-white text-xs font-semibold">
                  {i.status === 'waiting' ? 'Waiting' : `${i.progress}%`}
                  <span className="mt-1.5 block w-full h-1 rounded-full bg-white/30 overflow-hidden">
                    <span className="block h-full bg-orange-400 transition-all" style={{ width: `${i.progress}%` }} />
                  </span>
                </div>
              )}
              {i.status === 'failed' && (
                <div className="absolute inset-0 bg-red-900/80 flex flex-col items-center justify-center gap-1 p-2 text-center text-white">
                  <span className="text-[10px] leading-tight">{i.error}</span>
                  <button type="button" onClick={() => patch(i.id, { status: 'waiting', error: undefined })}
                    className="text-xs font-semibold underline">Try again</button>
                </div>
              )}
              {i.status !== 'uploading' && (
                <button type="button" aria-label={`Remove ${i.kind}`} onClick={() => setItems(prev => prev.filter(x => x.id !== i.id))}
                  className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white text-xs hover:bg-red-600">✕</button>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-gray-500 mt-2">
        {photos}/{MAX_REVIEW_PHOTOS} photos · {videos}/{MAX_REVIEW_VIDEOS} videos (up to {MAX_REVIEW_VIDEO_MB} MB each)
      </p>
      {notice && <p role="alert" className="text-xs text-red-600 mt-1">{notice}</p>}
    </div>
  );
}
