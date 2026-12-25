/**
 * SEC-236 / SEC-242: o link de "Atualize o app" vai para todos os aparelhos. Só o host não diz de quem é o arquivo (qualquer conta publica no
 * expo.dev, na Play e no TestFlight), então a lista permitida é de PREFIXOS de URL que identificam o app da Webag.
 */
export const DEFAULT_DOWNLOAD_PREFIXES = [
  'https://play.google.com/store/apps/details?id=br.com.webag.app',
  'https://play.google.com/apps/testing/br.com.webag.app',
].join(',');

/** https, sem usuário, senha nem porta; `null` para o que não é URL assim. A URL devolvida já vem normalizada (sem `..`, `\` virando `/`). */
function parseSafe(url: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '' && parsed.port === '' ? parsed : null;
}

/** Motivo para recusar um prefixo configurado (no boot); `null` se serve. */
export function downloadPrefixError(prefix: string): string | null {
  const parsed = parseSafe(prefix);
  if (!parsed) return 'use uma URL https completa, sem usuário nem porta';
  if (parsed.pathname === '/') return 'informe o caminho do app, não só o domínio';
  if (parsed.hash !== '') return 'sem "#"';
  if (parsed.hostname === 'expo.dev' && !/^\/accounts\/[^/]+\//.test(parsed.pathname)) return 'no expo.dev só o caminho da conta da Webag (https://expo.dev/accounts/<conta>/)';
  if (parsed.pathname.replace(/\/$/, '') === '/store/apps/details' && !parsed.searchParams.get('id')) return 'informe o pacote do app (?id=...)';
  return null;
}

/** O link está dentro de um dos prefixos? Caminho por segmento inteiro; parâmetros do prefixo iguais e sem repetição (os demais são livres). */
export function matchesDownloadPrefix(url: string, prefixes: readonly string[]): boolean {
  const link = parseSafe(url);
  if (!link) return false;
  return prefixes.some((raw) => {
    const prefix = parseSafe(raw);
    if (!prefix || prefix.hostname !== link.hostname) return false;
    const base = prefix.pathname.endsWith('/') ? prefix.pathname : `${prefix.pathname}/`;
    if (link.pathname !== prefix.pathname && !link.pathname.startsWith(base)) return false;
    return [...new Set(prefix.searchParams.keys())].every((key) => {
      const wanted = prefix.searchParams.getAll(key);
      const got = link.searchParams.getAll(key);
      return got.length === wanted.length && got.every((v, i) => v === wanted[i]);
    });
  });
}
