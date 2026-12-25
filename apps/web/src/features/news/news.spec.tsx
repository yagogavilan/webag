import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NoticeQuota } from '@/lib/api/store-notices';
import { fakeStore, renderLojista, storeHandlers } from '../../../test/lojista';
import { json, mockFetch } from '../../../test/render';
import { FollowersPage } from './followers-page';
import { blockedMessage, releaseLabel, windowStatus } from './quota';
import { SendNewsPage } from './send-page';
import { SentNewsPage, noticeStatusLabel } from './sent-page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/lojista/novidades' }));
afterEach(() => vi.unstubAllGlobals());

const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
const quota = (over: Partial<NoticeQuota> = {}): NoticeQuota => ({
  state: 'available',
  followers: 38,
  offerTermsAccepted: true,
  sendWindow: { from: '09:00', to: '20:00', open: true, nextSendAt: new Date().toISOString() },
  referenceDay: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()),
  day: { used: 0, limit: 1, releasesAt: tomorrow },
  week: { used: 1, limit: 2, releasesAt: tomorrow },
  month: { used: 1, limit: 8, releasesAt: tomorrow },
  ...over,
});
const store = fakeStore({ status: 'approved', step: 4, name: 'Moda Morato' });
const url = (suffix: string) => `/api/proxy/lojista/stores/s1/${suffix}`;
const notice = (over: object = {}) => ({ id: 'n1', text: 'Coleção nova', image: null, status: 'sent', createdAt: '2026-12-25T13:00:00Z', scheduledFor: null, publishedAt: '2026-12-25T13:00:00Z', expiresAt: null, recipients: 37, removedAt: null, removedBy: null, removalReason: null, authorName: 'Marcos', ...over });

function server(current: NoticeQuota, extra: Parameters<typeof mockFetch> = []) {
  const mock = mockFetch(...extra, ...storeHandlers(store), (u) => (u.pathname === url('notice-quota') ? json(current) : undefined));
  vi.stubGlobal('fetch', mock.impl);
  return mock;
}

describe('contadores (WB-414 C2/C3)', () => {
  it('estado de cada janela e a mensagem de bloqueio citam o que libera mais tarde', () => {
    const now = Date.now();
    expect(windowStatus(quota(), 'day', now)).toBe('1 envio livre');
    const full = quota({ state: 'limit_reached', day: { used: 1, limit: 1, releasesAt: tomorrow }, week: { used: 2, limit: 2, releasesAt: new Date(now + 3 * 86_400_000).toISOString() } });
    expect(windowStatus(full, 'day', now)).toBe('Limite de hoje atingido. Libera amanhã');
    expect(windowStatus(full, 'month', now)).toBe('Parado: limite de hoje atingido');
    expect(blockedMessage(full, now)).toMatch(/^Limite da semana atingido \(2 de 2\)\. Libera em \d{2}\/\d{2}\. Seu texto fica guardado\.$/);
    expect(releaseLabel(tomorrow, now)).toBe('amanhã');
    expect(blockedMessage(quota(), now)).toBeNull();
  });

  it('situação de cada envio em texto', () => {
    expect(noticeStatusLabel(notice() as never)).toBe('Recebida por 37');
    expect(noticeStatusLabel(notice({ status: 'cancelled' }) as never)).toBe('Cancelada, não contou');
    expect(noticeStatusLabel(notice({ removedAt: '2026-12-25T14:00:00Z', removedBy: 'admin', removalReason: 'spam' }) as never)).toBe('Removida pelo Webag: Spam');
  });
});

describe('Novidades: enviar (WB-414)', () => {
  it('confirma antes, envia com Idempotency-Key, aceite no primeiro envio e limpa o texto', async () => {
    const { calls } = server(quota({ offerTermsAccepted: false }), [(u, init) => (u.pathname === url('notices') && init.method === 'POST' ? json(notice(), 201) : undefined)]);
    renderLojista(<SendNewsPage />);
    const submit = await screen.findByTestId('lojista.novidades.submit');
    expect(submit).toHaveTextContent('Enviar para 38 clientes');
    expect(screen.getByTestId('lojista.novidades.counter-week')).toHaveTextContent('1 de 2 usados');
    await userEvent.click(submit);
    expect(screen.getByText('Escreva a novidade.')).toBeInTheDocument();
    expect(screen.getByText('Marque que vai cumprir o que anunciar.')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('lojista.novidades.text'), 'Coleção nova');
    await userEvent.click(screen.getByTestId('lojista.novidades.accept'));
    await userEvent.click(submit);
    expect(screen.getByTestId('lojista.novidades.confirm-dialog')).toHaveTextContent('Enviar para 38 clientes?');
    await userEvent.click(screen.getByTestId('lojista.novidades.confirm'));
    await waitFor(() => expect(screen.getByTestId('lojista.novidades.text')).toHaveValue(''));
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(String(post.init.body))).toEqual({ text: 'Coleção nova', channel: 'push', acceptOfferTerms: true });
    expect((post.init.headers as Record<string, string>)['idempotency-key']).toMatch(/^aviso-/);
  });

  it('limite atingido bloqueia o botão, explica qual e mantém o texto', async () => {
    server(quota({ state: 'limit_reached', day: { used: 1, limit: 1, releasesAt: tomorrow } }));
    renderLojista(<SendNewsPage />);
    expect(await screen.findByTestId('lojista.novidades.blocked')).toHaveTextContent('Limite de hoje atingido (1 de 1). Libera amanhã.');
    await userEvent.type(screen.getByTestId('lojista.novidades.text'), 'Oferta');
    expect(screen.getByTestId('lojista.novidades.submit')).toBeDisabled();
    expect(screen.getByTestId('lojista.novidades.text')).toHaveValue('Oferta');
  });

  it('envio desligado pelo Webag: sem contadores nem prévia do push, publica só na página sem confirmar', async () => {
    const { calls } = server(quota({ state: 'disabled' }), [(u, init) => (u.pathname === url('notices') && init.method === 'POST' ? json(notice({ status: 'page_only' }), 201) : undefined)]);
    renderLojista(<SendNewsPage />);
    expect(await screen.findByTestId('lojista.novidades.push-off')).toHaveTextContent('Quem liga a notificação é a Webag.');
    expect(screen.queryByTestId('lojista.novidades.counter-day')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lojista.novidades.preview-push')).not.toBeInTheDocument();
    await userEvent.type(screen.getByTestId('lojista.novidades.text'), 'Chegou estoque');
    await userEvent.click(screen.getByTestId('lojista.novidades.submit'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'POST')!.init.body))).toEqual({ text: 'Chegou estoque', channel: 'page' });
  });

  it('fora do horário o botão agenda; recusa de link vira erro no campo e não perde o texto', async () => {
    server(quota({ sendWindow: { from: '09:00', to: '20:00', open: false, nextSendAt: tomorrow } }), [(u, init) => (u.pathname === url('notices') && init.method === 'POST' ? json({ code: 'VALIDATION_FAILED', title: 'x', status: 400, errors: [{ field: 'text', message: 'Tire o link ou o telefone do texto.' }] }, 400) : undefined)]);
    renderLojista(<SendNewsPage />);
    const submit = await screen.findByTestId('lojista.novidades.submit');
    expect(submit).toHaveTextContent('Agendar para amanhã às 9h');
    await userEvent.type(screen.getByTestId('lojista.novidades.text'), 'www.loja.com');
    await userEvent.click(submit);
    await userEvent.click(screen.getByTestId('lojista.novidades.confirm'));
    expect(await screen.findByText('Tire o link ou o telefone do texto.')).toBeInTheDocument();
    expect(screen.getByTestId('lojista.novidades.text')).toHaveValue('www.loja.com');
  });
});

describe('Quem ativou (WB-418) e enviadas', () => {
  it('só primeiro nome e bairro, sem exportar', async () => {
    server(quota(), [(u) => (u.pathname === url('followers') ? json({ total: 2, data: [{ firstName: 'Mariana', neighborhood: 'Jardim Alegria' }, { firstName: 'Diego', neighborhood: null }], nextCursor: null }) : undefined)]);
    renderLojista(<FollowersPage />);
    expect(await screen.findByText('Mariana · Jardim Alegria')).toBeInTheDocument();
    expect(screen.getByText('Diego · Bairro não informado')).toBeInTheDocument();
    expect(screen.getByTestId('lojista.novidades.followers-total')).toHaveTextContent('2 pessoas ativaram os avisos');
    expect(screen.queryByRole('button', { name: /exportar/i })).not.toBeInTheDocument();
  });

  it('cancela envio agendado com confirmação', async () => {
    const { calls } = server(quota(), [
      (u, init) => (u.pathname === url('notices/n1/cancel') && init.method === 'POST' ? json(notice({ status: 'cancelled' })) : undefined),
      (u) => (u.pathname === url('notices') ? json({ data: [notice({ status: 'scheduled', scheduledFor: tomorrow, recipients: 0 })], nextCursor: null }) : undefined),
    ]);
    renderLojista(<SentNewsPage />);
    await userEvent.click(await screen.findByTestId('lojista.novidades.sent-n1-cancel'));
    await userEvent.click(screen.getByTestId('lojista.novidades.sent-confirm'));
    await waitFor(() => expect(calls.some((c) => c.url.pathname === url('notices/n1/cancel'))).toBe(true));
  });

  it('funcionário não acessa', async () => {
    vi.stubGlobal('fetch', mockFetch(...storeHandlers(fakeStore({ status: 'approved', role: 'staff', permissions: ['orders'] }))).impl);
    renderLojista(<FollowersPage />);
    await waitFor(() => expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument());
    expect(screen.queryByTestId('lojista.novidades.tab-send')).not.toBeInTheDocument();
  });
});
