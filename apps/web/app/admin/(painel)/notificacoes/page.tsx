import type { Metadata } from 'next';
import { StoreNoticesAdminPage } from '@/features/store-notices/notices-admin-page';

export const metadata: Metadata = { title: 'Notificações das lojas' };

export default function Page() {
  return <StoreNoticesAdminPage />;
}
