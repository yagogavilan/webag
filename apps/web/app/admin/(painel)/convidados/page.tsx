import type { Metadata } from 'next';
import { TestGuestsPage } from '@/features/test-guests/test-guests-page';

export const metadata: Metadata = { title: 'Convidados do teste' };

export default function Page() {
  return <TestGuestsPage />;
}
