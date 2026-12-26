import { describe, expect, it } from 'vitest';
import { nextSendAt, releasesAt, spDay, windowsOf } from './calendar.js';
import { exhaustedWindows, invalidLimitField, pushState } from './quota.js';
import { noticeTextProblem } from './text.js';

const at = (sp: string): Date => new Date(`${sp}-03:00`);

describe('calendário de São Paulo dos avisos', () => {
  it('o dia vira à meia-noite de São Paulo, não em UTC', () => {
    expect(spDay(new Date('2026-12-26T02:59:00Z'))).toBe('2026-12-25');
    expect(spDay(new Date('2026-12-26T03:00:00Z'))).toBe('2026-12-26');
  });

  it('semana de segunda a domingo e mês do calendário', () => {
    // 2026-12-27 é domingo.
    expect(windowsOf(at('2026-12-27T23:00:00'))).toMatchObject({ weekStart: '2026-12-21', weekEnd: '2026-12-27', monthStart: '2026-12-01', monthEnd: '2026-12-31' });
    expect(windowsOf(at('2026-12-28T00:00:00'))).toMatchObject({ weekStart: '2026-12-28', weekEnd: '2027-01-03' });
    expect(releasesAt(at('2026-12-25T10:00:00'))).toEqual({ day: at('2026-12-26T00:00:00'), week: at('2026-12-28T00:00:00'), month: at('2027-01-01T00:00:00') });
  });

  it.each([
    ['2026-12-25T08:59:59', '2026-12-25T09:00:00'],
    ['2026-12-25T09:00:00', '2026-12-25T09:00:00'],
    ['2026-12-25T19:59:00', '2026-12-25T19:59:00'],
    ['2026-12-25T20:00:00', '2026-12-26T09:00:00'],
    ['2026-12-25T23:30:00', '2026-12-26T09:00:00'],
  ])('janela 9h-20h: em %s o envio sai em %s', (now, send) => {
    expect(nextSendAt(at(now), '09:00-20:00')).toEqual(at(send));
  });
});

describe('limites por loja', () => {
  const limits = { perDay: 1, perWeek: 2, perMonth: 8 };

  it('os três valem juntos', () => {
    expect(pushState(true, limits, { day: 0, week: 0, month: 0 })).toBe('available');
    expect(pushState(true, limits, { day: 0, week: 2, month: 2 })).toBe('limit_reached');
    expect(exhaustedWindows(limits, { day: 1, week: 2, month: 2 })).toEqual(['day', 'week']);
  });

  it('desligado vence o resto; zero em qualquer janela desliga', () => {
    expect(pushState(false, limits, { day: 0, week: 0, month: 0 })).toBe('disabled');
    expect(pushState(true, { perDay: 0, perWeek: 2, perMonth: 8 }, { day: 0, week: 0, month: 0 })).toBe('zero_limit');
  });

  it('recusa dia > semana e semana > mês', () => {
    expect(invalidLimitField({ perDay: 3, perWeek: 2, perMonth: 8 })?.field).toBe('perDay');
    expect(invalidLimitField({ perDay: 1, perWeek: 9, perMonth: 8 })?.field).toBe('perWeek');
    expect(invalidLimitField({ perDay: 0, perWeek: 0, perMonth: 0 })).toBeNull();
  });
});

describe('texto do aviso', () => {
  it.each(['Chegou coleção de verão!', 'Tudo por R$ 1.299,90 até 25/12', 'Frete grátis: 10% off. Vem!', 'Blusas tamanhos 36 38 40 42'])('aceita "%s"', (text) => {
    expect(noticeTextProblem(text)).toBeNull();
  });

  it.each(['', '   ', 'x'.repeat(121), 'Veja em www.minhaloja.com', 'compre no minhaloja.com.br', 'chama no wa.me/5511', 'Ligue (11) 98888-7777', 'zap 11988887777', 'https://exemplo.test'])('recusa "%s"', (text) => {
    expect(noticeTextProblem(text)).not.toBeNull();
  });
});
