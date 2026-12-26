import { isStoreVisible } from './visibility.js';

describe('visibilidade da loja (RN-03, ADR-021)', () => {
  const store = { status: 'approved' as const, paymentAccountActive: false, activeProducts: 1 };

  it('com pagamento no app exige conta de recebimento (padrão)', () => {
    expect(isStoreVisible(store)).toBe(false);
    expect(isStoreVisible({ ...store, paymentAccountActive: true })).toBe(true);
  });

  it('no modo direto não exige conta, mas continua exigindo aprovação e produto', () => {
    const direct = { ...store, paymentAccountRequired: false };
    expect(isStoreVisible(direct)).toBe(true);
    expect(isStoreVisible({ ...direct, status: 'suspended' })).toBe(false);
    expect(isStoreVisible({ ...direct, activeProducts: 0 })).toBe(false);
  });
});
