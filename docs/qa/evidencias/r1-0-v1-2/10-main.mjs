import { api, check, mailCode, mails, totp, upload, state, save, summary, randomUUID } from './lib.mjs';
let adm = state.admin.token;
const A = (m, p, body, headers) => api(m, p, { token: adm, body, headers });
{ const r = await api('POST', '/v1/auth/refresh', { body: { refreshToken: state.admin.refresh } }); if (r.status === 200) { adm = r.body.tokens?.accessToken ?? r.body.accessToken; state.admin.token = adm; state.admin.refresh = r.body.tokens?.refreshToken ?? r.body.refreshToken; save(); } }
const tag = Date.now().toString(36);
const PW = `Qa!${randomUUID()}`;

// ---------- modo do teste
const flags = (await api('GET', '/v1/config/flags')).body.flags;
check('S10', 'pagamento_no_app efetivo = false; teste_fechado = true', flags.pagamento_no_app === false, flags);
const pm = (await A('GET', '/v1/admin/payment-mode')).body;
check('S11', 'payment-mode: provider none, inApp false', pm.provider === 'none' && pm.inApp === false, pm);
const on = await A('PUT', '/v1/admin/feature-flags/pagamento_no_app', { enabled: true, reason: 'tentativa de ligar no smoke', confirm: true });
check('S12', 'ligar pagamento sem provedor = 409', on.status === 409 && on.body.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED', on.body);
check('S13', 'webhook sem provedor = 401; /v1/dev/payments = 404', (await api('POST', '/v1/webhooks/none', { body: {} })).status === 401 && (await api('POST', '/v1/dev/payments/x', { body: {} })).status === 404);
for (const [k, v] of [['loja_aceite_timeout_min', 30], ['entrega_compensacao_tipo', 'nenhuma']]) {
  const r = await A('PUT', `/v1/admin/parameters/${k}`, { value: v, reason: 'config do teste (smoke)' });
  check('S14', `parametro ${k}=${v}`, r.status === 200, r.body);
}
const fee = await A('PUT', '/v1/admin/delivery-fees', { scopeType: 'default', tiers: [{ fromM: 0, toM: 3000, feeCents: 500 }, { fromM: 3000, toM: 8000, feeCents: 800 }, { fromM: 8000, toM: 15000, feeCents: 1200 }], reason: 'tabela padrao do teste', expectedVersion: 0 });
check('S15', 'tabela de frete padrao', fee.status < 300 || fee.status === 409, fee.body);

// ---------- convidados
const E = { merchant: `lojista.${tag}@webag.test`, c1: `cliente1.${tag}@webag.test`, c2: `cliente2.${tag}@webag.test`, c3: `cliente3.${tag}@webag.test` };
for (const email of Object.values(E)) { const r = await A('POST', '/v1/admin/test-guests', { email, name: 'QA' }); check('S20', `convite ${email.split('.')[0]}`, r.status < 300, r.body); }
const docsFor = async (types) => (await Promise.all(types.map(async (t) => ({ type: t, version: (await api('GET', `/v1/legal/${t}`)).body.version }))));
const cdocs = await docsFor(['customer_terms', 'privacy']);
const outsider = await api('POST', '/v1/auth/register', { body: { name: 'Fora Lista', email: `fora.${tag}@webag.test`, phone: '(11) 98888-7777', password: PW, adultDeclaration: true, acceptedDocuments: cdocs } });
check('S21', 'e-mail fora da lista nao cria conta', outsider.status === 403 && outsider.body.code === 'NOT_INVITED', outsider.body);
async function register(email, name) {
  const r = await api('POST', '/v1/auth/register', { body: { name, email, phone: '(11) 98888-7777', password: PW, adultDeclaration: true, acceptedDocuments: cdocs } });
  check('S22', `cadastro ${email.split('.')[0]}`, r.status === 201, r.body);
  return { email, id: r.body.user?.id, token: r.body.tokens?.accessToken, refresh: r.body.tokens?.refreshToken };
}
async function confirm(u) { const code = await mailCode(u.email); const r = await api('POST', '/v1/auth/email/verify', { token: u.token, body: { code } }); check('S23', `codigo por e-mail confirma ${u.email.split('.')[0]}`, code && r.status === 204, r.body); }

// ---------- loja
const m = await register(E.merchant, 'Marcos Lojista'); await confirm(m);
let r = await api('POST', '/v1/me/merchant-role', { token: m.token, body: { acceptedDocuments: await docsFor(['merchant_terms']) } });
check('S30', 'papel de lojista', r.status === 204, r.body);
const cpf = (() => { const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)); for (const n of [10, 11]) { const s = d.reduce((a, x, i) => a + x * (n - i), 0); const c = 11 - (s % 11); d.push(c >= 10 ? 0 : c); } return d.join(''); })();
r = await api('POST', '/v1/stores', { token: m.token, body: { documentType: 'cpf', documentNumber: cpf } });
check('S31', 'cria loja CPF', r.status === 201, r.body);
const storeId = r.body.id;
const cats = (await api('GET', '/v1/categories')).body; const catId = (cats.data ?? cats)[0]?.id;
const here = { lat: -23.2815, lng: -46.7449 };
r = await api('PATCH', `/v1/stores/${storeId}/profile`, { token: m.token, body: { name: `Loja QA ${tag}`, mainCategoryId: catId, whatsapp: '(11) 98888-7777', address: { cep: '07901-000', number: '100', street: 'Rua da Loja', neighborhood: 'Centro', city: 'Francisco Morato', state: 'SP', ...here } } });
check('S32', 'perfil com ponto do aparelho, sem geocodificador pago (WB-421 C1)', r.status === 200 && r.body.address?.lat != null, r.body);
console.log('  locationSource=', r.body.locationSource);
for (const kind of ['id_front', 'id_back', 'address_proof']) {
  const up = await upload(m.token, { storeId, purpose: 'store_document' }, '/smoke/doc.jpg');
  const att = up.status === 200 ? await api('POST', `/v1/stores/${storeId}/documents`, { token: m.token, body: { kind, uploadId: up.id } }) : { status: 0 };
  check('S33', `documento ${kind}`, att.status === 204, up.status === 200 ? att.body : up);
}
r = await api('GET', `/v1/stores/${storeId}/onboarding`, { token: m.token });
check('S34', 'onboarding completo e sem conta de recebimento', r.body.complete === true && r.body.paymentAccountRequired === false, r.body);
r = await api('POST', `/v1/stores/${storeId}/submit`, { token: m.token, body: {} });
check('S35', 'envia para analise', r.status === 200, r.body);
r = await A('GET', `/v1/admin/stores/${storeId}`);
for (const d of r.body.documents ?? []) { const x = await A('POST', `/v1/admin/stores/${storeId}/documents/${d.id}/access`, { reason: 'initial_review' }); check('S36', 'admin abre documento', x.status === 200, x.body); }
r = await A('POST', `/v1/admin/stores/${storeId}/approve`, {});
check('S37', 'aprova a loja sem conta Mercado Pago (WB-401 C1)', r.status === 200 && r.body.status === 'approved', r.body);
r = await api('PUT', `/v1/stores/${storeId}/hours`, { token: m.token, body: { days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, intervals: [{ start: '00:00', end: '23:59' }] })) } });
check('S38', 'horarios', r.status < 300, [r.status, r.body]);
r = await api('PUT', `/v1/stores/${storeId}/delivery`, { token: m.token, body: { acceptsDelivery: true } });
check('S39', 'loja entrega', r.status < 300, [r.status, r.body]);
r = await api('PUT', `/v1/stores/${storeId}/pickup`, { token: m.token, body: { enabled: true, useStoreAddress: true, prepMinMinutes: 20, prepMaxMinutes: 40 } });
check('S39b', 'retirada', r.status < 300, [r.status, r.body]);

// ---------- produto
async function makeProduct(name, price, stock) {
  let p = await api('POST', `/v1/stores/${storeId}/products`, { token: m.token, body: { name, description: 'Produto do smoke de QA com descricao suficiente.', categoryId: catId, basePriceCents: price } });
  check('S40', `cria produto ${name}`, p.status === 201, p.body);
  const pid = p.body.id;
  let v = await api('PUT', `/v1/stores/${storeId}/products/${pid}/variants`, { token: m.token, body: { attributes: [], variants: [{ attributes: {}, stock }] } });
  check('S41', 'variacao e estoque', v.status === 200, v.body);
  const up = await upload(m.token, { storeId, purpose: 'product_image' }, '/smoke/prod.jpg');
  check('S42', 'upload da foto do produto', up.status === 200, up);
  const img = await api('PUT', `/v1/stores/${storeId}/products/${pid}/images`, { token: m.token, body: { imageIds: [up.id] } });
  check('S43', 'foto no produto', img.status === 200, img.body);
  const pub = await api('POST', `/v1/stores/${storeId}/products/${pid}/publish`, { token: m.token, body: {} });
  check('S44', 'publica produto', pub.status === 200, pub.body);
  const full = (await api('GET', `/v1/stores/${storeId}/products/${pid}`, { token: m.token })).body;
  return { id: pid, variantId: full.variants?.[0]?.id, imageUrl: full.images?.[0]?.url ?? full.images?.[0]?.urls?.['800'] ?? Object.values(full.images?.[0]?.urls ?? {})[0], image: full.images?.[0] };
}
const prod = await makeProduct(`Camiseta QA ${tag}`, 5000, 10);
console.log('  url da imagem:', prod.imageUrl);
if (prod.imageUrl) { const img = await fetch(prod.imageUrl); check('S45', 'foto publica acessivel por arquivos.', img.status === 200, img.status); }
r = await api('GET', `/v1/browse/stores/${storeId}?lat=${here.lat}&lng=${here.lng}`);
check('S46', 'loja visivel no app sem conta MP; entrega disponivel', r.status === 200 && r.body.delivery?.available === true && r.body.paymentInApp === false, r.body);

// ---------- clientes
async function customer(email, name, number) {
  const u = await register(email, name);
  const a = await api('POST', '/v1/me/addresses', { token: u.token, body: { cep: '07901-000', street: 'Rua do Cliente', number, neighborhood: 'Centro', city: 'Francisco Morato', state: 'SP', lat: -23.283, lng: -46.746 } });
  check('S50', `endereco ${name}`, a.status === 201, a.body);
  u.addressId = a.body.id; return u;
}
const c1 = await customer(E.c1, 'Ana Souza', '11');
async function cart(u, qty = 1, mode = 'delivery') {
  await api('PUT', `/v1/cart/items/${prod.variantId}`, { token: u.token, body: { quantity: qty } });
  const c = await api('GET', mode === 'delivery' ? `/v1/cart?addressId=${u.addressId}` : '/v1/cart?mode=pickup', { token: u.token });
  return c.body;
}
async function order(u, { mode = 'delivery', key = randomUUID(), extra = {}, qty = 1 } = {}) {
  const c = await cart(u, qty, mode);
  const body = { mode, ...(mode === 'delivery' ? { addressId: u.addressId } : {}), cartRevision: c.revision, expectedTotalCents: (c.summary?.total ?? c.total)?.amount, paymentMethod: 'on_delivery', ...extra };
  const res = await api('POST', '/v1/orders', { token: u.token, body, headers: { 'idempotency-key': key } });
  return { ...res, sent: body, key, cart: c };
}
let o = await order(c1);
check('S51', 'e-mail nao confirmado nao pede (422 EMAIL_UNVERIFIED)', o.status === 422 && o.body.code === 'EMAIL_UNVERIFIED', o.body);
await confirm(c1);
let c = await cart(c1);
check('S52', 'sacola oferece so on_delivery e teto de teste', JSON.stringify(c.paymentOptions) === '["on_delivery"]' && c.checkout?.canCheckout === true && c.summary?.serviceFee?.amount === 0, { p: c.paymentOptions, ck: c.checkout, s: c.summary });
const card = await order(c1, { extra: { payerDocument: '12345678909' } });
check('S53', 'corpo com CPF no modo direto = 400 (Q10)', card.status === 400, card.body);
const pix = await order(c1, { extra: { paymentMethod: 'pix' } });
check('S54', 'pix recusado no modo direto = 409', pix.status === 409 && pix.body.code === 'PAYMENT_UNAVAILABLE', pix.body);

// favoritos e seguir
r = await api('PUT', `/v1/me/favorites/stores/${storeId}`, { token: c1.token, body: {} });
check('S55', 'favoritar loja', r.status < 300, r.body);
r = await api('GET', `/v1/me/stores/${storeId}/follow`, { token: c1.token });
check('S56', 'favoritar nao ativa novidades; texto de consentimento presente', r.body.following === false && /primeiro nome e seu bairro/.test(r.body.consentText), r.body);
r = await api('PUT', `/v1/me/stores/${storeId}/follow`, { token: c1.token, body: { acceptedTextVersion: r.body.consentVersion } });
check('S57', 'ativa novidades', r.status === 200 && r.body.following === true, r.body);
r = await api('GET', `/v1/stores/${storeId}/followers`, { token: m.token });
const fl = JSON.stringify(r.body);
check('S58', 'lojista ve so primeiro nome e bairro', r.status === 200 && /Ana/.test(fl) && /Centro/.test(fl) && !/Souza|webag\.test|98888|Rua do Cliente|userId/.test(fl) && !fl.includes(c1.id), r.body);

// pedido com entrega
const key = randomUUID();
o = await order(c1, { key });
check('S60', 'pedido nasce recebido sem pagamento', o.status === 201 && o.body.status === 'received' && o.body.settlement === 'direct' && o.body.payment?.status === 'not_applicable', o.body);
const orderId = o.body.id;
const again = await api('POST', '/v1/orders', { token: c1.token, body: o.sent, headers: { 'idempotency-key': key } });
check('S61', 'reenvio com mesma Idempotency-Key devolve o mesmo pedido', again.status === 200 && again.body.id === orderId, again.body);
const sv = (await api('GET', `/v1/stores/${storeId}/orders/${orderId}`, { token: m.token })).body;
check('S62', 'loja ve comissao simulada 10% (R$ 5,00) e telefone', sv.values?.commission?.amount === 500 && sv.values?.commissionSimulated === true && !!sv.customer?.phone, sv);
const tk = (await api('GET', `/v1/stores/${storeId}/orders/${orderId}/ticket`, { token: m.token })).body;
check('S63', 'comanda marca pedido direto', tk.settlement === 'direct', tk);
const act = (id, a, body = {}, tok = m.token) => api('POST', `/v1/stores/${storeId}/orders/${id}/${a}`, { token: tok, body });
r = await act(orderId, 'accept'); check('S64', 'aceita', r.status === 200, r.body);
r = await act(orderId, 'status', { status: 'out_for_delivery' }); check('S65', 'saiu para entrega', r.status === 200, r.body);
const track = (await api('GET', `/v1/orders/${orderId}`, { token: c1.token })).body.tracking;
check('S66', 'cliente ve codigo de 4 digitos; loja nao', /^\d{4}$/.test(track?.deliveryCode ?? '') && !JSON.stringify((await api('GET', `/v1/stores/${storeId}/orders/${orderId}`, { token: m.token })).body).includes(`"${track?.deliveryCode}"`), track);
const early = await act(orderId, 'cancel', { reason: 'cliente ausente', customerAbsent: true });
console.log('  ausente logo apos saiu:', early.status, early.body?.code);
check('S67', '"cliente ausente" antes do tempo minimo = 409 (SEC-235)', early.status === 409, early.body);
r = await act(orderId, 'status', { status: 'delivered', pickupCode: track.deliveryCode === '0000' ? '1111' : '0000' });
check('S68', 'codigo errado = 422', r.status === 422 && r.body.code === 'PICKUP_CODE_INVALID', r.body);
r = await act(orderId, 'status', { status: 'delivered', pickupCode: track.deliveryCode });
check('S69', 'entregue com o codigo', r.status === 200 && r.body.status === 'delivered', r.body);
const done = (await api('GET', `/v1/orders/${orderId}`, { token: c1.token })).body;
check('S70', 'cliente nao ve comissao; pode avaliar e trocar', !/commission|comiss/i.test(JSON.stringify(done)) && done.allowedActions?.includes('request_exchange'), done);

// retirada
o = await order(c1, { mode: 'pickup' });
check('S71', 'pedido para retirada com codigo', o.status === 201 && /^\d{4}$/.test(o.body.pickup?.code ?? ''), o.body);
await act(o.body.id, 'accept'); await act(o.body.id, 'status', { status: 'ready_for_pickup' });
r = await act(o.body.id, 'status', { status: 'delivered', pickupCode: o.body.pickup?.code });
check('S72', 'retirada concluida com codigo', r.status === 200 && r.body.status === 'delivered' && r.body.customer?.phone === null, r.body);
// recusa e cancelamento
const stock = async () => (await api('GET', `/v1/stores/${storeId}/products/${prod.id}`, { token: m.token })).body.variants[0].stock;
const s0 = await stock();
o = await order(c1); await act(o.body.id, 'refuse', { reason: 'sem estoque real' });
const o2 = await order(c1);
r = await api('POST', `/v1/orders/${o2.body.id}/cancel`, { token: c1.token, body: {} });
check('S73', 'recusa e cancelamento devolvem estoque', r.status === 200 && (await stock()) === s0, { s0, agora: await stock(), r: r.body });
// teto diario (5/dia): c1 ja fez 4; o 5o passa e o 6o nao
const o5 = await order(c1); if (o5.status === 201) await api('POST', `/v1/orders/${o5.body.id}/cancel`, { token: c1.token, body: {} });
const o6 = await order(c1);
check('S74', 'teto diario: 6o pedido = 429 DAILY_ORDER_LIMIT', o5.status === 201 && o6.status === 429 && o6.body.code === 'DAILY_ORDER_LIMIT', [o5.status, o6.status, o6.body]);

// concorrencia / abertos
const c2 = await customer(E.c2, 'Bruno Lima', '22'); await confirm(c2);
const open = [];
for (let i = 0; i < 3; i++) { const x = await order(c2); open.push(x); }
const fourth = await order(c2);
check('S75', '4o pedido aberto recusado', open.every((x) => x.status === 201) && fourth.status === 409, [open.map((x) => x.status), fourth.status, fourth.body]);
console.log('  codigo do limite:', fourth.body?.code, '-', fourth.body?.detail);
// ausente apos o tempo minimo (o smoke adianta o relogio no banco: ver passo seguinte)
for (const x of open.slice(0, 2)) { await act(x.body.id, 'accept'); r = await act(x.body.id, 'status', { status: 'out_for_delivery' }); }
state.run = { tag, storeId, orderId, prod, merchant: m, c1, c2, c3Email: E.c3, open: open.map((x) => x.body.id), here, catId };
save();
summary();
