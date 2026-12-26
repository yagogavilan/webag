import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, path, renderPanel } from '../../../test/render';
import { BannersPage } from './banners-page';
import { itemSummary, promoStatus } from './promo-pages';

afterEach(() => vi.unstubAllGlobals());
const page = (data: object[]) => ({ data, nextCursor: null });
const PAST = new Date(Date.now() - 86_400_000).toISOString();
const promo = (over: object = {}) => ({ id: 'p1', title: 'Volta às aulas', text: 'Tudo para a escola', imageAssetId: 'a1', image: { urls: { '640': 'https://files.test/p.webp' } }, cityId: null, startsAt: PAST, endsAt: null, active: true, live: true, items: [{ type: 'store', id: 's1', name: 'Moda Morato', available: true }, { type: 'product', id: 'x1', name: 'Mochila', available: false }], ...over });

describe('página de promoção (WB-412)', () => {
  it('estado e resumo em texto', () => {
    const now = Date.now();
    expect(promoStatus(promo(), now)).toBe('live');
    expect(promoStatus(promo({ live: false }), now)).toBe('empty');
    expect(promoStatus(promo({ active: false }), now)).toBe('inactive');
    expect(promoStatus(promo({ endsAt: PAST }), now)).toBe('ended');
    expect(itemSummary([{ type: 'store' }, { type: 'product' }, { type: 'product' }])).toBe('1 loja, 2 produtos');
  });

  it('lista, pausa e abre o banner já apontando para a página', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/promo-pages/p1' && init.method === 'PATCH' ? json(promo({ active: false })) : undefined),
      (url) => (path(url) === 'admin/promo-pages' ? json(page([promo()])) : undefined),
      () => json(page([])),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<BannersPage />);
    await userEvent.click(await screen.findByTestId('admin.banners.tab-promo'));
    const row = await screen.findByTestId('admin.promocoes.row-p1');
    expect(row).toHaveTextContent('1 loja, 1 produto');
    expect(row).toHaveTextContent('1 item indisponível');
    await userEvent.click(screen.getByTestId('admin.promocoes.row-p1-switch'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PATCH')).toBe(true));
    await userEvent.click(screen.getByTestId('admin.promocoes.row-p1-banner'));
    expect(screen.getByTestId('admin.banners.title-input')).toHaveValue('Volta às aulas');
    expect(screen.getByTestId('admin.banners.dest-promo')).toBeChecked();
    expect(screen.queryByTestId('admin.banners.dest-campaign')).not.toBeInTheDocument();
  });

  it('sem título, imagem e item não publica; a busca escolhe loja e produto e não deixa repetir', async () => {
    const { impl, calls } = mockFetch(
      (url) => (path(url) === 'admin/stores' ? json(page([{ id: 's1', name: 'Moda Morato' }])) : undefined),
      (url) => (path(url) === 'admin/products' ? json(page([{ id: 'x1', name: 'Mochila', storeName: 'Moda Morato' }])) : undefined),
      () => json(page([])),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<BannersPage />);
    await userEvent.click(await screen.findByTestId('admin.banners.tab-promo'));
    expect(await screen.findByTestId('admin.promocoes.empty')).toHaveTextContent('Monte uma página com produtos ou lojas');
    await userEvent.click(screen.getByTestId('admin.banners.new-promo'));
    await userEvent.click(screen.getByTestId('admin.promocoes.submit'));
    expect(screen.getByText('Escolha a imagem da página.')).toBeInTheDocument();
    expect(screen.getByText('Escreva o título da página.')).toBeInTheDocument();
    expect(screen.getByText('Escolha pelo menos 1 produto ou loja.')).toBeInTheDocument();
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
    await userEvent.type(screen.getByTestId('admin.promocoes.search'), 'mo');
    await userEvent.click(await screen.findByTestId('admin.promocoes.add-s1'));
    await userEvent.click(await screen.findByTestId('admin.promocoes.add-x1'));
    expect(screen.getByTestId('admin.promocoes.add-x1')).toBeDisabled();
    expect(screen.getByTestId('admin.promocoes.chosen-count')).toHaveTextContent('1 loja, 1 produto');
    await userEvent.click(screen.getByTestId('admin.promocoes.take-s1'));
    expect(screen.getByTestId('admin.promocoes.chosen-count')).toHaveTextContent('0 lojas, 1 produto');
  });
});
