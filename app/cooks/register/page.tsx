import { redirect } from 'next/navigation';

/** Cooks sign up with the same form as every other vendor. */
export default function CookRegisterMoved() {
  redirect('/vendor/onboard/cook');
}
