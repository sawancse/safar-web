import type { Metadata } from 'next';
import JobPage from './JobPage';

// A private link: keep it out of search engines and out of the Referer header.
export const metadata: Metadata = {
  title: 'Your job · BhramanKaro',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <JobPage token={token} />;
}
