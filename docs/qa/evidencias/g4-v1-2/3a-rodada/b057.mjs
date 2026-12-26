import { api, context, step, state, expect, problems, results, S } from './lib.mjs';
import { w, sleep, token, order, reach, lojistaLogin } from './lib3.mjs';
{ const r = await api('POST', '/v1/auth/refresh', { body: { refreshToken: state().admin.refresh } }); const tk = r.body.tokens?.accessToken ?? r.body.accessToken ?? state().admin.token;
  const x = await api('PUT', '/v1/admin/parameters/pedidos_sem_pagamento_dia_max', { token: tk, body: { value: 100, reason: 'reteste QA' } }); console.log('param', x.status, x.status >= 300 ? x.text : ''); }
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw);
const m = await token(W.email, W.pw);
const stock = async () => (await api('GET', `/v1/stores/${W.storeId}/products/${W.productId}`, { token: m })).body.variants[0].stock;
const groups = [
  { opts: { viewport: { width: 1280, height: 900 } }, vps: [['1280x900', 1280, 900], ['1366x768', 1366, 768], ['768x1024', 768, 1024], ['360x640', 360, 640], ['320x256(zoom400)', 320, 256]] },
  { opts: { viewport: { width: 640, height: 450 }, deviceScaleFactor: 2 }, vps: [['640x450 dpr2 (1280 zoom200)', 640, 450], ['683x384 dpr2 (1366 zoom200)', 683, 384]] },
];
let i = 0;
for (const g of groups) {
  const lj = await context('b057', g.opts); const p = lj.page;
  await lojistaLogin(p); await sleep(3000);
  await p.goto('https://lojista.webag.test/lojista/pedidos'); await sleep(2500);
  for (const [name, width, height] of g.vps) {
    await step('BUG-057', `recusa pelo alerta até o fim em ${name}`, async () => {
      await p.setViewportSize({ width, height });
      const s0 = await stock();
      const o = await order(i++ % 2 ? c2 : c1);
      const alert = p.getByTestId('lojista.alert.modal'); await alert.waitFor({ timeout: 15000 }); await sleep(700);
      const acc = await reach(p.getByTestId('lojista.alert.accept'));
      const rej = await reach(p.getByTestId('lojista.alert.reject'));
      const title = await reach(alert.getByRole('heading').first());
      await p.screenshot({ path: `${S}/web/alert-${width}x${height}.png` });
      if (!acc.ok || !rej.ok || !title.ok) throw new Error(JSON.stringify({ acc, rej, title }));
      await p.getByTestId('lojista.alert.reject').click();
      await p.getByTestId(/^lojista\.reject\.reason-/).first().click();
      const back = await reach(alert.getByRole('button', { name: 'Voltar' }));
      const sub = await reach(p.getByTestId('lojista.reject.submit'));
      if (!back.ok || !sub.ok) throw new Error(JSON.stringify({ back, sub }));
      await p.getByTestId('lojista.reject.submit').click();
      await expect(alert).toBeHidden();
      const st = (await api('GET', `/v1/orders/${o.id}`, { token: (i - 1) % 2 ? c2.tk : c1.tk })).body;
      if (st.status !== 'refused') throw new Error('status ' + st.status);
      const s1 = await stock(); if (s1 !== s0) throw new Error(`estoque ${s0}->${s1}`);
      return `recusar x=${rej.l}..${rej.r} y=${rej.t}..${rej.b}; pedido refused; estoque ${s1}`;
    });
  }
  await lj.ctx.close();
}
console.log('problemas:', problems.length); for (const x of problems) console.log('  ', x);
console.log(`TOTAL ${results.length} FALHA ${results.filter((r) => !r[1]).length}`);
