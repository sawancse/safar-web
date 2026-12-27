'use client';

import { useState } from 'react';
import { api, type EmailStatus } from '@/lib/api';

/** Enter an email, get a code there, type it back. Saves the email only once the code is right. */
export default function ConfirmEmailForm({ initialEmail = '', onDone, onCancel }: {
  initialEmail?: string;
  onDone: (status: EmailStatus) => void;
  onCancel?: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const address = email.trim().toLowerCase();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e: any) {
      setError(e?.status === 401 ? 'Please sign in again, then try once more.' : e?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const send = () => run(async () => {
    await api.sendEmailConfirmCode(address);
    setCode('');
    setSentTo(address);
  });
  const confirm = () => run(async () => onDone(await api.confirmMyEmail(sentTo, code)));

  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2.5 text-base bg-white text-gray-900 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500';
  const primary = 'bg-orange-600 text-white text-sm font-semibold px-5 py-2.5 rounded-lg hover:bg-orange-700 transition disabled:opacity-50';
  const link = 'text-sm text-gray-700 underline px-2 py-2.5 disabled:opacity-50';

  return (
    <form
      noValidate
      className="space-y-3 max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (sentTo) { if (code.length === 6) confirm(); } else if (validEmail) send();
      }}
    >
      {!sentTo ? (
        <>
          <label className="block text-sm font-medium text-gray-800">
            Your email address
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className={`${input} mt-1`} placeholder="you@example.com" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !validEmail} className={primary}>{busy ? 'Sending…' : 'Send code'}</button>
            {onCancel && <button type="button" onClick={onCancel} className={link}>Cancel</button>}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-800">
            We sent a 6-digit code to <strong className="break-all">{sentTo}</strong>. Check your spam folder too.
            If it doesn&apos;t arrive, the address may be wrong.
          </p>
          <label className="block text-sm font-medium text-gray-800">
            6-digit code
            <input inputMode="numeric" autoComplete="one-time-code" autoFocus value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={`${input} mt-1 tracking-widest`} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || code.length !== 6} className={primary}>{busy ? 'Please wait…' : 'Confirm email'}</button>
            <button type="button" disabled={busy} onClick={send} className={link}>Send a new code</button>
            <button type="button" disabled={busy} onClick={() => { setSentTo(''); setError(''); }} className={link}>Change email</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
