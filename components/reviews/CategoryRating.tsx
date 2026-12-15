'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Stars } from './Stars';

export type TypeRating = { serviceType: string; avgRating: number | null; reviewCount: number; vendorCount: number };

let cache: Promise<Record<string, TypeRating>> | null = null;

/** Average stars per service type, fetched once per page load and shared by every badge. */
export function useTypeRatings(): Record<string, TypeRating> | null {
  const [data, setData] = useState<Record<string, TypeRating> | null>(null);
  useEffect(() => {
    if (!cache) {
      cache = api.getServiceRatingsByType()
        .then(list => Object.fromEntries((list ?? []).map(r => [r.serviceType, r])))
        .catch(() => { cache = null; return {}; });
    }
    let alive = true;
    cache.then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, []);
  return data;
}

/**
 * "4.7 ★★★★★ · 23 reviews · 5 verified pros" for a service type. Renders nothing until loaded,
 * and only the partner count when there are no reviews yet.
 */
export default function CategoryRating({ type, tone = 'dark', compact = false }: {
  type: string; tone?: 'dark' | 'light'; compact?: boolean;
}) {
  const all = useTypeRatings();
  const r = all?.[type];
  if (!r || r.vendorCount === 0) return null;
  const muted = tone === 'light' ? 'text-white/80' : 'text-slate-500';
  const strong = tone === 'light' ? 'text-white' : 'text-slate-900';
  const pros = `${r.vendorCount} verified pro${r.vendorCount === 1 ? '' : 's'}`;
  if (!r.avgRating || r.reviewCount === 0) {
    return <span className={`text-xs ${muted}`}>{pros}</span>;
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${muted}`}>
      <span className={`font-bold ${strong}`}>{Number(r.avgRating).toFixed(1)}</span>
      <Stars value={Number(r.avgRating)} size="xs" />
      <span>({r.reviewCount}{compact ? '' : ` review${r.reviewCount === 1 ? '' : 's'}`})</span>
      {!compact && <span>· {pros}</span>}
    </span>
  );
}
