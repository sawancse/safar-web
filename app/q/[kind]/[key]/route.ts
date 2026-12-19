// "Scan to book" QR stands: bhramankaro.com/q/{s|l}/{key}
//   s = service vendor or venue (key = vendor slug)
//   l = stay listing: hotel, home, PG (key = listing id)
// Records the scan (services-service /qr/scan), then redirects to the booking page with ?src=qr.
// Never fails for the customer: if counting or the lookup fails, it still redirects.
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';

export const dynamic = 'force-dynamic';

const API = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,119}$/;

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>(r => setTimeout(() => r(null), ms))]).catch(() => null);
}

function origin(req: NextRequest): string {
  // Behind the Cloudflare tunnel the Host header is the public domain.
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'bhramankaro.com';
  const proto = req.headers.get('x-forwarded-proto')
    || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; key: string }> }) {
  const params = await ctx.params;
  const kind = (params.kind || '').toLowerCase();
  const key = params.key || '';
  const base = origin(req);
  if ((kind !== 's' && kind !== 'l') || !KEY_RE.test(key)) {
    return NextResponse.redirect(`${base}/services`, 302);
  }

  // Count unique people per day without storing IP or user agent.
  const ip = (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ua = req.headers.get('user-agent') || '';
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash('sha256').update(`${ip}|${ua}|${day}`).digest('hex');

  const scan = withTimeout(fetch(`${API}/api/v1/services/qr/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, key, visitor }),
    cache: 'no-store',
  }), 1500);

  let path: string;
  if (kind === 'l') {
    path = `/listings/${key}`;
  } else {
    // Venues have their own page; every other vendor type uses the storefront.
    const res = await withTimeout(fetch(`${API}/api/v1/services/listings/by-slug/${key}`, { cache: 'no-store' }), 2000);
    let type: string | null = null;
    if (res && res.ok) {
      try { type = (await res.json())?.serviceType ?? null; } catch { /* storefront */ }
    }
    path = type === 'VENUE' ? `/services/venues/${key}` : `/services/storefront/${key}`;
  }
  await scan;
  return NextResponse.redirect(`${base}${path}?src=qr`, 302);
}
