'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { FixedPrices } from '@/lib/fixed-prices';

/** Current prices of the fixed-price pages; empty (= standard prices) until loaded. */
export function useFixedPrices(): FixedPrices {
  const [prices, setPrices] = useState<FixedPrices>({});
  useEffect(() => {
    let cancelled = false;
    api.getFixedPrices().then(p => { if (!cancelled) setPrices(p); }).catch(() => { /* standard prices */ });
    return () => { cancelled = true; };
  }, []);
  return prices;
}
