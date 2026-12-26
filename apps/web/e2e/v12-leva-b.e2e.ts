import { expect, test } from '@playwright/test';
import { FAKE_API, login, loginLojista } from './helpers';

/** v1.2, leva B: notificações das lojas, páginas de promoção, novidades do lojista, bloqueados e relatório do teste (API falsa). */
async function post<T = { id: string }>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${FAKE_API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return (await response.json()) as T;
}

type Merchant = { email: string; password: string; storeId: string };

test.describe('Notificações e novidades', () => {
  test.beforeEach(async () => {
    await post('/__test/reset-v12', {});
  });

  test('o admin liga o envio com limites e o lojista envia: conta 1 e vê quem ativou', async ({ page, browser }) => {
    const merchant = await post<Merchant>('/__test/seed-merchant', { name: `Avisos ${Date.now() % 100_000}`, direct: true });

    await login(page, 'admin@webag.local');
    await page.goto(`/admin/notificacoes/${merchant.storeId}`);
    await expect(page.getByTestId('admin.notificacoes.fresh')).toContainText('Loja nova começa com o envio desligado');
    await page.getByTestId('admin.notificacoes.switch').click();
    await expect(page.getByTestId('admin.notificacoes.state')).toHaveText('Pode enviar');
    await page.getByTestId('admin.notificacoes.limit-perDay').fill('3');
    await page.getByTestId('admin.notificacoes.limit-save').click();
    await expect(page.getByTestId('admin.notificacoes.limit-perDay')).toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('admin.notificacoes.limit-perDay').fill('2');
    await page.getByTestId('admin.notificacoes.limit-save').click();
    await expect(page.getByTestId('admin.notificacoes.usage-day')).toContainText('0 de 2 usados');
    await expect(page.getByTestId('admin.notificacoes.changes')).toContainText('Por dia');

    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const shop = await context.newPage();
    await loginLojista(shop, merchant.email, merchant.password);
    await shop.goto('/lojista/novidades');
    await expect(shop.getByTestId('lojista.novidades.counter-day')).toContainText('0 de 2 usados');
    await shop.getByTestId('lojista.novidades.text').fill('Coleção nova chegou');
    await shop.getByTestId('lojista.novidades.accept').check();
    await shop.getByTestId('lojista.novidades.submit').click();
    await shop.getByTestId('lojista.novidades.confirm').click();
    await expect(shop.getByTestId('lojista.novidades.counter-day')).toContainText('1 de 2 usados');
    // Três contadores lado a lado também em 360 px.
    const boxes = await Promise.all(['day', 'week', 'month'].map((id) => shop.getByTestId(`lojista.novidades.counter-${id}`).boundingBox()));
    expect(new Set(boxes.map((box) => Math.round(box!.y))).size).toBe(1);

    await shop.getByTestId('lojista.novidades.tab-followers').click();
    await expect(shop).toHaveURL(/\/lojista\/novidades\/inscritos$/);
    await expect(shop.getByText('Mariana · Jardim Alegria')).toBeVisible();
    await expect(shop.getByText('Diego · Bairro não informado')).toBeVisible();
    await shop.getByTestId('lojista.novidades.tab-sent').click();
    await expect(shop.getByText(/Recebida por 2/)).toBeVisible();
    await context.close();

    await page.reload();
    await page.getByRole('button', { name: 'Remover aviso' }).click();
    await page.getByTestId('admin.notificacoes.remove-reason-spam').check();
    await page.getByTestId('admin.notificacoes.remove-confirm').click();
    await expect(page.getByText(/removida pelo Webag/)).toBeVisible();
  });

  test('envio desligado: o lojista publica só na página; Operação só vê os limites', async ({ page, browser }) => {
    const merchant = await post<Merchant>('/__test/seed-merchant', { name: `Desligada ${Date.now() % 100_000}`, direct: true });
    await loginLojista(page, merchant.email, merchant.password);
    await page.goto('/lojista/novidades');
    await expect(page.getByTestId('lojista.novidades.push-off')).toContainText('Quem liga a notificação é a Webag');
    await page.getByTestId('lojista.novidades.text').fill('Chegou estoque novo');
    await page.getByTestId('lojista.novidades.accept').check();
    await page.getByTestId('lojista.novidades.submit').click();
    await expect(page.getByText('Publicada na página da loja.')).toBeVisible();

    const context = await browser.newContext();
    const admin = await context.newPage();
    await login(admin, 'operacao@webag.local');
    await admin.goto('/admin/notificacoes');
    await expect(admin.getByTestId('admin.notificacoes.read-only')).toBeVisible();
    await expect(admin.getByTestId(`admin.notificacoes.row-${merchant.storeId}-switch`)).toBeDisabled();
    await context.close();
  });

  test('clientes bloqueados e números do teste com CSV', async ({ page }) => {
    await login(page, 'operacao@webag.local');
    await page.goto('/admin/clientes');
    await expect(page.getByText('Moda Morato (2 faltas)')).toBeVisible();
    await page.getByRole('button', { name: 'Desbloquear' }).click();
    await page.getByTestId('admin.clientes.reason').fill('Falha da loja');
    await page.getByTestId('admin.clientes.confirm').click();
    await expect(page.getByTestId('admin.clientes.empty')).toBeVisible();

    await page.goto('/admin/relatorios');
    await expect(page.getByTestId('admin.teste.table')).toContainText('Moda Morato');
    const download = page.waitForEvent('download');
    await page.getByTestId('admin.teste.export').click();
    expect((await download).suggestedFilename()).toMatch(/^teste-webag-.*\.csv$/);
  });
});
