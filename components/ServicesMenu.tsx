import Link from 'next/link';
import { MORE_LINKS, SERVICE_GROUPS, ServiceItem } from '@/lib/service-groups';

const MENU: { id: string; label: string; emoji: string; items: ServiceItem[] }[] = [
  ...SERVICE_GROUPS,
  { id: 'more', label: 'More from BhramanKaro', emoji: '✨', items: MORE_LINKS },
];

/** Desktop: "Services" link with a wide panel, one block per group. */
export function ServicesMenuDesktop() {
  return (
    <div className="group">
      <Link href="/services" className="hover:text-white transition flex items-center gap-1 py-5 -my-5">
        Services <span className="text-[10px]">▼</span>
      </Link>
      <div className="fixed left-0 right-0 top-16 px-4 opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all z-50 pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-5xl max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white rounded-2xl shadow-xl border border-gray-100 p-6 columns-3 lg:columns-4 gap-6">
          {MENU.map(g => (
            <div key={g.id} className="break-inside-avoid mb-5">
              <p className="text-xs font-bold text-gray-900 mb-1.5">{g.emoji} {g.label}</p>
              {g.items.map(i => (
                <Link key={i.href} href={i.href} className="block py-1 text-sm font-normal text-gray-600 hover:text-orange-600 transition">
                  {i.label}
                </Link>
              ))}
            </div>
          ))}
          <Link href="/services" className="block text-sm font-semibold text-orange-600 hover:text-orange-700">See all services →</Link>
        </div>
      </div>
    </div>
  );
}

/** Phone: one row per group that opens to show its services. */
export function ServicesMenuMobile({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div>
      <Link href="/services" className="flex items-center justify-between py-1" onClick={onNavigate}>
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Services</span>
        <span className="text-xs text-orange-600 font-semibold">View all →</span>
      </Link>
      {MENU.map(g => (
        <details key={g.id} className="group/svc border-b border-gray-100 last:border-0">
          <summary className="flex items-center gap-3 py-2.5 text-gray-700 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <span className="w-5 text-center">{g.emoji}</span>
            <span className="flex-1">{g.label}</span>
            <span className="text-[10px] text-gray-400 transition-transform group-open/svc:rotate-180">▼</span>
          </summary>
          <div className="pl-8 pb-2">
            {g.items.map(i => (
              <Link key={i.href} href={i.href} onClick={onNavigate} className="block py-2 font-normal text-gray-600 hover:text-orange-500">
                {i.label}
              </Link>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
