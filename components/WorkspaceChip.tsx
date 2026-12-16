'use client';

// Home page strip for vendors and hosts who browse back to the home page:
// keeps their dashboard (and whatever is waiting there) one tap away. Renders nothing for guests.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWorkspaces } from '@/lib/workspaces';

export default function WorkspaceChip() {
  const ws = useWorkspaces();
  const [name, setName] = useState('');
  useEffect(() => { setName((localStorage.getItem('user_name') || '').split(' ')[0]); }, []);

  if (!ws.loaded || (!ws.isVendor && !ws.isHost)) return null;

  const chips = [
    ws.isVendor && {
      href: '/vendor/dashboard', icon: '🤝', label: 'Vendor dashboard',
      note: ws.vendorPending > 0 ? `${ws.vendorPending} new request${ws.vendorPending === 1 ? '' : 's'}` : null,
    },
    ws.isHost && {
      href: '/host', icon: '🏠', label: 'Host dashboard',
      note: ws.hostCheckins > 0 ? `${ws.hostCheckins} check-in${ws.hostCheckins === 1 ? '' : 's'} this week` : null,
    },
  ].filter(Boolean) as { href: string; icon: string; label: string; note: string | null }[];

  return (
    <div className="flex flex-wrap items-center gap-2 mb-5">
      <span className="text-white/80 text-sm mr-1">👋 Welcome back{name ? `, ${name}` : ''}</span>
      {chips.map(c => (
        <Link key={c.href} href={c.href} prefetch={false}
          className="group inline-flex items-center gap-2 rounded-full bg-white/95 hover:bg-white pl-3 pr-2 py-1.5 shadow-sm hover:shadow-md transition text-sm">
          <span>{c.icon}</span>
          <span className="font-semibold text-[#003B95]">{c.label}</span>
          {c.note && (
            <span className="rounded-full bg-orange-500 text-white text-xs font-bold px-2 py-0.5">{c.note}</span>
          )}
          <span className="text-[#003B95]/60 group-hover:translate-x-0.5 transition-transform">→</span>
        </Link>
      ))}
    </div>
  );
}
