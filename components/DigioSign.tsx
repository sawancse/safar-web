'use client';

import Script from 'next/script';
import { useCallback, useRef } from 'react';

const IS_PROD = process.env.NEXT_PUBLIC_DIGIO_ENV === 'production';
const SDK_URL = `${IS_PROD ? 'https://app.digio.in' : 'https://ext.digio.in'}/sdk/v11/digio.js`;

/**
 * Digio JS SDK (v11) wrapper. Render `scriptTag` once on the page, then call
 * `start(documentId, identifier)` — identifier must equal the signer email/phone
 * the envelope was created with. `onDone` fires when the popup closes; the webhook
 * remains the source of truth, so callers should re-fetch agreement status.
 */
export function useDigioSign(onDone: (ok: boolean, message?: string) => void) {
  const instance = useRef<any>(null);

  const start = useCallback((documentId: string, identifier: string) => {
    const Digio = (window as any).Digio;
    if (!Digio) return onDone(false, 'Signing module is still loading — try again in a moment.');
    try {
      instance.current = new Digio({
        environment: IS_PROD ? 'production' : 'sandbox',
        theme: { primaryColor: '#E8590C', secondaryColor: '#000000' },
        callback: (r: any) => {
          if (r && Object.prototype.hasOwnProperty.call(r, 'error_code')) {
            onDone(false, r.message || 'Signing was not completed');
          } else {
            onDone(true);
          }
        },
      });
      instance.current.init();
      instance.current.submit(documentId, identifier);
    } catch (e: any) {
      onDone(false, e?.message || 'Could not start signing');
    }
  }, [onDone]);

  const cancel = useCallback(() => instance.current?.cancel?.(), []);

  const scriptTag = <Script src={SDK_URL} strategy="lazyOnload" />;
  return { start, cancel, scriptTag };
}
