import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { FAKE_API, loginLojista, seedMerchant } from './helpers';

/** Regressões do G4 v1.2 no painel da loja: recusa pelo alerta de pedido novo (BUG-057) e CSV do extrato (BUG-058). */
async function seedOrder(storeId: string, extra: Record<string, unknown> = {}): Promise<{ id: string }> {
  const response = await fetch(`${FAKE_API}/__test/seed-order`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ storeId, ...extra }) });
  if (!response.ok) throw new Error(`seed-order: ${response.status}`);
  return (await response.json()) as { id: string };
}

/** O botão precisa estar inteiro na janela (rolando na vertical, se preciso) e receber o clique no próprio centro. */
async function expectReachable(page: Page, button: Locator) {
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeInViewport({ ratio: 1 });
  const hit = await button.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  });
  expect(hit, `centro coberto em ${JSON.stringify(page.viewportSize())}`).toBe(true);
}

// 640x450 = 1280x900 com zoom de 200%; 320x256 = 1280x1024 com zoom de 400% (reflow, WCAG 1.4.10).
const VIEWPORTS = [
  { width: 320, height: 256 },
  { width: 320, height: 640 },
  { width: 360, height: 740 },
  { width: 640, height: 450 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
  { width: 1920, height: 1080 },
];

test.describe('Alerta de pedido novo: recusar (BUG-057)', () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
    test(`recusa o pedido pelo alerta até o fim em ${viewport.width} px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const merchant = await seedMerchant('Casa Bela');
      await seedOrder(merchant.storeId);
      await loginLojista(page, merchant.email, merchant.password);
      await page.goto('/lojista/pedidos');

      const alert = page.getByTestId('lojista.alert.modal');
      await expect(alert).toBeVisible();
      const reject = page.getByTestId('lojista.alert.reject');
      await expectReachable(page, reject);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/lojista-alerta-${viewport.width}x${viewport.height}.png` });
      await reject.click();
      await page.getByTestId(/^lojista\.reject\.reason-/).first().click();
      await expectReachable(page, alert.getByRole('button', { name: 'Voltar' }));
      const submit = page.getByTestId('lojista.reject.submit');
      await expectReachable(page, submit);
      const refused = page.waitForResponse((r) => r.url().endsWith('/refuse') && r.request().method() === 'POST');
      await submit.click();
      expect((await refused).status()).toBe(200);
      await expect(alert).toBeHidden();
    });
  }

  test('as duas ações (e o topo do alerta) são alcançáveis de 320 a 1920 px, inclusive com zoom', async ({ page }) => {
    const merchant = await seedMerchant('Casa Bela');
    await seedOrder(merchant.storeId);
    await loginLojista(page, merchant.email, merchant.password);
    await page.goto('/lojista/pedidos');
    const alert = page.getByTestId('lojista.alert.modal');
    await expect(alert).toBeVisible();

    const measure = async () => {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const button of await alert.getByRole('button').all()) await expectReachable(page, button);
        const title = alert.getByRole('heading');
        await title.scrollIntoViewIfNeeded();
        await expect(title).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    };
    await measure();
    await page.getByTestId('lojista.alert.reject').click();
    await measure();
  });
});

test.describe('Extrato da loja: exportar CSV (BUG-058)', () => {
  test('o botão baixa o arquivo pelo proxy, com BOM para o Excel', async ({ page }) => {
    const merchant = await seedMerchant('Casa Bela');
    await loginLojista(page, merchant.email, merchant.password);
    await page.goto('/lojista/financeiro');
    await page.getByTestId('lojista.financeiro.tab-statement').click();
    const download = page.waitForEvent('download');
    await page.getByTestId('lojista.financeiro.export').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^extrato-(teste|vendas-reais)-\d{4}-\d{2}-\d{2}-a-\d{4}-\d{2}-\d{2}\.csv$/);
    const content = await readFile(await file.path(), 'utf-8');
    expect(content.startsWith('\uFEFFpedido;pago_em;')).toBe(true);
  });
});
