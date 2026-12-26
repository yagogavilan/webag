import { context, problems, S, api } from './lib.mjs';
import { w, sleep, token, order, lojistaLogin, adminLogin } from './lib3.mjs';
const W = w(); const [c1, c2] = W.clients; c2.tk = await token(c2.email, c2.pw); c1.tk = await token(c1.email, c1.pw);
const adm = await context('r2a'); const a = adm.page; await adminLogin(a); await sleep(3000);
const lj = await context('r2l', { viewport: { width: 390, height: 844 } }); const l = lj.page;
const bad = []; l.on('response', (r) => { if (r.status() === 429) bad.push(new URL(r.url()).pathname); });
await lojistaLogin(l); await sleep(3000); await a.goto('https://admin.webag.test/admin'); await sleep(4000);
for (let round = 1; round <= 3; round++) {
  await sleep(8000); bad.length = 0;
  await Promise.all([ (async () => { for (let i = 0; i < 3; i++) { await a.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await sleep(900); } })(), (async () => { await sleep(1800); await l.goto('https://lojista.webag.test/lojista/pedidos').catch(() => {}); })() ]);
  await sleep(1500);
  const s1 = (await l.locator('body').innerText()).replace(/\n+/g, ' / ');
  await l.screenshot({ path: `${S}/web/rl4-lojista-${round}.png` });
  const api429 = bad.filter((p) => p.startsWith('/api'));
  const t0 = Date.now(); let alert = 'sem pedido';
  try { await order(round % 2 ? c2 : c1); await l.getByTestId('lojista.alert.modal').waitFor({ timeout: 40000 }); alert = `alerta em ${((Date.now() - t0) / 1000).toFixed(1)} s`; await l.getByTestId('lojista.alert.accept').click(); await sleep(1000); } catch (e) { alert = 'ALERTA FALHOU: ' + e.message.split('\n')[0]; }
  console.log(`rodada ${round}: 429 no lojista=${bad.length} (api: ${JSON.stringify(api429)}); tela 1,5 s depois: ${/Não (conseguimos|foi possível)|Tente de novo|Sem conexão|Falha/i.test(s1) ? 'COM ERRO ' : 'sem erro '}[${s1.slice(0, 260)}]; ${alert}`);
}
await lj.ctx.close(); await adm.ctx.close();
