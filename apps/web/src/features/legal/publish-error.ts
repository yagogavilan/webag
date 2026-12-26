import { ApiError } from '@/lib/api/errors';

/** Marcadores entre colchetes: a API devolve só o começo ("[PREENCHER"); o trecho inteiro está na linha do texto. */
const MAX_SNIPPET = 60;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function snippet(line: string, marker: string, occurrence: number): string {
  if (!marker.startsWith('[')) return `"${marker}"`;
  const pattern = new RegExp(`\\[\\s*${escapeRegExp(marker.slice(1))}[^\\]]*\\]?`, 'giu');
  const found = [...line.matchAll(pattern)][occurrence]?.[0].trim() ?? marker;
  return found.length > MAX_SNIPPET ? `${found.slice(0, MAX_SNIPPET - 1)}…` : found;
}

function pendingMarkers(error: ApiError, content: string): string | null {
  const hits = error.fields.map((f) => ({ field: f.field, match: /linha (\d+): (.+)$/u.exec(f.message) }));
  if (hits.length === 0 || hits.some((hit) => hit.field !== 'content' || !hit.match)) return null;
  // A API apara o texto antes de contar (BUG-065): as linhas em branco do começo voltam para o número bater com o editor.
  const lines = content.split(/\r\n|\r|\n/);
  const skipped = (content.slice(0, content.length - content.trimStart().length).match(/\r\n|\r|\n/g) ?? []).length;
  const seen = new Map<string, number>();
  const listed = hits.map((hit) => {
    const line = Number(hit.match![1]) + skipped;
    const marker = hit.match![2]!;
    const key = `${line} ${marker}`;
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return `${snippet(lines[line - 1] ?? '', marker, occurrence)} (linha ${line})`;
  });
  const rest = / e mais (\d+)\.$/u.exec(error.detail ?? '')?.[1];
  return `Falta preencher: ${listed.join(', ')}${rest ? ` e mais ${rest}` : ''}. Preencha ou apague e publique de novo.`;
}

/**
 * Texto para a recusa (422) de uma publicação: diz o que barrou. `null` para os demais erros, que seguem o padrão do painel
 * (`saveErrorMessage`). Formato de `errors` inesperado cai no `detail` da API.
 */
export function publishErrorMessage(error: unknown, content: string): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null;
  if (error.code === 'LEGAL_PENDING_MARKER') return pendingMarkers(error, content) ?? error.detail ?? null;
  if (error.code === 'LEGAL_VARIABLE_NOT_ALLOWED' && error.fields.length > 0) {
    const tokens = error.fields.map((f) => f.message.replace(/^Variável não permitida: /u, ''));
    return [`Variável não permitida: ${tokens.join(', ')}.`, error.detail].filter(Boolean).join(' ');
  }
  return error.detail ?? null;
}
