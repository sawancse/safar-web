import type { Metadata } from 'next';
import ShareKit from './ShareKit';

export const metadata: Metadata = { title: 'सुपौल शेयर किट', robots: { index: false, follow: false } };

export default function Page() { return <ShareKit />; }
