'use client';

import { useEffect, useState } from 'react';
import { api, type EmailStatus } from '@/lib/api';
import ConfirmEmailForm from '@/components/ConfirmEmailForm';

/** Booking requests go out by email, so tell the vendor when theirs is unconfirmed or bouncing. */
export default function VendorEmailCard() {
  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('access_token')) return;
    api.getMyEmailStatus().then(setStatus).catch(() => { /* the dashboard works without it */ });
  }, []);

  if (done) {
    return (
      <p role="status" className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
        ✓ Email confirmed. We&apos;ll send booking requests to <strong className="break-all">{status?.email}</strong>.
      </p>
    );
  }
  if (!status || (status.verified && !status.notWorking)) return null;

  const bad = status.notWorking;
  return (
    <section aria-label="Your email" className={`mb-6 rounded-xl border p-4 ${bad ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex-1 basis-60">
          <p className={`text-sm font-semibold ${bad ? 'text-red-800' : 'text-amber-900'}`}>
            {bad ? "Your email isn't working" : status.email ? 'Confirm your email' : 'Add your email'}
          </p>
          <p className={`text-xs mt-1 ${bad ? 'text-red-700' : 'text-amber-800'}`}>
            {bad
              ? <>Our emails to <strong className="break-all">{status.email}</strong> are coming back, so you could miss booking requests. Please add an email that works.</>
              : status.email
                ? <>We send booking requests to <strong className="break-all">{status.email}</strong>. Confirm it so you don&apos;t miss one.</>
                : <>We send booking requests by email. Add yours so you don&apos;t miss one.</>}
          </p>
          <p lang="hi" className={`text-xs mt-1 ${bad ? 'text-red-700' : 'text-amber-800'}`}>
            {bad ? 'आपका ईमेल काम नहीं कर रहा। सही ईमेल डालें, ताकि कोई बुकिंग न छूटे।' : 'अपना ईमेल कन्फ़र्म करें, ताकि कोई बुकिंग न छूटे।'}
          </p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)}
            className={`shrink-0 px-4 py-2 rounded-xl text-white text-sm font-semibold ${bad ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-700 hover:bg-orange-800'}`}>
            {bad ? 'Fix email' : status.email ? 'Confirm email' : 'Add email'}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-4">
          <ConfirmEmailForm initialEmail={bad ? '' : status.email ?? ''} onCancel={() => setOpen(false)}
            onDone={(s) => { setStatus(s); setDone(true); }} />
        </div>
      )}
    </section>
  );
}
