import type { Metadata } from 'next';
import { AppVersionPage } from '@/features/app-version/app-version-page';

export const metadata: Metadata = { title: 'Versão do app' };

export default function Page() {
  return <AppVersionPage />;
}
