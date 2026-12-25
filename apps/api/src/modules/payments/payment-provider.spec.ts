import { selectByPaymentProvider, type PaymentProviderName } from './payment-provider.js';
import { DisabledPaymentProvider } from './providers/disabled.provider.js';

/** ADR-021 / DEC-150: a armadilha do "else fake". */
describe('escolha do provedor de pagamento', () => {
  const impls = { fake: 'fake', mercadopago: 'mp', none: 'none' };

  it.each([
    ['fake', 'fake'],
    ['mercadopago', 'mp'],
    ['none', 'none'],
  ] as const)('%s resolve %s', (name, expected) => expect(selectByPaymentProvider(name, impls)).toBe(expected));

  it('valor desconhecido lança; nunca cai no fake em silêncio', () => {
    expect(() => selectByPaymentProvider('stripe' as PaymentProviderName, impls)).toThrow(/PAYMENT_PROVIDER/);
  });

  it('o provedor desligado nunca cobra, estorna nem aceita webhook', async () => {
    const provider = new DisabledPaymentProvider();
    await expect(provider.createPayment()).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_NOT_CONFIGURED' });
    await expect(provider.refund()).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_NOT_CONFIGURED' });
    expect(() => provider.verifyWebhook()).toThrow();
    await expect(provider.getPayment()).resolves.toBeNull();
  });
});
