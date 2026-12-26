import Link from 'next/link';
import CategoryRating from '@/components/reviews/CategoryRating';
import { SERVICE_GROUPS, ServiceItem } from '@/lib/service-groups';

function Card({ item }: { item: ServiceItem }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden hover:shadow-lg transition-shadow">
      <Link href={item.href} className="block group">
        <div className="h-28 relative overflow-hidden bg-gradient-to-br from-orange-50 to-amber-100 flex items-center justify-center">
          <span className="text-4xl select-none">{item.emoji}</span>
          {item.img && (
            <img
              src={item.img}
              alt=""
              loading="lazy"
              onError={e => { e.currentTarget.style.display = 'none'; }}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          )}
        </div>
        <div className="p-3 pb-2">
          <h3 className="font-semibold text-gray-900 text-sm group-hover:text-orange-600 transition-colors">{item.label}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{item.note}</p>
          {item.type && <div className="mt-1"><CategoryRating type={item.type} compact /></div>}
        </div>
      </Link>
      {item.subs && (
        <div className="px-3 pb-3 flex flex-wrap gap-1.5">
          {item.subs.map(s => (
            <Link key={s.href} href={s.href} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-orange-400 hover:text-orange-600 transition">
              {s.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Every service, grouped, with a jump bar that stays on screen while scrolling. */
export default function ServiceGroups() {
  return (
    <div>
      <nav aria-label="Service groups" className="sticky top-16 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {SERVICE_GROUPS.map(g => (
            <a key={g.id} href={`#${g.id}`} className="shrink-0 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm text-slate-700 hover:border-orange-500 hover:text-orange-600 transition">
              {g.emoji} {g.label}
            </a>
          ))}
        </div>
      </nav>
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-10">
        {SERVICE_GROUPS.map(g => {
          const extra = g.items.filter(i => i.onRequest);
          return (
            <section key={g.id} id={g.id} className="scroll-mt-36">
              <h2 className="text-xl md:text-2xl font-bold text-slate-900 mb-4">{g.label}</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 items-start">
                {g.items.filter(i => !i.onRequest).map(i => <Card key={i.href} item={i} />)}
              </div>
              {extra.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-500">On request:</span>
                  {extra.map(i => (
                    <Link key={i.href} href={i.href} className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:border-orange-400 hover:text-orange-600 transition">
                      {i.emoji} {i.label}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        <p className="text-sm text-slate-600">
          Offer one of these services? <Link href="/become-a-partner" className="font-semibold text-orange-600 hover:text-orange-700">Join as a partner →</Link>
        </p>
      </div>
    </div>
  );
}
