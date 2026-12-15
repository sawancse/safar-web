import { redirect } from 'next/navigation';

// Interior designers now onboard as services partners (KYC, storefront, bookings, payouts).
export default function DesignerRegistrationPage() {
  redirect('/vendor/onboard/interior-designer');
}
