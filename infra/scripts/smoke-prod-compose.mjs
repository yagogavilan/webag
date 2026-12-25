// Cliente do smoke da composição de produção (infra/scripts/smoke-prod-compose.sh). Roda num contêiner node dentro da rede do compose,
// sem dependências: fala com o sistema como o app e os painéis falam (HTTPS pelo nginx). Uso: node smoke-prod-compose.mjs <etapa>.
//   health   respostas 200 dos quatro hosts (com espera curta: usado depois de recriar API e web)
//   main     admin com 2FA, banner e foto de produto com variantes, recusa apaga o original, dados do cliente gravados no armazenamento
//   delete   exclui a conta do cliente (LGPD); o .sh confere no armazenamento que os arquivos sumiram
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const API = 'https://api.webag.test';
const FILES = 'https://arquivos.webag.test';
const STATE = '/state/state.json';
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1));
let failures = 0;

function check(name, ok, extra) {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${name}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra).slice(0, 500)}` : ''}`);
  if (!ok) failures += 1;
  return ok;
}
function must(name, ok, extra) {
  if (!check(name, ok, extra)) throw new Error(`parou em: ${name}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* resposta sem JSON (204, erro do proxy) */
  }
  return { status: res.status, body: json, text };
}

// ------------------------------------------------------------------ imagens de teste (PNG gerado aqui: sem arquivo binário no repositório)
function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) raw.set([x % 256, y % 256, 128], y * (width * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Envio real: a API assina, o arquivo vai ao armazenamento por POST em arquivos.<domínio>, e o `complete` processa. */
async function upload(token, meta, bytes) {
  const created = await api('POST', '/v1/uploads', { token, body: { ...meta, contentType: 'image/png', sizeBytes: bytes.length } });
  if (created.status !== 201) return { step: 'presign', status: created.status, body: created.body };
  const form = new FormData();
  for (const [key, value] of Object.entries(created.body.upload.fields)) form.set(key, value);
  form.set('file', new Blob([bytes], { type: 'image/png' }), 'f.png');
  const sent = await fetch(created.body.upload.url, { method: 'POST', body: form });
  if (sent.status >= 300) return { step: 'storage', status: sent.status, body: (await sent.text()).slice(0, 200) };
  const done = await api('POST', `/v1/uploads/${created.body.id}/complete`, { token, body: {} });
  return { step: 'complete', status: done.status, body: done.body, id: created.body.id, key: created.body.upload.fields.key };
}

async function mailCode(email) {
  for (let i = 0; i < 40; i += 1) {
    const list = await (await fetch(`http://mailpit:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    for (const message of list.messages ?? []) {
      const full = await (await fetch(`http://mailpit:8025/api/v1/message/${message.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(full.Text)?.[1];
      if (code) return code;
    }
    await sleep(250);
  }
  return null;
}

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

// ------------------------------------------------------------------ etapas
async function health() {
  const targets = ['https://api.webag.test/health', 'https://admin.webag.test/admin/entrar', 'https://lojista.webag.test/lojista/entrar', 'https://www.webag.test/'];
  // 30 s de folga: o nginx guarda o IP antigo por 5 s (BUG-053) e o painel recém-criado leva alguns segundos para responder.
  let last = {};
  const deadline = Date.now() + 30_000;
  do {
    last = {};
    for (const url of targets) last[url] = await fetch(url, { redirect: 'manual' }).then((r) => r.status, (e) => e.cause?.code ?? e.message);
    if (Object.values(last).every((s) => s === 200)) break;
    await sleep(1000);
  } while (Date.now() < deadline);
  for (const [url, status] of Object.entries(last)) check(`200 em ${url}`, status === 200, status);
}

async function main() {
  await health();

  // DEC-168: o endereço público do armazenamento não aceita PUT nem DELETE de ninguém.
  for (const method of ['PUT', 'DELETE']) {
    const res = await fetch(`${FILES}/webag-public/smoke.txt`, { method, ...(method === 'PUT' ? { body: 'x' } : {}) });
    check(`${method} em arquivos.<domínio> é recusado (403)`, res.status === 403, res.status);
  }

  // admin do seed, com o 2º fator
  const login = await api('POST', '/v1/auth/login', { body: { email: 'admin@webag.test', password: process.env.ADMIN_PW } });
  must('login do admin do seed', login.status === 200, login.body);
  let token = login.body.tokens.accessToken;
  const setup = await api('POST', '/v1/admin/totp/setup', { token, body: {} });
  const secret = setup.body?.secret ?? /secret=([A-Z2-7]+)/.exec(setup.body?.otpauthUrl ?? '')?.[1];
  must('cadastro do 2º fator', Boolean(secret), setup.body);
  const confirmed = await api('POST', '/v1/admin/totp/confirm', { token, body: { code: totp(secret) } });
  must('confirmação do 2º fator', confirmed.status === 200, confirmed.body);
  token = confirmed.body.tokens?.accessToken ?? token;
  if ((await api('GET', '/v1/admin/parameters', { token })).status !== 200) {
    token = (await api('POST', '/v1/auth/refresh', { body: { refreshToken: confirmed.body.tokens?.refreshToken ?? login.body.tokens.refreshToken } })).body.tokens.accessToken;
  }
  state.adminToken = token;
  const admin = (method, path, body) => api(method, path, { token, body });

  // BUG-051: upload com variantes
  const banner = await upload(token, { purpose: 'banner' }, png(1600, 800));
  must('banner: envio e processamento (200)', banner.status === 200, banner);
  const variants = Object.values(banner.body.urls ?? banner.body.variants ?? {});
  check('banner: variantes publicadas', variants.length >= 2, banner.body);
  for (const url of variants) {
    const res = await fetch(url);
    check(`banner: leitura pública da variante ${new URL(url).pathname.split('/').pop()}`, res.status === 200 && res.headers.get('content-type') === 'image/webp', res.status);
  }

  // recusa apaga o original (DELETE pela rede interna)
  const wrong = await upload(token, { purpose: 'banner' }, png(600, 600));
  check('banner fora de 2:1 é recusado (422)', wrong.status === 422, wrong);
  state.rejectedKey = wrong.key;

  // convidados (o teste fechado pode estar ligado) e documentos aceitos
  const tag = Date.now().toString(36);
  const password = `Smoke!${randomUUID()}`;
  const merchantEmail = `lojista.${tag}@webag.test`;
  const customerEmail = `cliente.${tag}@webag.test`;
  for (const email of [merchantEmail, customerEmail]) await admin('POST', '/v1/admin/test-guests', { email, name: 'Smoke' });
  const docs = async (types) => Promise.all(types.map(async (type) => ({ type, version: (await api('GET', `/v1/legal/${type}`)).body.version })));
  const register = async (email, name) => {
    const res = await api('POST', '/v1/auth/register', { body: { name, email, phone: '(11) 98888-7777', password, adultDeclaration: true, acceptedDocuments: await docs(['customer_terms', 'privacy']) } });
    must(`cadastro de ${email.split('.')[0]}`, res.status === 201, res.body);
    const user = { id: res.body.user.id, token: res.body.tokens.accessToken };
    const code = await mailCode(email);
    must(`e-mail de ${email.split('.')[0]} confirmado`, (await api('POST', '/v1/auth/email/verify', { token: user.token, body: { code } })).status === 204);
    return user;
  };

  // foto de produto com variantes
  const merchant = await register(merchantEmail, 'Marcos Smoke');
  must('papel de lojista', (await api('POST', '/v1/me/merchant-role', { token: merchant.token, body: { acceptedDocuments: await docs(['merchant_terms']) } })).status === 204);
  const digits = Array.from({ length: 9 }, () => randomInt(10));
  for (const n of [10, 11]) {
    const rest = 11 - (digits.reduce((a, d, i) => a + d * (n - i), 0) % 11);
    digits.push(rest >= 10 ? 0 : rest);
  }
  const store = await api('POST', '/v1/stores', { token: merchant.token, body: { documentType: 'cpf', documentNumber: digits.join('') } });
  must('loja criada', store.status === 201, store.body);
  const storeId = store.body.id;
  const categories = (await api('GET', '/v1/categories')).body;
  const categoryId = (categories.data ?? categories)[0].id;
  const profile = await api('PATCH', `/v1/stores/${storeId}/profile`, {
    token: merchant.token,
    body: { name: `Loja Smoke ${tag}`, mainCategoryId: categoryId, whatsapp: '(11) 98888-7777', address: { cep: '07901-000', number: '100', street: 'Rua da Loja', neighborhood: 'Centro', city: 'Francisco Morato', state: 'SP', lat: -23.2815, lng: -46.7449 } },
  });
  must('perfil da loja', profile.status === 200, profile.body);
  // catálogo só libera depois da aprovação: documentos (armazenamento privado), envio e aprovação pelo admin
  for (const kind of ['id_front', 'id_back', 'address_proof']) {
    const file = await upload(merchant.token, { storeId, purpose: 'store_document' }, png(900, 600));
    must(`documento ${kind}: envio`, file.status === 200, file);
    must(`documento ${kind}: anexado`, (await api('POST', `/v1/stores/${storeId}/documents`, { token: merchant.token, body: { kind, uploadId: file.id } })).status === 204);
  }
  must('loja enviada para análise', (await api('POST', `/v1/stores/${storeId}/submit`, { token: merchant.token, body: {} })).status === 200);
  for (const document of (await admin('GET', `/v1/admin/stores/${storeId}`)).body.documents) {
    const access = await admin('POST', `/v1/admin/stores/${storeId}/documents/${document.id}/access`, { reason: 'initial_review' });
    check('admin abre documento (link assinado no endereço público)', access.status === 200 && (await fetch(access.body.url)).status === 200, access.body);
  }
  const approved = await admin('POST', `/v1/admin/stores/${storeId}/approve`, {});
  must('loja aprovada', approved.status === 200, approved.body);
  const product = await api('POST', `/v1/stores/${storeId}/products`, { token: merchant.token, body: { name: `Camiseta ${tag}`, description: 'Produto do smoke de produção com descrição suficiente.', categoryId, basePriceCents: 5000 } });
  must('produto criado', product.status === 201, product.body);
  const photo = await upload(merchant.token, { storeId, purpose: 'product_image' }, png(900, 900));
  must('foto de produto: envio e processamento (200)', photo.status === 200, photo);
  const attached = await api('PUT', `/v1/stores/${storeId}/products/${product.body.id}/images`, { token: merchant.token, body: { imageIds: [photo.id] } });
  must('foto no produto', attached.status === 200, attached.body);
  const image = attached.body.images?.[0] ?? (await api('GET', `/v1/stores/${storeId}/products/${product.body.id}`, { token: merchant.token })).body.images[0];
  const photoUrls = Object.values(image.urls ?? image.variants ?? { url: image.url });
  check('foto de produto: variantes publicadas', photoUrls.length >= 2, image);
  for (const url of photoUrls) check(`foto de produto: leitura pública ${new URL(url).pathname.split('/').pop()}`, (await fetch(url)).status === 200);

  // dados pessoais de um cliente no armazenamento (foto privada e exportação LGPD), para a etapa `delete`
  const customer = await register(customerEmail, 'Ana Smoke');
  const exchange = await upload(customer.token, { purpose: 'exchange_photo' }, png(800, 600));
  must('foto de troca do cliente (privada)', exchange.status === 200, exchange);
  const requested = await api('POST', '/v1/me/data-exports', { token: customer.token, body: { password } });
  must('pedido de exportação dos dados', requested.status === 202, requested.body);
  let latest = null;
  for (let i = 0; i < 90; i += 1) {
    const res = await api('GET', '/v1/me/data-exports', { token: customer.token });
    latest = res.body?.latest;
    if (latest?.status === 'ready') break;
    await sleep(1000);
  }
  must('exportação pronta (gravada pela API no armazenamento)', latest?.status === 'ready', latest);
  const link = await api('POST', `/v1/me/data-exports/${latest.id}/download-link`, { token: customer.token, body: {} });
  const downloaded = link.status === 200 ? await fetch(link.body.url) : null;
  check('exportação baixada (lida pela API do armazenamento)', downloaded?.status === 200, link.body);

  state.customer = { token: customer.token, password };
  state.personalKeys = [exchange.key, `exports/${customer.id}/${latest.id}.json`];
  save();
}

async function remove() {
  const admin = (method, path, body) => api(method, path, { token: state.adminToken, body });
  const param = await admin('PUT', '/v1/admin/parameters/exclusao_arrependimento_horas', { value: 0, reason: 'smoke: excluir na hora' });
  must('arrependimento zerado (só neste banco descartável)', param.status === 200, param.body);
  const res = await api('POST', '/v1/me/deletion', { token: state.customer.token, body: { password: state.customer.password } });
  must('conta do cliente excluída na hora (LGPD)', res.status === 200 && res.body.status === 'completed', res.body);
}

const step = process.argv[2];
await { health, main, delete: remove }[step]();
save();
if (failures > 0) {
  console.log(`\n${failures} falha(s) na etapa ${step}`);
  process.exit(1);
}
