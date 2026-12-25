import { fireEvent, screen } from '@testing-library/react-native';
import VerifyEmailScreen from '../app/(auth)/verify-email';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { useLocalSearchParams: jest.Mock };

const mockCorrect = jest.fn();
jest.mock('../src/api/auth-api', () => ({
  changeUnverifiedEmail: (...a: unknown[]) => mockCorrect(...a),
  confirmEmail: jest.fn(),
  resendCode: jest.fn(),
}));

beforeEach(async () => {
  jest.clearAllMocks();
  mockCorrect.mockReset();
  expoRouter.useLocalSearchParams.mockReturnValue({ mode: 'correct' });
  await sessionStore.clear();
  await sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: false } });
});

async function submit() {
  await renderScreen(<VerifyEmailScreen />);
  await fireEvent.changeText(screen.getByTestId('auth.email-correct-new-input'), 'outra@x.com');
  await fireEvent.changeText(screen.getByTestId('auth.email-correct-password-input'), 'senha-segura-123');
  await fireEvent.press(screen.getByTestId('auth.email-correct-submit'));
}

describe('Corrigir e-mail (E5c)', () => {
  it('403 NOT_INVITED no teste fechado: diz que o endereço não está no convite, não fala em conexão (SEC-245)', async () => {
    mockCorrect.mockRejectedValue(new ApiError({ kind: 'problem', status: 403, code: 'NOT_INVITED' }));
    await submit();
    expect(await screen.findByText('O teste é fechado. Use o e-mail do seu convite ou fale com quem convidou você.')).toBeOnTheScreen();
    expect(screen.queryByText(/Não conseguimos entrar|Conecte-se/)).toBeNull();
    expect(screen.getByTestId('auth.email-correct-new-input').props.value).toBe('outra@x.com');
  });

  it.each([
    [48, 'Aguarde 1 minuto e tente de novo.'],
    [1800, 'Muitas tentativas. Tente de novo em 30 minutos.'],
  ])('429 com Retry-After %s: diz quanto esperar (DEC-167)', async (retryAfter, text) => {
    mockCorrect.mockRejectedValue(new ApiError({ kind: 'problem', status: 429, code: 'RATE_LIMITED', retryAfter }));
    await submit();
    expect(await screen.findByText(text)).toBeOnTheScreen();
  });

  it('a tela do código oferece "Corrigir e-mail" (spec §6.5)', async () => {
    expoRouter.useLocalSearchParams.mockReturnValue({});
    await renderScreen(<VerifyEmailScreen />);
    expect(screen.getByRole('button', { name: 'Corrigir e-mail' })).toBeOnTheScreen();
  });
});
