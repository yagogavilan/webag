import { fireEvent, screen } from '@testing-library/react-native';
import TestOrdersPrivacyScreen from '../app/privacy/test-orders';
import { renderScreen } from '../src/test/render';

const router = (jest.requireMock('expo-router') as { __router: { push: jest.Mock } }).__router;

describe('Textos de privacidade do teste (DEC-159)', () => {
  it('diz o telefone na retirada, o bloqueio por loja, como pedir revisão e leva à política', async () => {
    await renderScreen(<TestOrdersPrivacyScreen />);
    expect(screen.getByText(/na entrega e também na retirada, só enquanto o pedido está aberto/)).toBeOnTheScreen();
    expect(screen.getByText(/bloqueiam novos pedidos só naquela loja/)).toBeOnTheScreen();
    expect(screen.getByText(/toque em "Pedir revisão"/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('privacy.test-orders-policy'));
    expect(router.push).toHaveBeenCalledWith('/legal/privacy');
  });
});
