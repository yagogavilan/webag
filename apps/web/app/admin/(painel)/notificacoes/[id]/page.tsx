import type { Metadata } from 'next';
import { StoreNoticesStorePage } from '@/features/store-notices/notices-store-page';

export const metadata: Metadata = { title: 'Notificações da loja' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StoreNoticesStorePage id={id} />;
}
