'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import FaceVideoKyc from '@/components/kyc/FaceVideoKyc';

/**
 * Face video KYC outside the onboarding flows, so existing (already verified)
 * hosts and vendors can add or redo their face video.
 *
 * - Host:   stored on users.host_kyc via PUT /users/me/kyc/documents
 * - Vendor: stored per listing as a FACE_VIDEO KYC document (services-service)
 */

function readToken(): string {
  return (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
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
      onUploaded={async (url, code) => {
        const data = await api.updateKycDocuments({ faceVideoUrl: url, faceVideoCode: code }, readToken());
        setKyc(data);
      }}
    />
  );
}

/** Vendor face video for one service listing. */
export function VendorFaceVideoCard({ listingId }: { listingId: string }) {
  const [doc, setDoc] = useState<{ url: string; code?: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const token = readToken();
    if (!token) { setLoaded(true); return; }
    api.getServiceListingKyc(listingId, token)
      .then((docs: any[]) => {
        const fv = (docs || []).find(d => d.documentType === 'FACE_VIDEO');
        if (fv) setDoc({ url: fv.documentUrl, code: fv.documentNumber ?? undefined });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [listingId]);

  if (!loaded) return <p className="text-xs text-gray-400">Loading…</p>;

  return (
    <FaceVideoKyc
      folder="vendor-kyc"
      existingUrl={doc?.url}
      existingCode={doc?.code}
      onUploaded={async (url, code) => {
        await api.uploadServiceListingKyc(listingId, {
          documentType: 'FACE_VIDEO',
          documentUrl: url,
          documentNumber: code,
        }, readToken());
        setDoc({ url, code });
      }}
    />
  );
}
