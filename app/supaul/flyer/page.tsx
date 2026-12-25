import type { Metadata } from 'next';
import { Suspense } from 'react';
import Flyer from './Flyer';

export const metadata: Metadata = { title: 'सुपौल पर्चा', robots: { index: false, follow: false } };

export default function Page() { return <Suspense fallback={null}><Flyer /></Suspense>; }
