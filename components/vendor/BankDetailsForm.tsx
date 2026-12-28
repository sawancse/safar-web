'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { PrivateLink } from '@/components/PrivateMedia';

export type BankAccountView = {
  method?: 'BANK' | 'UPI';
  upiIdMasked?: string;
  accountHolderName: string;
  accountNumberMasked?: string;
  ifsc?: string;
  bankName?: string;
  branch?: string;
  proofUrl: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
};

const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const UPI_RE = /^[a-z0-9._-]{2,100}@[a-z][a-z0-9]{1,49}$/;

const STATUS_UI: Record<BankAccountView['status'], { label: string; cls: string }> = {
  PENDING:  { label: '⏳ Waiting for BhramanKaro to verify', cls: 'bg-amber-50 border-amber-200 text-amber-800' },
  VERIFIED: { label: '✓ Verified — payouts go here', cls: 'bg-green-50 border-green-200 text-green-800' },
  REJECTED: { label: '✗ Rejected — please correct and save again', cls: 'bg-red-50 border-red-200 text-red-700' },
};

/**
 * Where a vendor is paid. Bank account: holder name, account number (typed
 * twice), IFSC (bank + branch auto-filled) and a cancelled cheque / passbook
 * photo. Or UPI (PhonePe, Google Pay, Paytm...): name, UPI ID and a screenshot.
 * Saving sends it to admin for verification. Only masked details are shown back.
 */
export default function BankDetailsForm({ onSaved, compact = false }: {
  onSaved?: (v: BankAccountView) => void;
  compact?: boolean;
}) {
  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  const [current, setCurrent] = useState<BankAccountView | null>(null);
  const [editing, setEditing] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [method, setMethod] = useState<'BANK' | 'UPI'>('BANK');
  const [upiId, setUpiId] = useState('');
  const [holder, setHolder] = useState('');
  const [number, setNumber] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [bankName, setBankName] = useState('');
  const [branch, setBranch] = useState('');
  const [ifscLookup, setIfscLookup] = useState<'idle' | 'checking' | 'ok' | 'notfound'>('idle');
  const [proofUrl, setProofUrl] = useState('');

  useEffect(() => {
    api.getMyBankAccount(token())
      .then((v: BankAccountView | undefined) => {
        if (v) {
          setCurrent(v);
          setEditing(v.status === 'REJECTED');
          setMethod(v.method ?? 'BANK');
          setHolder(v.accountHolderName); setIfsc(v.ifsc ?? '');
          setBankName(v.bankName ?? ''); setBranch(v.branch ?? ''); setProofUrl(v.proofUrl);
          onSaved?.(v);
        }
      })
      .catch(() => { /* not added yet / not signed in */ })
      .finally(() => setLoading(false));
    /* eslint-disable-next-line */
  }, []);

  // IFSC -> bank + branch (Razorpay's public IFSC directory). Best-effort only.
  useEffect(() => {
    const code = ifsc.trim().toUpperCase();
    if (!IFSC_RE.test(code)) { setIfscLookup('idle'); return; }
    setIfscLookup('checking');
    const ctrl = new AbortController();
    const h = setTimeout(() => {
      fetch(`https://ifsc.razorpay.com/${code}`, { signal: ctrl.signal })
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((d: any) => {
          setBankName(typeof d?.BANK === 'string' ? d.BANK : '');
          setBranch([d?.BRANCH, d?.CITY].filter((x: any) => typeof x === 'string' && x).join(', '));
          setIfscLookup('ok');
        })
        .catch((e: any) => { if (e?.name !== 'AbortError') setIfscLookup('notfound'); });
    }, 350);
    return () => { clearTimeout(h); ctrl.abort(); };
  }, [ifsc]);

  const upi = method === 'UPI';

  // The proof belongs to one method: a cheque doesn't prove a UPI ID.
  function chooseMethod(m: 'BANK' | 'UPI') {
    if (m === method) return;
    setMethod(m); setError(null);
    setProofUrl(current && (current.method ?? 'BANK') === m ? current.proofUrl : '');
  }

  async function pickProof(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') { setError('Upload a photo or PDF'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('File must be under 10 MB'); return; }
    setError(null); setUploading(true);
    try {
      setProofUrl(await api.uploadGenericFile(file, 'vendor-kyc', token()));
    } catch (ex: any) {
      setError(ex?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setError(null); setNotice(null);
    const num = number.replace(/[\s-]/g, '');
    const code = ifsc.trim().toUpperCase();
    const vpa = upiId.trim().toLowerCase();
    if (holder.trim().length < 2) { setError(`Enter the account holder name exactly as ${upi ? 'your UPI app shows it' : 'on the bank account'}`); return; }
    if (upi) {
      if (!UPI_RE.test(vpa)) { setError('Enter a valid UPI ID (e.g. name@ybl). A phone number alone is not a UPI ID'); return; }
      if (!proofUrl) { setError('Upload a screenshot from your UPI app showing your name and UPI ID'); return; }
    } else {
      if (!/^\d{9,18}$/.test(num)) { setError('Account number must be 9 to 18 digits'); return; }
      if (num !== confirm.replace(/[\s-]/g, '')) { setError("Account numbers don't match"); return; }
      if (!IFSC_RE.test(code)) { setError('Enter a valid 11-character IFSC (e.g. HDFC0001234)'); return; }
      if (!proofUrl) { setError('Upload a cancelled cheque or the first page of your passbook'); return; }
    }

    setSaving(true);
    try {
      const v: BankAccountView = await api.saveMyBankAccount(upi ? {
        method, accountHolderName: holder.trim(), upiId: vpa, proofUrl,
      } : {
        method, accountHolderName: holder.trim(), accountNumber: num, confirmAccountNumber: confirm.replace(/[\s-]/g, ''),
        ifsc: code, bankName: bankName || undefined, branch: branch || undefined, proofUrl,
      }, token());
      setCurrent(v); setEditing(false); setNumber(''); setConfirm(''); setUpiId('');
      setNotice(v.status === 'VERIFIED' ? 'Saved.' : `Saved — BhramanKaro will verify your ${v.method === 'UPI' ? 'UPI ID' : 'bank account'}, usually within 1 working day.`);
      onSaved?.(v);
    } catch (ex: any) {
      setError(ex?.message || 'Could not save payout details');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm';
  if (loading) return <p className="text-sm text-gray-500">Loading payout details…</p>;

  return (
    <div className={compact ? 'space-y-4' : 'bg-white border border-gray-200 rounded-2xl p-5 space-y-4'}>
      <div>
        <p className="font-semibold text-gray-900">🏦 Bank account or UPI for payouts</p>
        <p className="text-xs text-gray-500">Your earnings are paid here. Use a bank account, or a UPI ID from PhonePe, Google Pay, Paytm or any UPI app. BhramanKaro checks it before your listing goes live.</p>
      </div>

      {current && (
        <div className={`rounded-xl border px-3 py-2 text-sm ${STATUS_UI[current.status].cls}`}>
          {STATUS_UI[current.status].label}
          {current.status === 'REJECTED' && current.rejectionReason && <span className="block text-xs mt-0.5">Reason: {current.rejectionReason}</span>}
        </div>
      )}
      {notice && <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</div>}

      {current && !editing ? (
        <div className="space-y-1 text-sm text-gray-700">
          <p><span className="text-gray-500">Account holder:</span> {current.accountHolderName}</p>
          {current.method === 'UPI' ? (
            <p><span className="text-gray-500">UPI ID:</span> <span className="font-mono">{current.upiIdMasked}</span></p>
          ) : (<>
          <p><span className="text-gray-500">Account number:</span> <span className="font-mono">{current.accountNumberMasked}</span></p>
          <p><span className="text-gray-500">IFSC:</span> <span className="font-mono">{current.ifsc}</span>{current.bankName && ` · ${current.bankName}`}{current.branch && `, ${current.branch}`}</p>
          </>)}
          <button type="button" onClick={() => { setEditing(true); setNotice(null); }}
            className="mt-2 text-sm font-semibold text-orange-600 hover:underline">
            Change payout details
          </button>
          {current.status === 'VERIFIED' && <p className="text-[11px] text-gray-500">Changing it needs re-verification before the next payout.</p>}
        </div>
      ) : (
        <fieldset disabled={saving} className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How should we pay you?">
            {([['BANK', '🏦 Bank account'], ['UPI', '📱 UPI (PhonePe, GPay…)']] as const).map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => chooseMethod(m)} disabled={uploading}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold ${method === m ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-300 text-gray-700'}`}>
                {label}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Account holder name *</span>
            <input value={holder} onChange={e => setHolder(e.target.value)} maxLength={120} autoComplete="off"
              className={input} placeholder={upi ? 'Exactly as your UPI app shows it' : 'Exactly as on your bank account / cheque'} />
          </label>
          {upi ? (
            <label className="block">
              <span className="text-sm font-medium text-gray-700">UPI ID *</span>
              <input value={upiId} onChange={e => setUpiId(e.target.value.replace(/\s/g, ''))} inputMode="email" autoCapitalize="none"
                autoComplete="off" maxLength={150} className={`${input} font-mono`}
                placeholder={current?.upiIdMasked ? `New UPI ID (current ${current.upiIdMasked})` : 'name@ybl'} />
              <span className="text-[11px] text-gray-500">In PhonePe: tap your profile photo, then look for your UPI ID. It has an @ in it.</span>
            </label>
          ) : (<>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Account number *</span>
              <input value={number} onChange={e => setNumber(e.target.value.replace(/[^\d\s-]/g, ''))} inputMode="numeric"
                autoComplete="off" maxLength={24} className={`${input} font-mono`}
                placeholder={current?.accountNumberMasked ? `New number (current ${current.accountNumberMasked})` : '50100123456789'} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Re-enter account number *</span>
              <input value={confirm} onChange={e => setConfirm(e.target.value.replace(/[^\d\s-]/g, ''))} inputMode="numeric"
                autoComplete="off" maxLength={24} onPaste={e => e.preventDefault()} className={`${input} font-mono`} />
              {confirm && number.replace(/[\s-]/g, '') !== confirm.replace(/[\s-]/g, '') && (
                <span className="text-[11px] text-red-500">Doesn&apos;t match</span>
              )}
            </label>
          </div>
          <label className="block max-w-xs">
            <span className="text-sm font-medium text-gray-700">IFSC *</span>
            <input value={ifsc} onChange={e => setIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
              autoComplete="off" className={`${input} font-mono uppercase`} placeholder="HDFC0001234" />
            <span className="text-[11px] text-gray-500">
              {ifscLookup === 'checking' && 'Looking up branch…'}
              {ifscLookup === 'ok' && `✓ ${[bankName, branch].filter(Boolean).join(', ')}`}
              {ifscLookup === 'notfound' && <span className="text-amber-700">Couldn&apos;t find this IFSC — please double-check it</span>}
              {ifscLookup === 'idle' && 'Printed on your cheque book / passbook'}
            </span>
          </label>

          </>)}

          <div>
            <span className="text-sm font-medium text-gray-700">{upi ? 'Screenshot from your UPI app *' : 'Cancelled cheque or passbook first page *'}</span>
            {proofUrl ? (
              <div className="mt-1 flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <PrivateLink href={proofUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-orange-600 underline">View uploaded proof</PrivateLink>
                <label className="cursor-pointer text-xs font-semibold text-gray-600 hover:underline">
                  Replace
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={pickProof} disabled={uploading} />
                </label>
              </div>
            ) : (
              <label className="mt-1 flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-xl px-4 py-5 hover:border-orange-400 hover:bg-orange-50/40 transition">
                <span className="text-xl">📄</span>
                <span className="text-sm font-semibold text-gray-700">{uploading ? 'Uploading…' : 'Upload photo or PDF'}</span>
                <span className="text-[11px] text-gray-500">{upi ? 'Your name and UPI ID must be readable (your QR screen works)' : 'Name, account number and IFSC must be readable'}</span>
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={pickProof} disabled={uploading} />
              </label>
            )}
          </div>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

          <div className="flex gap-3">
            <button type="button" onClick={save} disabled={saving || uploading}
              className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold">
              {saving ? 'Saving…' : 'Save payout details'}
            </button>
            {current && (
              <button type="button" onClick={() => { setEditing(false); setError(null); setNumber(''); setConfirm(''); setUpiId('');
                setMethod(current.method ?? 'BANK'); setProofUrl(current.proofUrl); }}
                className="px-4 py-2 rounded-xl border border-gray-300 text-sm text-gray-700">Cancel</button>
            )}
          </div>
          {current && <p className="text-[11px] text-gray-500">For security we never show your full account number or UPI ID — enter it again to change it.</p>}
        </fieldset>
      )}
    </div>
  );
}
