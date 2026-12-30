'use client';

// Which dashboards ("workspaces") the logged-in person has, and what's waiting in each.
// Vendors aren't a role (most have GUEST), so this checks what they own.
// Shared by the navbar menus and the home-page chip; cached per user for 2 minutes in sessionStorage.
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type Workspaces = {
  isVendor: boolean;
  isHost: boolean;
  /** Vendor: booking requests + assigned bookings waiting for accept / decline. */
  vendorPending: number;
  /** Host: confirmed check-ins in the next 7 days. */
  hostCheckins: number;
};

const EMPTY: Workspaces = { isVendor: false, isHost: false, vendorPending: 0, hostCheckins: 0 };
const KEY = 'bk_workspaces';
const TTL_MS = 2 * 60 * 1000;

const len = (x: unknown) => (Array.isArray(x) ? x.length : 0);

async function load(token: string, role: string): Promise<Workspaces> {
  const [services, stays] = await Promise.all([
    api.getMyServiceListings(token).then(len).catch(() => 0),
    role === 'HOST' || role === 'BOTH' || role === 'ADMIN' ? api.getMyListings(token).then(len).catch(() => 0) : Promise.resolve(0),
  ]);
  // Cooks from before the shared sign-up have a cook page but no listing
  const isVendor = services > 0 || await api.getMyChefProfile(token).then(c => !!c?.id).catch(() => false);
  const isHost = stays > 0 || role === 'HOST';

  let vendorPending = 0;
  if (isVendor) {
    const [bookings, assignments] = await Promise.all([
      api.getMyVendorBookings(token).catch(() => []),
      api.getVendorAssignments(token).catch(() => []),
    ]);
    vendorPending = (bookings || []).filter((b: any) => b?.status === 'INQUIRY').length
      + (assignments || []).filter((a: any) => a?.status === 'ASSIGNED').length;
  }

  let hostCheckins = 0;
  if (isHost) {
    const now = Date.now(), week = now + 7 * 24 * 60 * 60 * 1000;
    const bookings = await api.getHostBookings(token).catch(() => []);
    hostCheckins = (bookings || []).filter((b: any) => {
      const t = b?.checkIn ? new Date(b.checkIn).getTime() : NaN;
      return b?.status === 'CONFIRMED' && t >= now - 12 * 60 * 60 * 1000 && t <= week;
    }).length;
  }
  return { isVendor, isHost, vendorPending, hostCheckins };
}

/** {@code refreshKey}: pass the pathname so a long-lived navbar re-checks (from cache) on each page change. */
export function useWorkspaces(refreshKey?: string): Workspaces & { loaded: boolean } {
  const [ws, setWs] = useState<Workspaces>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    const userId = localStorage.getItem('user_id') || '';
    if (!token) { setWs(EMPTY); setLoaded(true); return; }
    try {
      const cached = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (cached && cached.userId === userId) {
        setWs(cached.data);
        setLoaded(true);
        if (Date.now() - cached.at < TTL_MS) return;
      }
    } catch { /* ignore a bad cache */ }

    let alive = true;
    load(token, localStorage.getItem('user_role') || '')
      .then(data => {
        if (!alive) return;
        setWs(data);
        setLoaded(true);
        try { sessionStorage.setItem(KEY, JSON.stringify({ userId, at: Date.now(), data })); } catch { /* full */ }
      })
      .catch(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [refreshKey]);

  return { ...ws, loaded };
}
