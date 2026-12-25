import type { Metadata } from 'next';
import { SendNewsPage } from '@/features/news/send-page';

export const metadata: Metadata = { title: 'Novidades' };

export default function Page() {
  return <SendNewsPage />;
}
