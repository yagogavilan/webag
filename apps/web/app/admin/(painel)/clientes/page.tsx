import type { Metadata } from 'next';
import { BlockedCustomersPage } from '@/features/direct-mode/blocked-customers-page';

export const metadata: Metadata = { title: 'Clientes bloqueados' };

export default function Page() {
  return <BlockedCustomersPage />;
}
