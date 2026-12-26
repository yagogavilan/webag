import { readFileSync } from 'node:fs';
import { api, state, expect, randomUUID, S, totp } from './lib.mjs';
export const w = () => JSON.parse(readFileSync(`${S}/smoke/w2.json`, 'utf8'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function token(email, pw) { const r = await api('POST', '/v1/auth/login', { body: { email, password: pw } }); return r.body.tokens.accessToken; }
export async function order(c, mode = 'delivery') {
  const W = w();
  await api('PUT', `/v1/cart/items/${W.variantId}`, { token: c.tk, body: { quantity: 1 } });
  const cart = (await api('GET', mode === 'delivery' ? `/v1/cart?addressId=${c.addressId}` : '/v1/cart?mode=pickup', { token: c.tk })).body;
  const r = await api('POST', '/v1/orders', { token: c.tk, body: { mode, ...(mode === 'delivery' ? { addressId: c.addressId } : {}), cartRevision: cart.revision, expectedTotalCents: (cart.summary?.total ?? cart.total).amount, paymentMethod: 'on_delivery' }, headers: { 'idempotency-key': randomUUID() } });
  if (r.status !== 201) throw new Error(`pedido ${r.status} ${r.text.slice(0, 200)}`);
  return r.body;
}
/** botao inteiro na janela (rolando se preciso) e recebendo o clique no centro */
export async function reach(loc) {
  await loc.scrollIntoViewIfNeeded();
  return loc.evaluate((n) => { const r = n.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), ok: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && n.contains(document.elementFromPoint(x, y)) }; });
}
export async function lojistaLogin(p) {
  const W = w();
  await p.goto('https://lojista.webag.test/lojista/entrar');
  await p.getByTestId('lojista.login.email-input').fill(W.email);
  await p.getByTestId('lojista.login.password-input').fill(W.pw);
  await p.getByTestId('lojista.login.submit').click();
  await p.waitForURL((u) => !u.pathname.includes('/entrar'));
}
export async function adminLogin(a) {
  await a.goto('https://admin.webag.test/admin/entrar');
  await a.getByTestId('admin.login.email-input').fill('admin@webag.test');
  await a.getByTestId('admin.login.password-input').fill(readFileSync(`${S}/run/admin.pw`, 'utf8').trim());
  await a.getByTestId('admin.login.submit').click();
  await a.getByTestId('admin.login.totp-input').waitFor();
  await sleep(31000 - (Date.now() % 30000));
  await a.getByLabel('Dígito 1 de 6').pressSequentially(totp(state().admin.secret));
  await expect(a.getByTestId('user-name')).toBeVisible();
}
