'use client';

import { usePathname } from 'next/navigation';
import EnquiryForm from '@/components/EnquiryForm';
import { MORE_LINKS, SERVICE_GROUPS } from '@/lib/service-groups';

/** What the form's "What do you need?" should say, for services without a vendor type in SERVICE_GROUPS. The rest are OTHER. */
const NEED: Record<string, string> = {
  '/cooks': 'COOK', '/services/photographer': 'PHOTOGRAPHER', '/services/videographer': 'PHOTOGRAPHER', '/services/dj': 'DJ', '/medical': 'STAY',
};
/** /services/appliances has its own form in the page. Insurance is sold by licensed partners, not by our team; Aashray is charity stays; /projects forwards to the builder page. */
const SKIP = ['/services/appliances', '/services/insurance', '/aashray', '/projects'];

/** The call-back form at the end of every service page, with that service already chosen. A new service in lib/service-groups gets it too. */
export default function ServiceEnquiry() {
  const path = usePathname() ?? '';
  const service = [...SERVICE_GROUPS.flatMap(g => g.items), ...MORE_LINKS].find(i => i.href === path
    || (i.href === '/services/pandit' && path.startsWith('/services/pandit/') && !path.startsWith('/services/pandit/order')));
  if (!service || SKIP.includes(service.href)) return null;
  return (
    <div className="max-w-3xl mx-auto px-4 pt-14">
      <EnquiryForm key={path} need={service.type ?? NEED[service.href] ?? 'OTHER'} title={`${service.label}: send an enquiry`}
        intro="Not sure what to book, or need a price? Tell us what you need and our team will call you. Asking is free."
        note={`Service: ${service.label}`} />
    </div>
  );
}
