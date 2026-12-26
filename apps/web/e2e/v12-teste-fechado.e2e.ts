import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { FAKE_API, login, loginLojista, seedMerchant, seedStoreInReview } from './helpers';

/** v1.2 (ADR-021): teste fechado sem pagamento no app, no admin e no painel do lojista (API falsa, contrato 0.6/0.7). */
async function post<T = { id: string }>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${FAKE_API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return (await response.json()) as T;
}

/** Espera o recorte fechar e o envio terminar: até lá o diálogo do recorte cobre o formulário (BUG-063). */
async function cropAndUpload(page: Page) {
  await page.getByRole('button', { name: 'Usar recorte' }).click();
  await expect(page.getByRole('dialog', { name: /^Recortar/ })).toBeHidden();
  await expect(page.getByText('Trocar imagem')).toBeVisible();
}

/** PNG cinza do tamanho pedido (o banner exige pelo menos 800 x 400). */
function png(width: number, height: number): { name: string; mimeType: string; buffer: Buffer } {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data: Buffer) => (data.reduce((c, byte) => (table[(c ^ byte) & 0xff]! ^ (c >>> 8)) >>> 0, 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(body));
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const pixels = Buffer.alloc((width + 1) * height, 180);
  for (let row = 0; row < height; row += 1) pixels[row * (width + 1)] = 0;
  return { name: 'banner.png', mimeType: 'image/png', buffer: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]) };
}

test.describe('Admin no teste fechado', () => {
  test.beforeEach(async () => {
    await post('/__test/reset-v12', {});
  });

  test('modo de teste à vista, flag de pagamento só leitura, convidado adicionado, versão do app e comissão simulada', async ({ page }) => {
    await login(page, 'admin@webag.local');
    await expect(page.getByTestId('admin.modo-pagamento.card')).toContainText('Modo de teste: sem pagamento no app');

    await page.goto('/admin/flags');
    await expect(page.getByTestId('admin.flags.flag-pagamento_no_app-switch')).toBeDisabled();

    await page.goto('/admin/convidados');
    await expect(page.getByTestId('admin.convidados.empty')).toBeVisible();
    await page.getByTestId('admin.convidados.name').fill('Amigo Um');
    await page.getByTestId('admin.convidados.email').fill('amigo@exemplo.com');
    await page.getByTestId('admin.convidados.add').click();
    await expect(page.getByText('Ainda não confirmou')).toBeVisible();
    await post('/__test/claim-guest', { email: 'amigo@exemplo.com' });
    await page.reload();
    await expect(page.getByText('E-mail confirmado')).toBeVisible();
    await expect(page.getByText(/confirmou em \d/)).toBeVisible();

    await page.goto('/admin/versao-app');
    await page.getByTestId('admin.versao-app.edit-android').click();
    await page.getByTestId('admin.versao-app.min').fill('1.0.0');
    await page.getByTestId('admin.versao-app.url').fill('https://play.google.com/store/apps/details?id=br.com.webag');
    await page.getByTestId('admin.versao-app.reason').fill('Primeira versão do teste');
    await page.getByTestId('admin.versao-app.confirm').click();
    await expect(page.getByTestId('admin.versao-app.card-android')).toContainText('1.0.0');

    await page.goto('/admin/financeiro');
    await expect(page.getByTestId('admin.financeiro-admin.kpi-simulated')).toContainText('26,97');
    await expect(page.getByTestId('admin.financeiro-admin.kpi-real')).toContainText('0,00');
    const download = page.waitForEvent('download');
    await page.getByTestId('admin.financeiro-admin.export').click();
    expect((await download).suggestedFilename()).toMatch(/^comissao-.*\.csv$/);
  });

  test('loja sem localização não é aprovada; informar latitude e longitude libera (DEC-157)', async ({ page }) => {
    const store = await post<{ id: string; name: string; documents: string[] }>('/__test/seed-store', { name: `Sem Ponto ${Date.now() % 10_000}`, noLocation: true });
    await login(page, 'operacao@webag.local');
    await page.goto(`/admin/lojas/${store.id}`);
    for (const id of store.documents) {
      await page.getByTestId(`admin.caso.doc-thumb-${id}`).click();
      await expect(page.getByTestId('admin.caso.doc-image')).toBeVisible();
    }
    await page.getByTestId('admin.caso.check-all').click();
    await expect(page.getByTestId('admin.caso.approve')).toBeDisabled();
    await expect(page.getByTestId('admin.caso.approve-help')).toContainText('localização');

    await page.getByTestId('admin.local-loja.lat').fill('-23.2817');
    await page.getByTestId('admin.local-loja.lng').fill('-46.7442');
    await page.getByTestId('admin.local-loja.reason').fill('Conferido no mapa');
    await page.getByTestId('admin.local-loja.save').click();
    await expect(page.getByTestId('admin.local-loja.state')).toHaveText('Definida');
    await expect(page.getByTestId('admin.caso.approve')).toBeEnabled();
  });

  test('"Usar minha localização" preenche os campos (a permissão do navegador é liberada só nos painéis)', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -23.2817, longitude: -46.7442 });
    const store = await seedStoreInReview(`Loja GPS ${Date.now() % 10_000}`);
    await login(page, 'operacao@webag.local');
    await page.goto(`/admin/lojas/${store.id}`);
    await page.getByTestId('admin.local-loja.locate').click();
    await expect(page.getByTestId('admin.local-loja.lat')).toHaveValue('-23.281700');
  });

  test('banner: recorta, publica, aparece no ar na prévia do celular', async ({ page }) => {
    await login(page, 'operacao@webag.local');
    await page.goto('/admin/banners');
    await page.getByTestId('admin.banners.new-banner').click();
    await page.getByTestId('admin.banners.image-upload').setInputFiles(png(600, 300));
    await expect(page.getByText(/A imagem tem 600 x 300/)).toBeVisible();
    await page.getByTestId('admin.banners.image-upload').setInputFiles(png(1200, 600));
    await cropAndUpload(page);
    await page.getByTestId('admin.banners.title-input').fill('Semana do bairro');
    // Como a pessoa faz: clica no rótulo visível (o rádio em si é escondido).
    await page.getByTestId('admin.banners.form').getByText('Sem destino').click();
    await expect(page.getByTestId('admin.banners.dest-none')).toBeChecked();
    await page.getByTestId('admin.banners.end-input').fill('2099-12-31T23:00');
    await page.getByTestId('admin.banners.submit').click();
    await page.getByTestId('admin.banners.publish-confirm').click();
    await expect(page.getByTestId('admin.banners.live-count')).toContainText('1 de 6 no ar');
    await page.getByTestId('admin.banners.phone-preview').click();
    await expect(page.getByTestId('admin.banners.phone-dialog').getByRole('img', { name: 'Semana do bairro' })).toBeVisible();
    await page.getByTestId('admin.banners.phone-dialog').getByRole('button', { name: 'Fechar' }).click();
    await page.getByRole('button', { name: 'Duplicar Semana do bairro' }).click();
    await expect(page.getByText('Semana do bairro (cópia)')).toBeVisible();
    await expect(page.getByTestId('admin.banners.live-count')).toContainText('1 de 6 no ar');
  });

  test('página de promoção: publica e cria o banner que leva a ela', async ({ page }) => {
    await login(page, 'operacao@webag.local');
    await page.goto('/admin/banners');
    await page.getByTestId('admin.banners.tab-promo').click();
    await expect(page.getByTestId('admin.promocoes.empty')).toBeVisible();
    await post('/__test/seed-merchant', { name: 'Loja da Campanha', direct: true });
    await page.getByTestId('admin.banners.new-promo').click();
    await page.getByTestId('admin.promocoes.image-upload').setInputFiles(png(1200, 600));
    await cropAndUpload(page);
    await page.getByTestId('admin.promocoes.title-input').fill('Volta às aulas');
    await page.getByTestId('admin.promocoes.search').fill('Campanha');
    await page.getByRole('button', { name: /^Escolher Loja da Campanha/ }).first().click();
    await page.getByTestId('admin.promocoes.submit').click();
    await page.getByTestId('admin.banners.promo-published-banner').click();
    await expect(page.getByTestId('admin.banners.dest-promo')).toBeChecked();
    await page.getByTestId('admin.banners.image-upload').setInputFiles(png(1200, 600));
    await cropAndUpload(page);
    await page.getByTestId('admin.banners.submit').click();
    await page.getByTestId('admin.banners.publish-confirm').click();
    await expect(page.getByTestId('admin.banners.live-count')).toContainText('1 de 6 no ar');
  });

  test('cliente bloqueado: operação desbloqueia com motivo', async ({ page }) => {
    await login(page, 'operacao@webag.local');
    await page.goto('/admin/usuarios/c0000000-0000-4000-8000-000000000003');
    await expect(page.getByTestId('admin.bloqueio-teste.state')).toHaveText('Bloqueado para pedir');
    await page.getByTestId('admin.bloqueio-teste.unblock').click();
    await expect(page.getByTestId('admin.bloqueio-teste.reason')).toHaveAccessibleDescription(/Não escreva dados pessoais/);
    await page.getByTestId('admin.bloqueio-teste.reason').fill('Falha da loja');
    await page.getByTestId('admin.bloqueio-teste.confirm').click();
    await expect(page.getByTestId('admin.bloqueio-teste.state')).toHaveText('Pode pedir');
    // O registro aparece na aba Desbloqueados da lista de bloqueados.
    await page.goto('/admin/clientes');
    await page.getByTestId('admin.clientes.tab-unblocked').click();
    const unblocked = page.getByRole('list', { name: 'Clientes desbloqueados' }).getByRole('listitem').first();
    await expect(unblocked).toContainText('Ana C.');
    await expect(unblocked).toContainText('Falha da loja');
    await expect(unblocked).toContainText('2 faltas deixaram de contar');
    // DEC-165: o suporte também vê o desbloqueio feito por outra pessoa.
    await page.context().clearCookies();
    await login(page, 'suporte@webag.local');
    await page.goto('/admin/clientes');
    await page.getByTestId('admin.clientes.tab-unblocked').click();
    await expect(page.getByRole('list', { name: 'Clientes desbloqueados' })).toContainText('Ana C.');
    await expect(page.getByText(/só os desbloqueios feitos por você/)).toHaveCount(0);
  });
});

test.describe('Lojista no teste fechado', () => {
  test('pedido sem pagamento: sai para entrega, conclui com o código do cliente e vê o resultado simulado', async ({ page }) => {
    const merchant = await post<{ email: string; password: string; storeId: string }>('/__test/seed-merchant', { name: 'Moda Morato', direct: true });
    const order = await post('/__test/seed-order', { storeId: merchant.storeId, direct: true });
    await loginLojista(page, merchant.email, merchant.password);
    await page.goto('/lojista/pedidos');
    await page.getByTestId('lojista.alert.accept').click();
    await expect(page.getByTestId('lojista.alert.modal')).toBeHidden();

    const card = page.getByTestId(`lojista.orders.card-${order.id}-test`);
    await expect(card).toHaveText('Pedido de teste: não cobrar');
    await expect(page.getByText('Pago no app')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /A entregar/ })).toBeVisible();

    // DEC-169: enquanto o pedido está aberto, o extrato mostra a linha zerada e diz por quê.
    await page.goto('/lojista/financeiro');
    await page.getByTestId('lojista.financeiro.tab-statement').click();
    const row = page.getByTestId(`lojista.financeiro.payment-${order.id}`);
    await expect(row).toContainText('Ainda não conta');
    await expect(row).toContainText('Passa a contar quando o pedido for entregue.');
    await expect(row).not.toContainText('85,91');
    await page.goto('/lojista/pedidos');

    const next = page.getByTestId(`lojista.orders.card-${order.id}-next`);
    await expect(next).toHaveText('Iniciar separação');
    await next.click();
    await expect(next).toHaveText('Saiu para entrega');
    await next.click();
    await expect(next).toHaveText('Confirmar entrega');
    await expect(page.getByTestId(`lojista.orders.card-${order.id}-absent`)).toBeVisible();
    await next.click();
    const code = page.getByTestId('lojista.order.complete-dialog');
    await code.getByLabel('Dígito 1 de 4').pressSequentially('1111');
    await expect(code).toContainText('Código errado. Peça o código que aparece no app do cliente.');
    await code.getByLabel('Dígito 1 de 4').pressSequentially('4321');
    await expect(code).toBeHidden();

    await page.goto('/lojista/financeiro');
    await expect(page.getByTestId('lojista.financeiro.kpi-result')).toContainText('85,91');
    await expect(page.getByText('Simulada, não cobrada').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vendas do teste' })).toBeVisible();
    await expect(page.getByText(/Mercado Pago/)).toHaveCount(0);
    // DEC-161: o extrato separa as vendas do teste das reais.
    await page.getByTestId('lojista.financeiro.tab-statement').click();
    await expect(page.getByTestId('lojista.financeiro.statement-direct')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId(`lojista.financeiro.payment-${order.id}`)).toContainText('Simulado');
    await page.getByTestId('lojista.financeiro.statement-in_app').click();
    await expect(page.getByTestId('lojista.financeiro.statement-empty')).toHaveText('Sem vendas reais neste período.');
  });

  test('política de trocas no teste: prévia sem "Coleta em casa" e sem campo de taxa (spec §6.6)', async ({ page }) => {
    const direct = await post<{ email: string; password: string }>('/__test/seed-merchant', { name: 'Loja das Trocas', direct: true });
    await loginLojista(page, direct.email, direct.password);
    await page.goto('/lojista/loja');
    await expect(page.getByTestId('lojista.minha-loja.item-exchange')).not.toContainText('coleta');
    await page.goto('/lojista/loja/trocas');
    await expect(page.getByTestId('lojista.trocas.preview')).toContainText('Troca por tamanho ou cor em até 7 dias. O cliente leva o produto à loja.');
    await expect(page.getByTestId('lojista.trocas.preview')).not.toContainText('Coleta em casa');
    await expect(page.getByTestId('lojista.trocas.no-pickup')).toContainText('No período de teste não há coleta em casa.');
    await expect(page.getByTestId('lojista.trocas.pickup-fee-input')).toHaveCount(0);
  });

  test('trocar e-mail no teste fechado: endereço fora do convite tem mensagem própria (SEC-245)', async ({ page }) => {
    await page.goto('/lojista/cadastro');
    await page.getByTestId('lojista.signup.name-input').fill('Marcos Silva');
    await page.getByTestId('lojista.signup.email-input').fill(`convite-${Date.now()}@casabela.test`);
    await page.getByTestId('lojista.signup.phone-input').fill('11987654321');
    await page.getByTestId('lojista.signup.password-input').fill('Webag-Lojista-2026!');
    await page.getByTestId('lojista.signup.password-confirm-input').fill('Webag-Lojista-2026!');
    await page.getByTestId('lojista.signup.terms-checkbox').check();
    await page.getByTestId('lojista.signup.submit').click();
    await page.getByTestId('lojista.signup.otp-change-email').click();
    const dialog = page.getByTestId('lojista.signup.change-email-dialog');
    await dialog.getByTestId('lojista.signup.change-email-input').fill('alguem@fora.test');
    await dialog.getByLabel('Sua senha', { exact: true }).fill('Webag-Lojista-2026!');
    await dialog.getByTestId('lojista.signup.change-email-submit').click();
    await expect(dialog).toContainText('O teste é fechado. Use o e-mail do seu convite');
    await expect(dialog).not.toContainText('Senha incorreta');
  });

  test('celular 390 px: o painel da loja no teste não pede Mercado Pago', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const merchant = await seedMerchant('Casa Bela');
    const direct = await post<{ email: string; password: string }>('/__test/seed-merchant', { name: 'Loja Direta', direct: true });
    expect(merchant.storeId).toBeTruthy();
    await loginLojista(page, direct.email, direct.password);
    await expect(page.getByTestId('lojista.inicio.status-card')).toBeVisible();
    await expect(page.getByText(/Mercado Pago/)).toHaveCount(0);
  });
});
