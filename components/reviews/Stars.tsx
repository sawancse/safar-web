'use client';

import { useState } from 'react';

const STAR_PATH = 'M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.75 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.17 0l-2.8 2.03c-.78.57-1.83-.2-1.53-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z';

/** Read-only stars with partial fill (4.3 → four full stars and a 30% star). */
export function Stars({ value, size = 'sm' }: { value: number; size?: 'xs' | 'sm' | 'md' | 'lg' }) {
  const px = { xs: 'w-3 h-3', sm: 'w-4 h-4', md: 'w-5 h-5', lg: 'w-7 h-7' }[size];
  const v = Math.max(0, Math.min(5, Number(value) || 0));
  return (
    <span className="inline-flex items-center" role="img" aria-label={`${v.toFixed(1)} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map(i => {
        const fill = Math.max(0, Math.min(1, v - i));
        return (
          <span key={i} className={`relative inline-block ${px}`}>
            <svg className={`absolute inset-0 ${px} text-slate-300`} viewBox="0 0 20 20" fill="currentColor"><path d={STAR_PATH} /></svg>
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <svg className={`${px} text-amber-500`} viewBox="0 0 20 20" fill="currentColor"><path d={STAR_PATH} /></svg>
            </span>
          </span>
        );
      })}
    </span>
  );
}

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Tap-to-rate stars (1-5) with a word label. */
export function StarInput({ value, onChange, size = 'lg', label, showWord = true }: {
  value: number; onChange: (v: number) => void; size?: 'md' | 'lg'; label?: string; showWord?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const px = size === 'lg' ? 'w-9 h-9' : 'w-6 h-6';
  return (
    <div className="flex items-center gap-3">
      {label && <span className="w-28 shrink-0 text-sm text-slate-700">{label}</span>}
      <div className="flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label={label ?? 'Rating'}>
        {[1, 2, 3, 4, 5].map(s => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={value === s}
            aria-label={`${s} star${s > 1 ? 's' : ''}`}
            onMouseEnter={() => setHover(s)}
            onClick={() => onChange(value === s && label ? 0 : s)}
            className="transition-transform hover:scale-110"
          >
            <svg className={`${px} ${s <= shown ? 'text-amber-500' : 'text-slate-300'}`} viewBox="0 0 20 20" fill="currentColor"><path d={STAR_PATH} /></svg>
          </button>
        ))}
      </div>
      {showWord && shown > 0 && <span className="text-sm font-semibold text-slate-700">{WORDS[shown]}</span>}
    </div>
  );
}
