import { execFileSync } from 'node:child_process';
import { context, S, api, expect, step, results, problems } from './lib.mjs';
import { w, sleep, token, order, reach, lojistaLogin } from './lib3.mjs';
const sql = (q) => execFileSync('docker', ['exec', '-i', 'qa3-golive-postgres-1', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: q }).toString().trim();
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw);
const m = await token(W.email, W.pw);
const act = (id, a, body = {}) => api('POST', `/v1/stores/${W.storeId}/orders/${id}/${a}`, { token: m, body });
for (const id of sql(`select id from orders where store_id='${W.storeId}' and status not in ('delivered','refused','cancelled')`).split('\n').filter(Boolean)) await act(id, 'cancel', { reason: 'limpeza do roteiro' });
const stock = async () => (await api('GET', `/v1/stores/${W.storeId}/products/${W.productId}`, { token: m })).body.variants[0].stock;
await step('G4-LJ-05', 'cliente cancela antes do aceite: estoque volta e "Nada foi cobrado"', async () => {
  const s0 = await stock(); const o = await order(c1); const r = await api('POST', `/v1/orders/${o.id}/cancel`, { token: c1.tk, body: {} });
  if (r.status !== 200) throw new Error(r.text); const s1 = await stock(); if (s1 !== s0) throw new Error(`estoque ${s0}->${s1}`);
  const g = (await api('GET', `/v1/orders/${o.id}`, { token: c1.tk })).body; if (g.status !== 'cancelled') throw new Error(g.status);
  return `${g.status}, payment=${g.payment?.status}, estoque ${s1}`;
});
await step('G4-LJ-05', 'sem resposta no prazo de 30 min: cancelado pelo sistema, estoque volta, cliente avisado sem "pago/estorno"', async () => {
  const s0 = await stock(); const o = await order(c2);
  const mins = sql(`select round(extract(epoch from (accept_deadline_at - created_at))/60) from orders where id='${o.id}'`);
  if (mins !== '30') throw new Error('prazo ' + mins);
  sql(`update orders set accept_deadline_at = now() - interval '1 second', created_at = created_at - interval '30 minutes' where id='${o.id}'`);
  const t0 = Date.now(); let g;
  for (;;) { g = (await api('GET', `/v1/orders/${o.id}`, { token: c2.tk })).body; if (g.status !== 'received' || Date.now() - t0 > 150000) break; await sleep(3000); }
  if (g.status !== 'cancelled') throw new Error('status ' + g.status);
  const s1 = await stock(); if (s1 !== s0) throw new Error(`estoque ${s0}->${s1}`);
  await sleep(3000);
  const list = await (await fetch(`http://127.0.0.1:18025/api/v1/search?query=${encodeURIComponent('to:' + c2.email)}`)).json();
  const last = await (await fetch(`http://127.0.0.1:18025/api/v1/message/${list.messages[0].ID}`)).json();
  if (/\bpago\b|estorn|reembols/i.test(last.Text + last.Subject)) throw new Error(last.Text);
  return `cancelado em ${((Date.now() - t0) / 1000).toFixed(0)} s após o prazo vencer; por=${sql(`select cancelled_by from orders where id='${o.id}'`)}; e-mail: ${last.Subject} | ${last.Text.replace(/\s+/g, ' ').slice(0, 220)}`;
});
// variantes do BUG-057: outros dialogos de 2 acoes no painel de producao
for (const [name, width, height] of [['1280x900', 1280, 900], ['360x640', 360, 640]]) {
  const lj = await context('lj05', { viewport: { width, height } }); const p = lj.page;
  await lojistaLogin(p); await sleep(3000);
  await p.goto('https://lojista.webag.test/lojista/pedidos'); await sleep(3000);
  const o = await order(c1); await p.getByTestId('lojista.alert.modal').waitFor(); await p.getByTestId('lojista.alert.accept').click(); await sleep(2500);
  const measure = async (label) => { const dlg = p.locator('[role="dialog"], [role="alertdialog"]').last(); await dlg.waitFor(); await sleep(500); const out = [];
    for (const b of await dlg.getByRole('button').all()) { const t = (await b.innerText()).trim() || (await b.getAttribute('aria-label')) || '?'; const r = await reach(b); out.push(`${t}:${r.ok ? 'ok' : 'FORA ' + JSON.stringify(r)}`); }
    await p.screenshot({ path: `${S}/web/dlg-${label}-${name}.png` }); if (out.some((x) => x.includes('FORA'))) throw new Error(out.join(' ')); return out.join(' '); };
  await step('BUG-057v', `diálogo de cancelar pedido em ${name}`, async () => {
    await p.goto(`https://lojista.webag.test/lojista/pedidos/${o.id}`); await sleep(2000);
    await p.getByRole('button', { name: /Cancelar( o)? pedido/ }).first().click();
    const r = await measure('cancel'); await p.keyboard.press('Escape'); await sleep(500); return r;
  });
  await step('BUG-057v', `diálogo de confirmar entrega em ${name}`, async () => {
    await act(o.id, 'status', { status: 'out_for_delivery' });
    await p.goto('https://lojista.webag.test/lojista/pedidos'); await sleep(2500);
    if (width < 640) { const tab = p.getByRole('tab', { name: /A entregar/ }); if (await tab.count()) await tab.first().click(); }
    await p.getByTestId(`lojista.orders.card-${o.id}-next`).click();
    const r = await measure('complete'); await p.keyboard.press('Escape'); await sleep(500); return r;
  });
  await act(o.id, 'cancel', { reason: 'limpeza do roteiro' });
  await lj.ctx.close();
}
await step('WB-077b', 'modelo de importação em CSV baixa pelo painel', async () => {
  const lj = await context('lj05t'); const p = lj.page; await lojistaLogin(p); await sleep(2000);
  await p.goto('https://lojista.webag.test/lojista/produtos/importar'); await sleep(2500);
  const btn = p.getByTestId(/template-csv$/); if (!(await btn.count())) throw new Error('sem botão em ' + p.url());
  const dl = p.waitForEvent('download'); await btn.click(); const d = await dl; const path = `${S}/web/${d.suggestedFilename()}`; await d.saveAs(path);
  const { readFileSync } = await import('node:fs'); const buf = readFileSync(path); await lj.ctx.close();
  return `${d.suggestedFilename()} ${buf.length} bytes bom=${buf[0] === 0xef} :: ${buf.toString('utf8').split('\n')[0].slice(0, 120)}`;
});
console.log('problemas:', problems.length); for (const x of problems.slice(0, 8)) console.log('  ', x);
console.log(`TOTAL ${results.length} FALHA ${results.filter((r) => !r[1]).length}`);
