import { distanceKm, isInRegion, REGION_CENTER } from './region.js';

describe('região atendida (WB-421)', () => {
  it.each([
    ['Francisco Morato', -23.2817, -46.7447, true],
    ['Franco da Rocha', -23.3217, -46.7269, true],
    ['Cajamar', -23.356, -46.8767, true],
    ['Caieiras', -23.3641, -46.7406, true],
    ['Rio de Janeiro', -22.9068, -43.1729, false],
    ['sinal de menos esquecido na latitude', 23.2817, -46.7447, false],
    ['latitude e longitude trocadas', -46.7447, -23.2817, false],
  ])('%s', (_name, lat, lng, expected) => {
    expect(isInRegion({ lat, lng }, 50)).toBe(expected);
  });

  it('distância zero no centro e raio respeitado', () => {
    expect(distanceKm(REGION_CENTER, REGION_CENTER)).toBe(0);
    expect(isInRegion({ lat: -23.3217, lng: -46.7269 }, 2)).toBe(false);
  });
});
