'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import FaceVideoKyc from '@/components/kyc/FaceVideoKyc';

/**
 * Face video KYC outside the onboarding flows, so existing (already verified)
 * hosts and vendors can add a face video, or redo one the team rejected.
 *
 * - Host:   stored on users.host_kyc via PUT /users/me/kyc/documents
 * - Vendor: stored per listing as a FACE_VIDEO KYC document (services-service)
 *
 * Once the team has a video under review, or has approved it, it can't be
 * replaced from here (the servers enforce the same rule).
 */

function readToken(): string {
  return (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
}

const APPROVED_LOCK = 'Your face video is approved. Contact support if it needs to change.';
const REVIEW_LOCK = 'Your face video is with our team for review. You can record a new one if they ask for it.';

/** Why a host can't re-record their face video right now, or null if they can. */
export function hostFaceVideoLock(kyc: any): string | null {
  if (!kyc?.faceVideoUrl || kyc.faceVideoStatus === 'REJECTED') return null;
  if (kyc.status !== 'SUBMITTED' && kyc.status !== 'VERIFIED') return null;
  return kyc.faceVideoStatus === 'APPROVED' ? APPROVED_LOCK : REVIEW_LOCK;
}

/**
 * Why a vendor can't re-record their face video, or null if they can.
 * Before any listing is submitted the vendor may redo it freely.
 */
export function vendorFaceVideoLock(status: string | undefined, listings: { status: string }[] | null): string | null {
  if (!status || status === 'REJECTED') return null;
  if (status === 'VERIFIED') return APPROVED_LOCK;
  const submitted = (listings ?? []).some(l => l.status !== 'DRAFT');
  return submitted ? REVIEW_LOCK : null;
}

/** Vendor KYC statuses are PENDING | VERIFIED | REJECTED; the video card speaks APPROVED. */
export function vendorReviewStatus(status?: string): string | undefined {
  return status === 'VERIFIED' ? 'APPROVED' : status;
}

/** Host face video: loads the host KYC record itself. */
export function HostFaceVideoCard() {
  const [kyc, setKyc] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = readToken();
    if (!token) { setLoaded(true); return; }
    api.getKyc(token).then(setKyc).catch(() => {}).finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <p className="text-xs text-gray-400">Loading…</p>;

  return (
    <FaceVideoKyc
      folder="host-kyc"
      existingUrl={kyc?.faceVideoUrl}
      existingCode={kyc?.faceVideoCode}
      reviewStatus={kyc?.faceVideoStatus}
      rejectReason={kyc?.faceVideoRejectReason}
      locked={hostFaceVideoLock(kyc)}
      onUploaded={async (url, code) => {
        const data = await api.updateKycDocuments({ faceVideoUrl: url, faceVideoCode: code }, readToken());
        setKyc(data);
      }}
    />
  );
}

type VendorVideo = { url: string; code?: string; status?: string; reason?: string };

/**
 * Vendor face video — ONE per vendor, shared by all their listings
 * (services-service GET/POST /listings/me/face-video). Needs at least one listing.
 */
export function VendorFaceVideoCard() {
  const [doc, setDoc] = useState<VendorVideo | null>(null);
  const [listings, setListings] = useState<{ status: string }[] | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = readToken();
    if (!token) { setLoaded(true); return; }
    Promise.all([
      api.getMyVendorFaceVideo(token)
        .then(fv => {
          if (fv?.documentUrl) setDoc({ url: fv.documentUrl, code: fv.documentNumber ?? undefined,
            status: fv.verificationStatus, reason: fv.rejectionReason });
        })
        .catch(() => {}),
      api.getMyServiceListings(token).then(ls => setListings(ls ?? [])).catch(() => {}),
    ]).finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <p className="text-xs text-gray-400">Loading…</p>;

  return (
    <FaceVideoKyc
      folder="vendor-kyc"
      existingUrl={doc?.url}
      existingCode={doc?.code}
      reviewStatus={vendorReviewStatus(doc?.status)}
      rejectReason={doc?.reason}
      locked={vendorFaceVideoLock(doc?.status, listings)}
      onUploaded={async (url, code) => {
        await api.uploadMyVendorFaceVideo(url, code, readToken());
        setDoc({ url, code, status: 'PENDING' });
      }}
    />
  );
}
