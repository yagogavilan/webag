import { DEFAULT_DOWNLOAD_PREFIXES, downloadPrefixError, matchesDownloadPrefix } from './download-links.js';

describe('SEC-242: link de "Atualize o app" por prefixo de URL', () => {
  const prefixes = [...DEFAULT_DOWNLOAD_PREFIXES.split(','), 'https://testflight.apple.com/join/AbC123', 'https://expo.dev/accounts/webag/'];

  it.each([
    'https://play.google.com/store/apps/details?id=br.com.webag.app',
    'https://play.google.com/store/apps/details?id=br.com.webag.app&hl=pt-BR',
    'https://play.google.com/apps/testing/br.com.webag.app',
    'https://testflight.apple.com/join/AbC123',
    'https://expo.dev/accounts/webag/projects/webag/builds/1',
  ])('aceita %s', (url) => {
    expect(matchesDownloadPrefix(url, prefixes)).toBe(true);
  });

  it.each([
    'https://play.google.com/store/apps/details?id=com.outro',
    'https://play.google.com/store/apps/details?id=br.com.webag.app&id=com.outro',
    'https://play.google.com/store/apps/details?id=br.com.webag.app.falso',
    'https://play.google.com/store/apps/details',
    'https://play.google.com/apps/testing/br.com.webag.appfalso',
    'https://play.google.com/apps/testing/br.com.webag.app/../com.outro',
    'https://play.google.com/apps/testing/br.com.webag.app/%2e%2e/com.outro',
    'https://testflight.apple.com/join/outro',
    'https://expo.dev/artifacts/eas/x.apk',
    'https://expo.dev/accounts/webag-falso/projects/x',
    'https://expo.dev/accounts/webag/../atacante/x.apk',
    'http://testflight.apple.com/join/AbC123',
    'https://testflight.apple.com:8443/join/AbC123',
    'https://eu@testflight.apple.com/join/AbC123',
    'https://testflight.apple.com.atacante.test/join/AbC123',
    'nada',
  ])('recusa %s', (url) => {
    expect(matchesDownloadPrefix(url, prefixes)).toBe(false);
  });

  it.each(['play.google.com', 'https://expo.dev/', 'https://expo.dev', 'https://expo.dev/artifacts/eas/', 'https://expo.dev/accounts/', 'https://testflight.apple.com/', 'https://play.google.com/store/apps/details', 'http://testflight.apple.com/join/x'])(
    'o boot recusa o prefixo genérico %s',
    (prefix) => {
      expect(downloadPrefixError(prefix)).not.toBeNull();
    },
  );

  it('os padrões passam no boot', () => {
    for (const prefix of prefixes) expect(downloadPrefixError(prefix), prefix).toBeNull();
  });
});
