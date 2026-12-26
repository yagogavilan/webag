import type { Metadata } from 'next';
import { FollowersPage } from '@/features/news/followers-page';

export const metadata: Metadata = { title: 'Quem ativou' };

export default function Page() {
  return <FollowersPage />;
}
