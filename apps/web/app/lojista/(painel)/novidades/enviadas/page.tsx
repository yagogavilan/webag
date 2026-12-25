import type { Metadata } from 'next';
import { SentNewsPage } from '@/features/news/sent-page';

export const metadata: Metadata = { title: 'Novidades enviadas' };

export default function Page() {
  return <SentNewsPage />;
}
