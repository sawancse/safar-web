'use client';

import ServiceSearchBar from './ServiceSearchBar';
import { CATEGORY_BY_TYPE } from '@/lib/service-search';
import CategoryRating from '@/components/reviews/CategoryRating';

/**
 * "Find cake designers near you" band for a category landing page: a where-only search
 * bar that opens /services/search with the category pre-selected.
 */
export default function NearYouStrip({ type, title }: { type: string; title?: string }) {
  const cat = CATEGORY_BY_TYPE[type];
  return (
    <section className="bg-slate-50 border-y border-slate-200">
      <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8 flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
        <div className="md:w-72 shrink-0">
          <p className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            {title ?? `Find ${cat?.plural ?? 'partners'} near you`}
          </p>
          <p className="text-sm text-slate-500">Enter your city or pincode, or use your location.</p>
          <div className="mt-1.5"><CategoryRating type={type} /></div>
        </div>
        <div className="flex-1">
          <ServiceSearchBar size="compact" type={type} hideWhat />
        </div>
      </div>
    </section>
  );
}
