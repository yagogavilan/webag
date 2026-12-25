import { compareVersions, parseVersion } from './version.js';

describe('versão do app (WB-406 C5)', () => {
  it.each([
    ['1', [1, 0, 0]],
    ['1.2', [1, 2, 0]],
    ['0.1.0', [0, 1, 0]],
    [' 2.10.3 ', [2, 10, 3]],
  ])('lê %s', (text, parsed) => expect(parseVersion(text)).toEqual(parsed));

  it.each(['', 'abc', '1.2.3.4', '1.2-beta', '-1.0', '10000.0'])('recusa %s', (text) => expect(parseVersion(text)).toBeNull());

  it('compara por número, não por texto', () => {
    expect(compareVersions([1, 10, 0], [1, 9, 0])).toBeGreaterThan(0);
    expect(compareVersions([0, 1, 0], [0, 1, 1])).toBeLessThan(0);
    expect(compareVersions([2, 0, 0], [2, 0, 0])).toBe(0);
  });
});
