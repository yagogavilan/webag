import { context, S, api, state, totp } from './lib.mjs';
import { w, sleep, token, order, lojistaLogin } from './lib3.mjs';
{ const li = await api('POST', '/v1/auth/login', { body: { email: 'admin@webag.test', password: (await import('node:fs')).readFileSync(`${S}/run/admin.pw`, 'utf8').trim() } });
  await sleep(31000 - (Date.now() % 30000));
  const v = await api('POST', '/v1/auth/mfa/verify', { body: { mfaToken: li.body.mfaToken, code: totp(state().admin.secret) } });
  const x = await api('PUT', '/v1/admin/parameters/pedidos_sem_pagamento_dia_max', { token: v.body.tokens.accessToken, body: { value: 50, reason: 'reteste QA' } }); console.log('param', x.status); }
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw);
const lj = await context('r4l', { viewport: { width: 390, height: 844 } }); const l = lj.page;
await lojistaLogin(l); await sleep(5000);
let block = true; let calls = 0;
await l.route('**/api/proxy/lojista/stores/*/orders*', (route) => { calls++; return block ? route.fulfill({ status: 429, contentType: 'text/html', body: '<html>429 Too Many Requests</html>' }) : route.continue(); });
await l.goto('https://lojista.webag.test/lojista/pedidos'); await sleep(6000);
const txt = async () => (await l.locator('body').innerText()).replace(/\n+/g, ' / ').slice(0, 260);
console.log('com 429 na lista:', await txt(), '| chamadas', calls);
block = false; calls = 0; await sleep(45000);
console.log('45 s depois de liberar, sem tocar:', await txt(), '| chamadas à lista:', calls);
const t0 = Date.now(); await order(c2);
try { await l.getByTestId('lojista.alert.modal').waitFor({ timeout: 40000 }); console.log(`pedido novo: alerta em ${((Date.now() - t0) / 1000).toFixed(1)} s`); await l.getByTestId('lojista.alert.accept').click(); await sleep(1500); } catch { console.log('pedido novo: ALERTA NAO APARECEU em 40 s'); }
console.log('depois:', await txt(), '| chamadas:', calls);
await l.screenshot({ path: `${S}/web/rl6.png` });
await lj.ctx.close();
