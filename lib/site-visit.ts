// Carpenters and interior designers (services-service V44) price work only after a
// site visit: the customer sends a free request, the vendor schedules a visit and
// measures, then sends the final quote; the customer pays the advance after that.

export const SITE_VISIT_TYPES = new Set(['CARPENTER', 'INTERIOR_DESIGNER']);

export function isSiteVisitType(serviceType?: string | null): boolean {
  return !!serviceType && SITE_VISIT_TYPES.has(serviceType);
}

export const PROPERTY_TYPES: { value: string; label: string }[] = [
  { value: 'APARTMENT',         label: 'Apartment / flat' },
  { value: 'INDEPENDENT_HOUSE', label: 'Independent house' },
  { value: 'VILLA',             label: 'Villa' },
  { value: 'OFFICE',            label: 'Office' },
  { value: 'SHOP',              label: 'Shop' },
  { value: 'OTHER',             label: 'Other' },
];

/** "What needs doing" chips, per type. Values are sent as-is (max 40 chars each). */
export const WORK_CHIPS: Record<string, string[]> = {
  CARPENTER: ['Wardrobe', 'Modular kitchen', 'Bed', 'TV unit', 'Shelves / storage', 'Doors / windows',
    'Partition', 'False ceiling', 'Polishing', 'Assembly', 'Repair'],
  INTERIOR_DESIGNER: ['Full home', 'Modular kitchen', 'Wardrobes', 'Living room', 'Bedroom', 'Kids room',
    'False ceiling & lighting', 'Office', 'Renovation', 'Design consultation'],
};

/** "Sat 20 Dec" from "2026-12-20" (no timezone shift). */
export function visitDateLabel(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Reads md.siteVisit / md.workStartDate from a booking's menuDescription JSON. */
export function siteVisitOf(menuDescription?: string | null):
    { date?: string; time?: string; note?: string; workStartDate?: string; job?: any } {
  if (!menuDescription) return {};
  try {
    const md = JSON.parse(menuDescription);
    return {
      date: md?.siteVisit?.date,
      time: md?.siteVisit?.time,
      note: md?.siteVisit?.note,
      workStartDate: md?.workStartDate,
      job: md?.job,
    };
  } catch {
    return {};
  }
}
