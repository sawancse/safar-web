'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import BankDetailsForm from '@/components/vendor/BankDetailsForm';

/** Vendor payout bank account — add / change, see verification status. */
export default function VendorPayoutPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('access_token')) {
      router.push('/auth?next=/vendor/payout');
      return;
    }
    setReady(true);
  }, [router]);

  if (!ready) return <div className="max-w-2xl mx-auto px-4 py-16 text-center text-gray-500 text-sm">Loading…</div>;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <Link href="/vendor/dashboard" className="text-sm text-orange-600 hover:underline">← Vendor dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900 mt-2 mb-6">Payout details</h1>
      <BankDetailsForm />
    </div>
  );
}
