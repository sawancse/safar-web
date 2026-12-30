import { redirect } from 'next/navigation';

/** Cooks now use the same dashboard as every other vendor. Old links and emails still point here. */
export default function CookDashboardMoved() {
  redirect('/vendor/dashboard?tab=cooking');
}
