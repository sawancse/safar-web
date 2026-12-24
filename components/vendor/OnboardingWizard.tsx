'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { WizardConfig, WizardField } from '@/lib/vendor-wizard-config';
import { api } from '@/lib/api';
import BankDetailsForm, { type BankAccountView } from '@/components/vendor/BankDetailsForm';
import FaceVideoKyc from '@/components/kyc/FaceVideoKyc';
import { vendorFaceVideoLock, vendorReviewStatus } from '@/components/kyc/FaceVideoCards';
import { PrivateImage, PrivateLink } from '@/components/PrivateMedia';

type Props = { config: WizardConfig };

/** One uploaded KYC document as the wizard tracks it. status: PENDING | VERIFIED | REJECTED */
type KycEntry = { url: string; number?: string; uploaded?: boolean; status?: string; reason?: string };

/**
 * Why this document can't be replaced right now, or null if it can. Mirrors the
 * server rule: rejected = always fixable; verified = locked; pending = locked once
 * the listing has been submitted (it's in the review queue).
 */
function kycLock(e: KycEntry | undefined, listingStatus: string): string | null {
  if (!e?.status || e.status === 'REJECTED') return null;
  if (e.status === 'VERIFIED') return 'Verified by our team. Contact support if it needs to change.';
  return listingStatus !== 'DRAFT' ? 'With our team for review.' : null;
}

export default function OnboardingWizard({ config }: Props) {
  const router = useRouter();
  const [stepIdx, setStepIdx] = useState(0);
  const [shared, setShared] = useState<Record<string, any>>({});
  const [typeAttrs, setTypeAttrs] = useState<Record<string, any>>({});
  const [kycByType, setKycByType] = useState<Record<string, KycEntry>>({});
  const [listingId, setListingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bank, setBank] = useState<BankAccountView | null>(null);
  // Reopening a saved listing (?listing=<id>): its status + the team's last rejection note
  const [listingStatus, setListingStatus] = useState<string>('DRAFT');
  const [rejection, setRejection] = useState<string | null>(null);
  const [myListings, setMyListings] = useState<{ id: string; status: string; serviceType: string; businessName?: string }[] | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(true);

  const step = config.steps[stepIdx];
  const isLast = stepIdx === config.steps.length - 1;
  const kycStepIdx = config.steps.findIndex(s => s.key === 'kyc');
  // A submitted / live listing reopens on its documents only: other edits to a
  // live listing go through its own pages, and it must not be submitted again.
  const docsOnly = listingStatus !== 'DRAFT';
  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  useEffect(() => {
    const t = token();
    if (!t) { setLoadingDraft(false); return; }
    const resumeId = new URLSearchParams(window.location.search).get('listing');

    // Face video is one per vendor — show the one already recorded for another listing.
    const faceVideo = api.getMyVendorFaceVideo(t).then(fv => {
      if (fv?.documentUrl) {
        setKycByType(prev => prev.FACE_VIDEO ? prev
          : { ...prev, FACE_VIDEO: { url: fv.documentUrl, number: fv.documentNumber ?? undefined, uploaded: true,
              status: fv.verificationStatus, reason: fv.rejectionReason } });
      }
    }).catch(() => {});
    const mine = api.getMyServiceListings(t).then(ls => setMyListings(ls ?? [])).catch(() => {});

    const draft = !resumeId ? Promise.resolve() : Promise.all([
      api.getServiceListingEditData(resumeId, t),
      api.getServiceListingKyc(resumeId, t).catch(() => [] as any[]),
    ]).then(([data, docs]) => {
      if (!data || data.serviceType !== config.serviceType) return;
      const s: Record<string, any> = {};
      const ta: Record<string, any> = {};
      for (const st of config.steps) for (const f of st.fields) {
        if (f.type === 'kyc-doc') continue;
        const v = data[f.key];
        if (v === null || v === undefined) continue;
        if (f.target === 'typeAttributes') ta[f.key] = v; else s[f.key] = v;
      }
      setShared(s);
      setTypeAttrs(ta);
      const k: Record<string, KycEntry> = {};
      for (const d of docs ?? []) {
        k[d.documentType] = { url: d.documentUrl, number: d.documentNumber ?? undefined,
          uploaded: d.verificationStatus !== 'REJECTED', status: d.verificationStatus, reason: d.rejectionReason ?? undefined };
      }
      setKycByType(prev => ({ ...prev, ...k }));
      setListingId(resumeId);
      setListingStatus(data.status || 'DRAFT');
      setRejection(data.rejectionReason || null);
      if ((data.status || 'DRAFT') !== 'DRAFT' && kycStepIdx >= 0) setStepIdx(kycStepIdx);
    }).catch((e: any) => setError(e?.message || 'Could not open your saved listing'));

    Promise.all([faceVideo, mine, draft]).finally(() => setLoadingDraft(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A draft of this type the vendor could continue instead of starting over
  const existingDraft = !listingId
    ? (myListings ?? []).find(l => l.serviceType === config.serviceType && l.status === 'DRAFT')
    : undefined;
  const rejectedDocs = Object.entries(kycByType).filter(([, e]) => e.status === 'REJECTED');

  // ── DRAFT autosave on every step advance ──────────────────
  async function saveDraft(): Promise<string> {
    setSaving(true);
    setError(null);
    try {
      const payload: any = {
        ...shared,
        serviceType: config.serviceType,
        pricingPattern: shared.pricingPattern || config.pricingPattern,
        calendarMode: shared.calendarMode || config.calendarMode,
        defaultLeadTimeHours: shared.defaultLeadTimeHours ?? config.defaultLeadTimeHours,
        typeAttributes: typeAttrs,
      };

      if (!listingId) {
        // Vendors who came from a BD invite link: tie the listing to the invite so the
        // admin lead queue can see them start, submit and get approved.
        const invite = typeof window !== 'undefined' ? sessionStorage.getItem('safar_vendor_invite_token') : null;
        const created: any = await api.createServiceListing(payload, token(), invite);
        if (invite) sessionStorage.removeItem('safar_vendor_invite_token');
        setListingId(created.id);
        return created.id;
      } else {
        // Strip serviceType for PATCH (cannot change once created)
        const { serviceType, ...patch } = payload;
        await api.updateServiceListing(listingId, patch, token());
        return listingId;
      }
    } catch (e: any) {
      setError(e?.message || 'Save failed');
      throw e;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    try {
      // KYC step uploads happen field-by-field, no draft save
      if (step.key !== 'kyc') {
        await saveDraft();
      }
      if (!isLast) {
        setStepIdx(i => i + 1);
        window.scrollTo({ top: 0 });
      }
    } catch { /* error already shown */ }
  }

  async function uploadKyc(field: WizardField, url: string, number?: string, dateOfBirth?: string) {
    if (!field.documentType) return;
    let id = listingId;
    if (!id) {
      try { id = await saveDraft(); } catch { return; }
    }
    if (!id) return;

    try {
      await api.uploadServiceListingKyc(id, {
        documentType: field.documentType,
        documentUrl: url,
        documentNumber: number || null,
        dateOfBirth: dateOfBirth || null,
      }, token());
      setKycByType(prev => ({ ...prev, [field.documentType!]: { url, number, uploaded: true, status: 'PENDING' } }));
    } catch (e: any) {
      setError(e?.message || 'KYC upload failed');
    }
  }

  async function submit() {
    if (!listingId) {
      setError('No draft saved — please complete a step first');
      return;
    }
    const missing = config.requiredKyc.filter(d => !kycByType[d]?.uploaded);
    if (missing.length > 0) {
      const rejected = missing.filter(d => kycByType[d]?.status === 'REJECTED');
      setError(rejected.length > 0
        ? `Upload a new copy of the documents our team rejected: ${rejected.join(', ')}`
        : `Upload required documents before submitting: ${missing.join(', ')}`);
      return;
    }
    const savedBank: BankAccountView | null = bank ?? (await api.getMyBankAccount(token()).catch(() => null)) ?? null;
    if (!savedBank || savedBank.status === 'REJECTED') {
      setError('Add your bank account and a cancelled cheque / passbook photo before submitting');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.submitServiceListing(listingId, token());
      router.push('/vendor/dashboard?submitted=1');
    } catch (e: any) {
      setError(e?.message || 'Submit failed — check that all KYC docs are uploaded');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Hero */}
      <div className="mb-6 flex items-center gap-4">
        <span className="text-5xl">{config.hero.emoji}</span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">List your business as a {config.displayName}</h1>
          <p className="text-sm text-gray-500">{config.hero.tagline}</p>
        </div>
      </div>

      {/* Resuming: what the team asked to fix */}
      {listingStatus === 'DRAFT' && rejection && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">Our team sent this back for changes</p>
          <p className="mt-0.5">{rejection}</p>
          <p className="mt-1 text-xs text-red-700">Fix it below, then submit for review again on the last step.</p>
        </div>
      )}
      {rejectedDocs.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Documents to upload again</p>
          <ul className="mt-1 text-xs space-y-0.5">
            {rejectedDocs.map(([type, e]) => (
              <li key={type}>• {type.replace(/_/g, ' ')}{e.reason ? ` — ${e.reason}` : ''}</li>
            ))}
          </ul>
        </div>
      )}
      {docsOnly && (
        <div className="mb-6 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-900">
          This listing has been submitted, so only its documents can be updated here.
          A document you upload goes to our team for review.
        </div>
      )}
      {existingDraft && (
        <div className="mb-6 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 text-sm text-orange-900 flex items-center justify-between gap-3">
          <span>You already started a {config.displayName} listing{existingDraft.businessName ? ` (${existingDraft.businessName})` : ''}.</span>
          <a href={`?listing=${existingDraft.id}`} className="shrink-0 font-semibold text-orange-600 hover:underline">
            Continue it →
          </a>
        </div>
      )}

      {/* Progress */}
      {!docsOnly && <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-gray-700">
            Step {stepIdx + 1} of {config.steps.length} — {step.title}
          </span>
          <span className="text-xs text-gray-500">{Math.round(((stepIdx + 1) / config.steps.length) * 100)}%</span>
        </div>
        <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
          <div
            className="h-full bg-orange-500 transition-all"
            style={{ width: `${((stepIdx + 1) / config.steps.length) * 100}%` }}
          />
        </div>
      </div>}

      {loadingDraft ? (
        <p className="text-sm text-gray-400 py-10 text-center">Loading…</p>
      ) : (<>
      {/* Step body */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900 mb-1">{step.title}</h2>
        {step.description && <p className="text-sm text-gray-500 mb-5">{step.description}</p>}

        <div className="space-y-4">
          {step.fields.map(field => (
            <FieldRow
              key={field.key}
              field={field}
              shared={shared}
              setShared={setShared}
              typeAttrs={typeAttrs}
              setTypeAttrs={setTypeAttrs}
              kycByType={kycByType}
              onUploadKyc={uploadKyc}
              listingStatus={listingStatus}
            />
          ))}
        </div>

        {/* Payout bank account — required before submit; admin verifies it */}
        {step.key === 'kyc' && (
          <div className="mt-4">
            <FaceVideoKyc
              folder="vendor-kyc"
              existingUrl={kycByType.FACE_VIDEO?.url}
              existingCode={kycByType.FACE_VIDEO?.number}
              reviewStatus={vendorReviewStatus(kycByType.FACE_VIDEO?.status)}
              rejectReason={kycByType.FACE_VIDEO?.reason}
              locked={vendorFaceVideoLock(kycByType.FACE_VIDEO?.status, myListings)}
              onUploaded={(url, code) => uploadKyc(
                { key: 'face_video', label: 'Face video', type: 'kyc-doc', documentType: 'FACE_VIDEO' } as WizardField,
                url, code)}
            />
            <p className="text-[11px] text-gray-400 mt-1">Optional — vendors with a face video get verified faster.</p>
          </div>
        )}

        {step.key === 'kyc' && !docsOnly && (
          <div className="mt-6 pt-6 border-t border-gray-100">
            <BankDetailsForm compact onSaved={setBank} />
          </div>
        )}

        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">
            {error}
          </div>
        )}
      </div>

      {/* Nav */}
      {docsOnly ? (
        <div className="mt-6 flex justify-end">
          <button onClick={() => router.push('/vendor/dashboard')}
            className="px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition">
            Back to dashboard
          </button>
        </div>
      ) : (
      <div className="mt-6 flex items-center justify-between">
        <button
          onClick={() => setStepIdx(i => Math.max(0, i - 1))}
          disabled={stepIdx === 0 || saving}
          className="px-4 py-2 rounded-xl border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
          ← Back
        </button>

        {!isLast ? (
          <button
            onClick={next}
            disabled={saving}
            className="px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition disabled:opacity-50">
            {saving ? 'Saving…' : 'Save & continue →'}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={saving}
            className="px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition disabled:opacity-50">
            {saving ? 'Submitting…' : rejection ? 'Submit again for review' : 'Submit for review'}
          </button>
        )}
      </div>
      )}
      </>)}

      {listingId && !docsOnly && (
        <p className="text-[11px] text-gray-400 mt-4 text-center">
          Draft saved · ID {listingId.slice(0, 8)}…
        </p>
      )}
    </div>
  );
}

// ── Field rendering ────────────────────────────────────────

function FieldRow({
  field, shared, setShared, typeAttrs, setTypeAttrs, kycByType, onUploadKyc, listingStatus,
}: {
  field: WizardField;
  shared: Record<string, any>;
  setShared: (fn: (prev: Record<string, any>) => Record<string, any>) => void;
  typeAttrs: Record<string, any>;
  setTypeAttrs: (fn: (prev: Record<string, any>) => Record<string, any>) => void;
  kycByType: Record<string, KycEntry>;
  onUploadKyc: (field: WizardField, url: string, number?: string) => void;
  listingStatus: string;
}) {
  const isType = field.target === 'typeAttributes';
  const value = isType ? typeAttrs[field.key] : shared[field.key];
  const setValue = (v: any) => {
    if (isType) setTypeAttrs(prev => ({ ...prev, [field.key]: v }));
    else setShared(prev => ({ ...prev, [field.key]: v }));
  };

  if (field.type === 'kyc-doc') return <KycDocField field={field} kycByType={kycByType} onUpload={onUploadKyc} listingStatus={listingStatus} />;

  return (
    <div>
      <label className="block text-sm font-medium text-gray-800 mb-1">
        {field.label}
        {field.required && <span className="text-red-500 ml-1">*</span>}
      </label>

      {field.type === 'text' && (
        <input
          type="text"
          value={value ?? ''}
          onChange={e => setValue(e.target.value)}
          placeholder={field.placeholder}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
        />
      )}

      {field.type === 'list' && (
        <ListField value={value} onChange={setValue} placeholder={field.placeholder} />
      )}

      {field.type === 'textarea' && (
        <textarea
          value={value ?? ''}
          onChange={e => setValue(e.target.value)}
          placeholder={field.placeholder}
          rows={4}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
        />
      )}

      {field.type === 'number' && (
        <input
          type="number"
          value={value ?? ''}
          onChange={e => setValue(e.target.value === '' ? undefined : Number(e.target.value))}
          placeholder={field.placeholder}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
        />
      )}

      {field.type === 'select' && field.options && (
        <select
          value={value ?? ''}
          onChange={e => setValue(e.target.value || undefined)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
        >
          <option value="">— Select —</option>
          {field.options.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      )}

      {field.type === 'multiselect' && field.options && (
        <div className="flex flex-wrap gap-2">
          {field.options.map(opt => {
            const arr: string[] = Array.isArray(value) ? value : [];
            const on = arr.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setValue(on ? arr.filter(v => v !== opt.value) : [...arr, opt.value])}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
                  on ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}>
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {field.type === 'boolean' && (
        <div className="flex gap-3">
          {[true, false].map(b => (
            <button
              key={String(b)}
              type="button"
              onClick={() => setValue(b)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition border ${
                value === b ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}>
              {b ? 'Yes' : 'No'}
            </button>
          ))}
        </div>
      )}

      {field.type === 'image' && (
        <ImageField value={value} onChange={setValue} placeholder={field.placeholder} />
      )}

      {field.helpText && <p className="text-xs text-gray-500 mt-1">{field.helpText}</p>}
    </div>
  );
}

function KycDocField({
  field, kycByType, onUpload, listingStatus,
}: {
  field: WizardField;
  kycByType: Record<string, KycEntry>;
  onUpload: (field: WizardField, url: string, number?: string, dateOfBirth?: string) => void;
  listingStatus: string;
}) {
  const docType = field.documentType!;
  const existing = kycByType[docType];
  const locked = kycLock(existing, listingStatus);
  const rejected = existing?.status === 'REJECTED';
  const [number, setNumber] = useState(existing?.number ?? '');
  // The licence is checked against government records with its number + the holder's date of birth.
  const isLicence = docType === 'DRIVING_LICENSE';
  const [dob, setDob] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  useEffect(() => {
    setNumber(existing?.number ?? '');
  }, [existing?.number]);

  // PDF for cert scans, JPG/PNG for phone-camera captures, HEIC for iPhone
  // shooters who don't convert. KYC scans run bigger than listing photos so
  // bump the cap to 20 MB.
  const ACCEPT = '.pdf,application/pdf,image/jpeg,image/png,image/jpg,image/heic,image/heif';
  const MAX_BYTES = 20 * 1024 * 1024;

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) { setErr('PDF or image only'); e.target.value = ''; return; }
    if (file.size > MAX_BYTES) { setErr('File must be under 20 MB'); e.target.value = ''; return; }
    setErr(null);
    setBusy(true);
    setFileName(file.name);
    try {
      const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
      const url = await api.uploadGenericFile(file, 'vendor-kyc', t);
      await onUpload(field, url, number.trim() || undefined, isLicence ? dob || undefined : undefined);
    } catch (ex: any) {
      setErr(ex?.message || 'Upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  // After-the-fact number edit — re-submits the existing URL with the new
  // number so the back-end record stays in sync without re-uploading.
  async function saveNumber() {
    if (!existing?.url) return;
    setBusy(true);
    try {
      await onUpload(field, existing.url, number.trim() || undefined, isLicence ? dob || undefined : undefined);
    } catch (ex: any) {
      setErr(ex?.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  const isPdfPreview = !!existing?.url && /\.pdf(\?|$)/i.test(existing.url);

  return (
    <div className="border border-gray-200 rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm font-semibold text-gray-800">
          {field.label}
          {field.required && <span className="text-red-500 ml-1">*</span>}
        </label>
        {existing?.status === 'VERIFIED' ? <span className="text-xs text-green-600 font-semibold">✓ Verified</span>
          : rejected ? <span className="text-xs text-red-600 font-semibold">✗ Not accepted</span>
          : existing?.uploaded && <span className="text-xs text-green-600 font-semibold">✓ Uploaded</span>}
      </div>
      {field.helpText && <p className="text-xs text-gray-500 mb-3">{field.helpText}</p>}
      {rejected && (
        <div className="mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">
          Our team couldn&apos;t accept this document{existing?.reason ? `: ${existing.reason}` : ''}. Please upload a new one.
        </div>
      )}
      {locked && <p className="mb-3 text-xs text-gray-500">{locked}</p>}

      {existing?.uploaded && existing.url ? (
        <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg p-3 mb-3">
          {isPdfPreview ? (
            <div className="w-14 h-14 rounded-md bg-red-50 border border-red-200 flex items-center justify-center text-red-600 text-xs font-bold shrink-0">
              PDF
            </div>
          ) : (
            <PrivateImage src={existing.url} alt={field.label} className="w-14 h-14 object-cover rounded-md border shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <PrivateLink href={existing.url} target="_blank" rel="noopener noreferrer"
              className="text-xs font-semibold text-blue-600 hover:underline truncate block">
              View document ↗
            </PrivateLink>
            <p className="text-[11px] text-gray-400 truncate">{fileName || existing.url}</p>
          </div>
          {!locked && (
            <label className="cursor-pointer text-xs font-semibold text-orange-600 hover:underline shrink-0">
              Replace
              <input type="file" accept={ACCEPT} className="hidden" onChange={pick} disabled={busy} />
            </label>
          )}
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-xl px-4 py-6 mb-3 hover:border-orange-400 hover:bg-orange-50/40 transition">
          <span className="text-2xl mb-1">📄</span>
          <span className="text-sm font-semibold text-gray-700">
            {busy ? 'Uploading…' : 'Browse from your device'}
          </span>
          <span className="text-[11px] text-gray-500 mt-1">PDF or photo · up to 20 MB</span>
          <input type="file" accept={ACCEPT} className="hidden" onChange={pick} disabled={busy} />
        </label>
      )}

      {!locked && <div className="flex items-center gap-2">
        <input
          type="text"
          value={number}
          onChange={e => setNumber(e.target.value)}
          placeholder={isLicence ? 'Licence number (e.g. KA0120190001234)' : 'Document number (e.g. PAN / GSTIN)'}
          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
        />
        {isLicence && (
          <input
            type="date"
            value={dob}
            onChange={e => setDob(e.target.value)}
            aria-label="Date of birth on the licence"
            title="Date of birth on the licence"
            className="w-40 border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        )}
        {existing?.uploaded && (number !== (existing.number ?? '') || (isLicence && dob)) && (
          <button
            type="button"
            onClick={saveNumber}
            disabled={busy}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-40 whitespace-nowrap">
            Save number
          </button>
        )}
      </div>}

      {!locked && isLicence && (
        <p className="text-[11px] text-gray-500 mt-1">
          Enter the licence number and the date of birth printed on it; we check them with the transport department.
        </p>
      )}
      {err && <p className="text-xs text-red-500 mt-2">{err}</p>}
    </div>
  );
}

/** Comma-separated input stored as string[]; keeps the raw text so typing "a, " isn't eaten. */
function ListField({ value, onChange, placeholder }: {
  value?: string[]; onChange: (v: string[]) => void; placeholder?: string;
}) {
  const [text, setText] = useState(() => (Array.isArray(value) ? value.join(', ') : ''));
  return (
    <input
      type="text"
      value={text}
      onChange={e => {
        setText(e.target.value);
        onChange(e.target.value.split(/[,\n]+/).map(s => s.trim()).filter(Boolean));
      }}
      placeholder={placeholder}
      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
    />
  );
}

export function ImageField({ value, onChange, placeholder }: {
  value?: string; onChange: (url: string) => void; placeholder?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr]   = useState<string | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErr('Please pick an image file'); return; }
    if (file.size > 10 * 1024 * 1024)    { setErr('Image must be under 10 MB');  return; }
    setErr(null);
    setBusy(true);
    try {
      const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
      const url = await api.uploadGenericFile(file, 'vendor-onboarding', t);
      onChange(url);
    } catch (e: any) {
      setErr(e?.message || 'Upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div>
      {value ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Hero" className="w-24 h-24 object-cover rounded-lg border" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500 truncate">{value}</p>
            <div className="mt-1 flex gap-2">
              <label className="cursor-pointer text-xs font-semibold text-orange-600 hover:underline">
                Replace
                <input type="file" accept="image/*" className="hidden" onChange={pick} disabled={busy} />
              </label>
              <button type="button" onClick={() => onChange('')}
                className="text-xs font-semibold text-gray-500 hover:text-red-600">
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-xl px-4 py-8 hover:border-orange-400 hover:bg-orange-50/40 transition">
          <span className="text-2xl mb-1">📷</span>
          <span className="text-sm font-semibold text-gray-700">{busy ? 'Uploading…' : 'Browse a photo'}</span>
          <span className="text-[11px] text-gray-500 mt-1">{placeholder || 'JPG / PNG, under 10 MB'}</span>
          <input type="file" accept="image/*" className="hidden" onChange={pick} disabled={busy} />
        </label>
      )}
      {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
    </div>
  );
}
