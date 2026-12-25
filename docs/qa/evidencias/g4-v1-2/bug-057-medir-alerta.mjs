import { readFileSync } from 'node:fs';
import { api, context, S, expect, randomUUID } from './lib.mjs';
const w = JSON.parse(readFileSync(`${S}/smoke/w2.json`, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, vp] of [['desktop-1280', { width: 1280, height: 900 }], ['notebook-1366', { width: 1366, height: 768 }], ['tablet-768', { width: 768, height: 1024 }], ['celular-390', { width: 390, height: 844 }]]) {
  await sleep(6000);
  const lj = await context('lj3', { viewport: vp }); const p = lj.page;
  await p.goto('https://lojista.webag.test/lojista/entrar');
  await p.getByTestId('lojista.login.email-input').fill(w.email);
  await p.getByTestId('lojista.login.password-input').fill(w.pw);
  await p.getByTestId('lojista.login.submit').click();
  await p.waitForURL((u) => !u.pathname.includes('/entrar'));
  await sleep(4000);
  await p.goto('https://lojista.webag.test/lojista/pedidos');
  await p.getByTestId('lojista.alert.modal').waitFor({ timeout: 8000 }).catch(() => {});
  if (!(await p.getByTestId('lojista.alert.modal').count())) {
    const c = w.clients[1];
    const l = await api('POST', '/v1/auth/login', { body: { email: c.email, password: c.pw } }); const token = l.body.tokens.accessToken;
    await api('PUT', `/v1/cart/items/${w.variantId}`, { token, body: { quantity: 1 } });
    const cart = (await api('GET', `/v1/cart?addressId=${c.addressId}`, { token })).body;
    const r = await api('POST', '/v1/orders', { token, body: { mode: 'delivery', addressId: c.addressId, cartRevision: cart.revision, expectedTotalCents: cart.summary.total.amount, paymentMethod: 'on_delivery' }, headers: { 'idempotency-key': randomUUID() } });
    console.log('  pedido novo', r.status, r.body?.number ?? r.body?.code);
    await p.getByTestId('lojista.alert.modal').waitFor();
  }
  await sleep(2000);
  const geo = await p.evaluate(() => {
    const m = document.querySelector('[data-testid="lojista.alert.modal"]').getBoundingClientRect();
    const out = { modal: [Math.round(m.left), Math.round(m.right)] };
    for (const id of ['accept', 'reject']) { const b = document.querySelector(`[data-testid="lojista.alert.${id}"]`); const r = b.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; out[id] = { x: [Math.round(r.left), Math.round(r.right)], centroClicavel: b.contains(document.elementFromPoint(x, y)) }; }
    return out;
  });
  console.log(name, JSON.stringify(geo));
  await p.screenshot({ path: `${S}/web/alert-${name}.png` });
  await lj.ctx.close();
}
