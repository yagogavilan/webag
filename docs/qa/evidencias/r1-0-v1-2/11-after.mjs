import { api, check, mailCode, mails, upload, state, save, summary, randomUUID, totp } from './lib.mjs';
const R = state.run; const { storeId, merchant: m, c1, c2, prod, orderId } = R;
let adm = state.admin.token;
{ const r = await api('POST', '/v1/auth/refresh', { body: { refreshToken: state.admin.refresh } }); if (r.status === 200) { adm = r.body.tokens?.accessToken ?? r.body.accessToken; state.admin.token = adm; state.admin.refresh = r.body.tokens?.refreshToken ?? r.body.refreshToken; save(); } }
const A = (mm, p, body, headers) => api(mm, p, { token: adm, body, headers });
const act = (id, a, body = {}) => api('POST', `/v1/stores/${storeId}/orders/${id}/${a}`, { token: m.token, body });

// ---------- cliente ausente, revisao, desbloqueio
for (const id of R.open.slice(0, 2)) {
  const r = await act(id, 'cancel', { reason: 'ninguem em casa', customerAbsent: true });
  check('S80', 'cliente ausente depois do tempo minimo', r.status === 200, r.body);
}
let ms = (await mails(c2.email)).map((x) => `${x.subject} | ${x.text}`);
check('S81', 'cliente avisado por e-mail da falta/bloqueio', ms.some((t) => /n[aã]o havia|ausente|ningu[eé]m|bloque/i.test(t)), ms.map((t) => t.split('|')[0]));
check('S81b', 'nenhum e-mail do modo direto diz "pago" ou "estorno"', ![...(await mails(c1.email)), ...(await mails(c2.email)), ...(await mails(m.email))].some((x) => /\bpago\b|estorn|pagamento recebido/i.test(`${x.subject} ${x.text}`)));
const cartC2 = async () => { await api('PUT', `/v1/cart/items/${prod.variantId}`, { token: c2.token, body: { quantity: 1 } }); return (await api('GET', `/v1/cart?addressId=${c2.addressId}`, { token: c2.token })).body; };
const place = async () => { const c = await cartC2(); return api('POST', '/v1/orders', { token: c2.token, body: { mode: 'delivery', addressId: c2.addressId, cartRevision: c.revision, expectedTotalCents: c.summary.total.amount, paymentMethod: 'on_delivery' }, headers: { 'idempotency-key': randomUUID() } }); };
let p = await place();
check('S82', '2 faltas na mesma loja bloqueiam o cliente nessa loja', p.status === 403 || p.status === 409 || p.status === 422, p.body);
console.log('  bloqueio:', p.status, p.body?.code, '-', p.body?.detail);
let r = await api('POST', `/v1/orders/${R.open[0]}/no-show-review`, { token: c2.token, body: { message: 'eu estava em casa' } });
check('S83', 'cliente pede revisao (LGPD art. 20)', r.status === 200, r.body);
r = await A('GET', '/v1/admin/direct-orders/blocked');
check('S84', 'admin lista o bloqueado com dados mascarados', r.status === 200 && JSON.stringify(r.body).includes(c2.id) && !JSON.stringify(r.body).includes(c2.email), r.body);
r = await A('POST', `/v1/admin/users/${c2.id}/direct-orders/unblock`, { reason: 'conferido com o cliente (smoke)' });
check('S85', 'admin desbloqueia com motivo', r.status === 200, r.body);
p = await place();
check('S86', 'apos desbloqueio o cliente volta a pedir', p.status === 201, p.body);
r = await api('GET', `/v1/admin/users/${c2.id}/direct-orders`, { token: m.token });
check('S87', 'lojista nao le historico do cliente (403)', r.status === 403, r.status);

// ---------- troca/devolucao sem dinheiro
const day = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); const period = `from=${day}&to=${day}`;
const sim = async () => (await api('GET', `/v1/stores/${storeId}/finance/summary?${period}`, { token: m.token })).body.simulated;
const opts = (await api('GET', `/v1/orders/${orderId}/exchange-options`, { token: c1.token })).body;
check('S90', 'troca no pedido entregue: sem coleta em casa e sem taxa', opts.pickupAvailable === false && opts.items[0].options.every((o) => o.pickupFee.amount === 0), opts);
r = await api('POST', `/v1/orders/${orderId}/exchanges`, { token: c1.token, body: { orderItemId: opts.items[0].orderItemId, type: 'withdrawal', method: 'drop_at_store', resolution: 'refund' }, headers: { 'idempotency-key': randomUUID() } });
check('S91', 'abre desistencia', r.status < 300, r.body);
const exId = r.body.id;
const ex = (await api('GET', `/v1/exchanges/${exId}`, { token: c1.token })).body;
const before = await sim();
r = await api('POST', `/v1/stores/${storeId}/exchanges/${exId}/receive`, { token: m.token, body: { ok: true, returnToStock: true, code: ex.storeCode } });
check('S92', 'loja conclui a devolucao com o codigo do cliente', r.status < 300 && r.body.status === 'completed', r.body);
const after = await sim();
check('S93', 'comissao simulada reduz na devolucao e o resultado nunca sobe', after.commission.amount < before.commission.amount && after.result.amount <= before.result.amount, { before, after });

// ---------- avisos da loja
r = await api('GET', `/v1/stores/${storeId}/notice-quota`, { token: m.token });
check('S100', 'loja nova nasce com envio desligado', r.status === 200 && r.body.state === 'disabled', r.body);
r = await A('PATCH', `/v1/admin/store-notices/stores/${storeId}`, { enabled: true, perDay: 1, perWeek: 2, perMonth: 8 });
check('S101', 'admin liga e define limites', r.status === 200, r.body);
r = await A('PATCH', `/v1/admin/store-notices/stores/${storeId}`, { perDay: 5, perWeek: 2 });
check('S102', 'dia > semana nao salva', r.status === 422 || r.status === 400, r.body);
const send = (text, key = randomUUID()) => api('POST', `/v1/stores/${storeId}/notices`, { token: m.token, body: { text, channel: 'push', acceptOfferTerms: true }, headers: { 'idempotency-key': key } });
r = await send('Veja em http://exemplo.test'); check('S103', 'texto com link recusado sem consumir limite', r.status === 422 || r.status === 400, r.body);
r = await send('Ligue 11 98888-7777'); check('S104', 'texto com telefone recusado', r.status === 422 || r.status === 400, r.body);
const [a, b] = await Promise.all([send('Chegou coleção nova na loja.'), send('Promoção de fim de ano na loja.')]);
console.log('  2 envios simultaneos:', a.status, a.body?.status ?? a.body?.code, '|', b.status, b.body?.status ?? b.body?.code);
check('S105', '1 vaga e 2 envios simultaneos: so 1 passa', [a, b].filter((x) => x.status < 300).length === 1, [a.body, b.body]);
r = await api('GET', `/v1/browse/stores/${storeId}/notices`);
check('S106', 'aviso aparece na pagina da loja', r.status === 200 && (r.body.data ?? r.body).length >= 1, r.body);
r = await api('GET', `/v1/stores/${storeId}/notice-quota`, { token: m.token });
console.log('  cota:', JSON.stringify(r.body));
r = await api('DELETE', `/v1/me/stores/${storeId}/follow`, { token: c1.token });
const f = await api('GET', `/v1/stores/${storeId}/followers`, { token: m.token });
check('S107', 'deixar de seguir tira da lista', r.status < 300 && !JSON.stringify(f.body).includes('Ana'), f.body);

// ---------- banners e pagina de promocao
let up = await upload(adm, { purpose: 'banner' }, '/smoke/banner.jpg');
r = await A('POST', '/v1/admin/promo-pages', { title: 'Ofertas QA', text: 'Pagina do smoke', imageAssetId: up.id, items: [{ type: 'product', id: prod.id }, { type: 'store', id: storeId }], startsAt: new Date(Date.now() - 60000).toISOString(), active: true });
check('S110', 'pagina de promocao', r.status === 201 || r.status === 200, r.body);
const pageId = r.body?.id;
up = await upload(adm, { purpose: 'banner' }, '/smoke/banner.jpg');
r = await A('POST', '/v1/admin/banners', { title: 'Banner QA', imageAssetId: up.id, destinationType: 'promo', destinationId: pageId, startsAt: new Date(Date.now() - 60000).toISOString(), active: true });
check('S111', 'banner apontando para a pagina', r.status === 201 || r.status === 200, r.body);
const bannerId = r.body?.id;
r = await A('POST', `/v1/admin/banners/${bannerId}/duplicate`, {});
check('S112', 'duplica banner', r.status < 300, r.body);
r = await api('GET', '/v1/banners');
check('S113', 'banner no app', r.status === 200 && JSON.stringify(r.body).includes('Banner QA'), r.body);
r = await api('GET', `/v1/promo-pages/${pageId}`);
check('S114', 'pagina abre com os itens', r.status === 200 && JSON.stringify(r.body).includes(prod.id), r.body);
const loc = `lat=${R.here.lat}&lng=${R.here.lng}`;
r = await api('GET', `/v1/home?${loc}`); check('S115', 'home responde', r.status === 200, r.body);
r = await api('GET', `/v1/search/products?q=Camiseta&${loc}`); check('S116', 'busca acha o produto', r.status === 200 && JSON.stringify(r.body).includes(prod.id), r.body);
r = await api('GET', `/v1/search/stores?openNow=true&${loc}`); console.log('  search/stores openNow', r.status, r.status !== 200 ? JSON.stringify(r.body) : '');

// ---------- financeiro, relatorios, CSV
const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); const q = `from=${today}&to=${today}`;
r = await api('GET', `/v1/stores/${storeId}/finance/summary?${q}`, { token: m.token });
check('S120', 'resumo da loja: simulada separada, real = 0, nada a receber', r.status === 200 && r.body.commission?.net?.amount === 0 && r.body.simulated?.commission?.amount > 0 && r.body.receivable?.pending?.amount?.amount === 0, r.body);
console.log('  simulado:', JSON.stringify(r.body.simulated));
r = await api('GET', `/v1/stores/${storeId}/finance/statement.csv?${q}`, { token: m.token });
check('S121', 'CSV do extrato com "simulada"', r.status === 200 && r.text.includes('simulada'), r.text.slice(0, 200));
console.log(r.text.split('\n').slice(0, 3).join('\n'));
r = await A('GET', `/v1/admin/finance/commissions?${q}`);
check('S122', 'admin: comissao simulada e real separadas', r.status === 200 && r.body.totals?.real?.commission?.amount === 0 && r.body.totals?.simulated?.commission?.amount > 0, r.body);
r = await A('GET', `/v1/admin/reports/test-summary?${q}`);
check('S123', 'numeros do teste por loja', r.status === 200 && !JSON.stringify(r.body).includes(c1.email), r.body);
r = await A('GET', `/v1/admin/reports/test-summary.csv?${q}`);
check('S124', 'CSV do teste sem dado de cliente', r.status === 200 && !/webag\.test|98888|Ana Souza|Bruno/.test(r.text), r.text.slice(0, 200));
r = await A('GET', `/v1/admin/reports/finance/revenue.csv?${q}`);
check('S125', 'CSV de receita marca simulada', r.status === 200 && r.text.includes('simulada'), r.text.slice(0, 200));

// ---------- versao do app
r = await A('PUT', '/v1/admin/app-version/android', { minVersion: '9.0.0', latestVersion: '9.0.0', downloadUrl: 'https://evil.example/app.apk', reason: 'teste negativo do smoke' });
console.log('  app-version sem reauth/host ruim:', r.status, r.body?.code);
const reauth = await A('POST', '/v1/auth/reauth', { totpCode: totp(state.admin.secret) });
console.log('  reauth:', reauth.status, reauth.body?.code ?? '', JSON.stringify(reauth.body?.errors ?? ''));
r = await A('PUT', '/v1/admin/app-version/android', { minVersion: '9.0.0', latestVersion: '9.0.0', downloadUrl: 'https://evil.example/app.apk', reason: 'teste negativo do smoke' });
check('S130', 'link de outro dominio recusado', r.status === 400 || r.status === 422, r.body);
r = await A('PUT', '/v1/admin/app-version/android', { minVersion: '0.2.0', latestVersion: '0.2.0', downloadUrl: 'https://play.google.com/apps/testing/br.com.webag.app', reason: 'teste do smoke' });
check('S131', 'grava versao minima com link do teste da Play', r.status === 200, r.body);
r = await api('GET', '/v1/config/app-version?platform=android&version=0.1.0'); console.log('  app 0.1.0:', JSON.stringify(r.body));
check('S132', 'app abaixo da minima e obrigado a atualizar', r.body?.updateRequired === true || r.body?.required === true || /true/.test(JSON.stringify(r.body)), r.body);
r = await A('PUT', '/v1/admin/app-version/android', { minVersion: null, latestVersion: null, downloadUrl: null, reason: 'volta ao padrao' });
check('S133', 'volta a versao minima em branco', r.status === 200, r.body);
save();
summary();
