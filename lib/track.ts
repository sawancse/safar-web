/**
 * What visitors do, sent to Google Analytics. Never pass a name, phone, email or message here.
 *   generate_lead    asked for a call back            booking_request  sent a booking request
 *   purchase         paid online                      contact_click    tapped a WhatsApp, phone or email link
 *   chat_open / chat_message                          the chat helper
 */
export type Campaign = { utmSource?: string; utmMedium?: string; utmCampaign?: string };

const KEY = 'bk_campaign';

export function track(event: string, params: Record<string, string | number | undefined> = {}) {
  if (typeof window === 'undefined') return;
  try { (window as any).gtag?.('event', event, params); } catch { /* blocked: never break the page */ }
}

/** Passes a result through and counts it, for use after an API call: `apiFetch(...).then(counted('purchase'))`. */
export const counted = (event: string, params: Record<string, string | number | undefined> = {}) => <T,>(result: T): T => {
  track(event, params);
  return result;
};

/** Remembers the ad or link that brought the visitor (?utm_source=...), for this tab. */
export function rememberCampaign() {
  try {
    const q = new URLSearchParams(window.location.search);
    if (!q.get('utm_source')) return;
    sessionStorage.setItem(KEY, JSON.stringify({
      utmSource: q.get('utm_source') ?? undefined, utmMedium: q.get('utm_medium') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined,
    }));
  } catch { /* storage blocked */ }
}

export function campaign(): Campaign {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; }
}
