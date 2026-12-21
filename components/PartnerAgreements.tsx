'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Logo from './Logo';

type Agreement = {
  id: string;
  referenceNo: string;
  partnerType: string;
  title: string;
  status: 'PENDING_SIGNATURE' | 'SIGNED' | 'SUPERSEDED';
  partnerName: string;
  createdAt: string;
  signedAt?: string | null;
  contentSha256: string;
};

/** Letterhead for the printed copy (inline SVG so it prints without loading images). Not part of the signed text. */
const LETTERHEAD = `<div class="lh"><svg width="40" height="40" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="26" fill="#EA580C"/><path d="M34 23 V61 A16 16 0 1 0 50 45" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="34" cy="21" r="7" fill="#fff"/><circle cx="50" cy="45" r="7.5" fill="#fff"/><circle cx="50" cy="45" r="3" fill="#EA580C"/></svg><div><div class="lh-name">bhraman<span>karo</span></div><div class="lh-sub">bhramankaro.com</div></div></div>`;

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function fmt(iso?: string | null) {
  return iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}

/**
 * Partner agreements (host / vendor / driver), created automatically when KYC or a
 * listing is submitted. Shows nothing until there is one. Pending ones are read and
 * signed here by typing the full name and ticking the consent box.
 */
export default function PartnerAgreements({ token: given }: { token?: string }) {
  // Pages without a token prop: read it after mount, so server and client render the same.
  const [token, setToken] = useState(given ?? '');
  useEffect(() => { if (!given) setToken(localStorage.getItem('access_token') || ''); }, [given]);
  const [list, setList] = useState<Agreement[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [html, setHtml] = useState('');
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try { setList(await api.getMyPartnerAgreements(token)); } catch { setList([]); }
  }
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function open(a: Agreement) {
    if (openId === a.id) { setOpenId(null); return; }
    setError(''); setName(''); setAgree(false);
    try {
      const r = await api.getMyPartnerAgreement(a.id, token);
      setHtml(r.contentHtml); setOpenId(a.id);
    } catch (e: any) { setError(e.message); }
  }

  async function sign(id: string) {
    setBusy(true); setError('');
    try {
      await api.signMyPartnerAgreement(id, { fullName: name.trim(), accepted: agree }, token);
      setOpenId(null);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function print(a: Agreement) {
    try {
      const r = await api.getMyPartnerAgreement(a.id, token);
      const w = window.open('', '_blank');
      if (!w) return;
      const signed = a.status === 'SIGNED'
        ? `<p class="sig">Accepted electronically by ${esc(r.agreement.signedName ?? a.partnerName)} on ${esc(fmt(a.signedAt))}.<br/>Document fingerprint (SHA-256): ${esc(a.contentSha256)}</p>` : '';
      w.document.write(`<!doctype html><html><head><title>${esc(a.referenceNo)}</title><style>
        body{font-family:Georgia,serif;max-width:760px;margin:32px auto;padding:0 16px;line-height:1.55;color:#111}
        h1{font-size:22px}h2{font-size:15px;margin-top:20px}.meta{color:#555;font-size:13px}
        .sig{margin-top:28px;padding-top:12px;border-top:1px solid #999;font-size:13px;word-break:break-all}
        .lh{display:flex;align-items:center;gap:10px;padding-bottom:12px;margin-bottom:8px;border-bottom:2px solid #EA580C}
        .lh-name{font-family:Arial,sans-serif;font-weight:700;font-size:22px;letter-spacing:-0.5px;color:#1c1917}.lh-name span{color:#EA580C}
        .lh-sub{font-family:Arial,sans-serif;font-size:12px;color:#666}
        *{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head>
        <body>${LETTERHEAD}${r.contentHtml}${signed}</body></html>`);
      w.document.close();
      w.focus();
      w.print();
    } catch (e: any) { setError(e.message); }
  }

  const live = (list ?? []).filter(a => a.status !== 'SUPERSEDED');
  if (!live.length) return null;
  const pending = live.some(a => a.status === 'PENDING_SIGNATURE');

  return (
    <div className={`mb-6 border rounded-2xl p-5 ${pending ? 'border-orange-300 bg-orange-50/40' : 'bg-white'}`}>
      <p className="text-base font-bold text-gray-900">Partner agreement</p>
      <p className="text-sm text-gray-500 mb-3">
        {pending ? 'Please read and sign your agreement with BhramanKaro.' : 'Your signed agreement with BhramanKaro.'}
      </p>
      {error && <div className="mb-3 bg-red-50 text-red-600 rounded-xl px-4 py-2 text-sm">{error}</div>}
      <div className="space-y-3">
        {live.map(a => (
          <div key={a.id} className="border rounded-xl bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-gray-800">{a.title}</p>
                <p className="text-xs text-gray-500">
                  {a.referenceNo} · {a.status === 'SIGNED' ? `Signed ${fmt(a.signedAt)}` : 'Waiting for your signature'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {a.status === 'SIGNED'
                  ? <span className="text-xs font-semibold text-green-700 bg-green-100 rounded-full px-3 py-1">✓ Signed</span>
                  : <button onClick={() => open(a)} className="text-sm font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-xl px-4 py-2">
                      {openId === a.id ? 'Close' : 'Read & sign'}
                    </button>}
                <button onClick={() => print(a)} className="text-sm font-semibold text-orange-600 hover:underline">Print / PDF</button>
              </div>
            </div>
            {openId === a.id && (
              <div className="border-t px-4 py-4">
                <div className="flex items-center justify-between border border-b-2 border-b-orange-500 rounded-t-lg bg-white px-4 py-3">
                  <Logo size={32} />
                  <span className="text-xs text-gray-500">bhramankaro.com</span>
                </div>
                <div className="max-h-96 overflow-y-auto border border-t-0 rounded-b-lg p-4 text-sm text-gray-800 bg-gray-50 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:font-semibold [&_h2]:mt-4 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mt-2 [&_.meta]:text-xs [&_.meta]:text-gray-500"
                  dangerouslySetInnerHTML={{ __html: html }} />
                <label className="block text-xs font-medium text-gray-600 mt-4 mb-1">
                  Type your full name to sign ({a.partnerName})
                </label>
                <input className="w-full sm:w-80 border rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-orange-400"
                  value={name} onChange={e => setName(e.target.value)} placeholder="Full name" />
                <label className="flex items-start gap-2 mt-3 text-sm text-gray-700">
                  <input type="checkbox" className="mt-1" checked={agree} onChange={e => setAgree(e.target.checked)} />
                  <span>I have read this agreement and I accept it. I understand that signing electronically is legally binding.</span>
                </label>
                <button onClick={() => sign(a.id)} disabled={busy || !agree || name.trim().length < 2}
                  className="mt-4 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-2.5 rounded-xl text-sm disabled:opacity-50">
                  {busy ? 'Signing…' : 'Sign agreement'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
