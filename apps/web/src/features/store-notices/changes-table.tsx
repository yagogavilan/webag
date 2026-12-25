import { ui } from '@/components/ui';
import type { NoticeLimitChange } from '@/lib/api/admin-campaigns';
import { formatDateTime } from '@/lib/format';
import { changeRows } from './common';

export function ChangesTable({ changes, empty, testId }: { changes: NoticeLimitChange[]; empty: string; testId: string }) {
  const rows = changeRows(changes);
  if (rows.length === 0) return <p className="wb-text-body" style={{ margin: 0 }} data-testid={testId}>{empty}</p>;
  return (
    <div className={ui.tableWrap} data-testid={testId}>
      <table className={ui.table}>
        <caption className="wb-text-caption">Alterações, da mais recente para a mais antiga</caption>
        <thead>
          <tr>
            <th>Quando</th><th>Quem</th><th>O quê</th><th>Antes</th><th>Depois</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td data-primary>{formatDateTime(row.at)}</td>
              <td data-label="Quem">{row.who}</td>
              <td data-label="O quê">{row.what}{row.reason ? ` (${row.reason})` : ''}</td>
              <td data-label="Antes">{row.before}</td>
              <td data-label="Depois">{row.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
