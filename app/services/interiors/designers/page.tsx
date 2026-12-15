import { redirect } from 'next/navigation';

// The designer directory now lives on /services/interiors (verified services partners).
export default function DesignersPage() {
  redirect('/services/interiors#partners');
}
