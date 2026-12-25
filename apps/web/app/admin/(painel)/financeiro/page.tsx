import type { Metadata } from 'next';
import { CommissionReportPage } from '@/features/admin-finance/commission-report-page';

export const metadata: Metadata = { title: 'Financeiro' };

export default function Page() {
  return <CommissionReportPage />;
}
