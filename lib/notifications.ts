import type { AppNotification } from './api';

/** Where tapping a notification should take the user. */
export function notificationHref(n: AppNotification): string {
  const id = n.referenceId || '';
  switch (n.referenceType) {
    case 'CONVERSATION':
      return id ? `/messages?conversation=${id}` : '/messages';
    case 'EVENT_BOOKING':
      // Vendor-side notices go to the vendor dashboard, customer-side to the booking page.
      if (n.type.startsWith('STOREFRONT_BOOKING_')) return '/vendor/dashboard';
      return id ? `/cooks/my-bookings/${id}` : '/cooks/my-bookings';
    case 'CHEF_BOOKING':
      return '/cooks/my-bookings';
    case 'VENDOR_BOOKING':   // a job for this vendor or cook
      return '/vendor/dashboard?tab=bookings';
    case 'BOOKING':
    case 'PAYMENT':
      return '/dashboard';
    case 'TENANCY':
    case 'TENANCY_INVOICE':
      return '/pg-dashboard';
    case 'INSURANCE_POLICY':
      return '/services/insurance';
    default:
      return '/notifications';
  }
}

export function notificationIcon(n: AppNotification): string {
  switch (n.referenceType) {
    case 'CONVERSATION': return '💬';
    case 'PAYMENT': return '💳';
    case 'TENANCY':
    case 'TENANCY_INVOICE': return '🏠';
    case 'INSURANCE_POLICY': return '🛡️';
    case 'EVENT_BOOKING':
    case 'VENDOR_BOOKING':
    case 'CHEF_BOOKING': return '🎉';
    default: return '🔔';
  }
}

export function notificationTimeAgo(iso?: string): string {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
