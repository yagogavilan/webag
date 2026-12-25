import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, renderPanel } from '../../../test/render';
import { EmailCodeStep } from './email-code-step';

afterEach(() => vi.unstubAllGlobals());

async function correct(status: number, code: string) {
  const onEmailChanged = vi.fn();
  vi.stubGlobal('fetch', mockFetch(() => json({ type: 'about:blank', title: code, status, code }, status)).impl);
  renderPanel(<EmailCodeStep email="loja@exemplo.com" onVerified={vi.fn()} onEmailChanged={onEmailChanged} />);
  await userEvent.click(screen.getByTestId('lojista.signup.otp-change-email'));
  await userEvent.type(screen.getByTestId('lojista.signup.change-email-input'), 'outro@exemplo.com');
  await userEvent.type(screen.getByLabelText('Sua senha'), 'senha-segura-123');
  await userEvent.click(screen.getByTestId('lojista.signup.change-email-submit'));
  return onEmailChanged;
}

describe('trocar e-mail no cadastro do lojista', () => {
  it('403 NOT_INVITED (teste fechado) não vira "Senha incorreta" nem "Sem conexão" (SEC-245)', async () => {
    const onEmailChanged = await correct(403, 'NOT_INVITED');
    expect(await screen.findByText('O teste é fechado. Use o e-mail do seu convite ou fale com quem convidou você.')).toBeInTheDocument();
    expect(screen.queryByText(/Senha incorreta|Sem conexão/)).not.toBeInTheDocument();
    expect(onEmailChanged).not.toHaveBeenCalled();
  });
});
