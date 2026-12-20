'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type StayPrice = {
  basePricePaise: number;
  basePaise: number;   // the nights at the plain price, one room
  totalPaise: number;  // the same nights after the host's pricing rules, one room
  nights: { date: string; pricePaise: number; ruleName: string | null }[];
};
export type StayPrices = { listing: StayPrice; roomTypes: Record<string, StayPrice> };

/**
 * Prices for the chosen dates after the host's pricing rules. booking-service charges from the
 * same endpoint. Null until loaded, or when the dates aren't complete.
 */
export function useStayPrices(listingId: string | undefined, checkIn: string, checkOut: string, enabled: boolean): StayPrices | null {
  const key = enabled && listingId && checkIn && checkOut && checkOut > checkIn ? `${listingId}|${checkIn}|${checkOut}` : '';
  const [loaded, setLoaded] = useState<{ key: string; prices: StayPrices } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const [id, from, to] = key.split('|');
    api.getStayPrices(id, from, to)
      .then(prices => { if (!cancelled) setLoaded({ key, prices }); })
      .catch(() => { /* show the plain price; the server still confirms the final amount */ });
    return () => { cancelled = true; };
  }, [key]);

  return loaded && loaded.key === key ? loaded.prices : null;
}

/** How much the rules change one room's price for the stay (negative = cheaper). */
export function ruleAdjustment(prices: StayPrices | null, roomTypeId?: string | null): number {
  const p = roomTypeId ? prices?.roomTypes[roomTypeId] : prices?.listing;
  return p ? p.totalPaise - p.basePaise : 0;
}

/** The day after an ISO date, for single-day (hourly) bookings. */
export function nextDay(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
