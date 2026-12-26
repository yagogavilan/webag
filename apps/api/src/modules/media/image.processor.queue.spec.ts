import { vi } from 'vitest';
import { imageJobStats, inspectImage, MAX_CONCURRENT_IMAGE_JOBS, PROCESS_TIMEOUT_MS } from './image.processor.js';

/** BUG-066: o limite de tempo vale para o PROCESSAMENTO, não para a espera por vaga. Sharp e relógio falsos: não depende da velocidade da máquina. */
const finish: (() => void)[] = [];
vi.mock('sharp', () => ({
  default: Object.assign(
    () => ({ metadata: () => new Promise((resolve) => finish.push(() => resolve({ width: 100, height: 100, format: 'jpeg' }))) }),
    { concurrency: () => 0 },
  ),
}));

describe('Limite de tempo do processamento de imagem (BUG-066)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(async () => {
    for (const done of finish.splice(0)) done();
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
  });

  const outcome = (p: Promise<unknown>) => p.then(() => 'ok', (error: Error) => error.message);
  const almostLimit = PROCESS_TIMEOUT_MS - 1_000;

  it('quem esperou na fila não é recusado: o relógio só começa quando ganha a vaga', async () => {
    const running = Array.from({ length: MAX_CONCURRENT_IMAGE_JOBS }, () => outcome(inspectImage(Buffer.alloc(1))));
    const queued = outcome(inspectImage(Buffer.alloc(1)));
    await vi.advanceTimersByTimeAsync(almostLimit);
    expect(imageJobStats.waiting()).toBe(1);
    for (const done of finish.splice(0)) done();
    await vi.advanceTimersByTimeAsync(almostLimit); // fila + processamento passam do limite; só o processamento, não
    for (const done of finish.splice(0)) done();
    expect(await Promise.all([...running, queued])).toEqual(Array.from({ length: MAX_CONCURRENT_IMAGE_JOBS + 1 }, () => 'ok'));
    expect(imageJobStats.running()).toBe(0);
  });

  it('processamento acima do limite é recusado e a vaga só volta quando o trabalho termina de verdade', async () => {
    const slow = outcome(inspectImage(Buffer.alloc(1)));
    await vi.advanceTimersByTimeAsync(PROCESS_TIMEOUT_MS);
    expect(await slow).toBe('A imagem demorou demais para processar.');
    expect(imageJobStats.running()).toBe(1);
    for (const done of finish.splice(0)) done();
    await vi.advanceTimersByTimeAsync(0);
    expect(imageJobStats.running()).toBe(0);
  });
});
