import { readFileSync } from 'node:fs';
import { api, context, step, state, expect, problems, results, S } from './lib.mjs';
import { w, sleep, token, order, lojistaLogin, adminLogin } from './lib3.mjs';
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw);
const m = await token(W.email, W.pw);
const act = (id, a, body = {}) => api('POST', `/v1/stores/${W.storeId}/orders/${id}/${a}`, { token: m, body });
// um entregue + um aberto, para o extrato ter as tres situacoes
const od = await order(c1); await act(od.id, 'accept'); await act(od.id, 'status', { status: 'out_for_delivery' });
const code = (await api('GET', `/v1/orders/${od.id}`, { token: c1.tk })).body.tracking.deliveryCode; await act(od.id, 'status', { status: 'delivered', pickupCode: code });
const open = await order(c2); await act(open.id, 'accept');
async function grab(page, button, label) {
  await sleep(1500);
  const dl = page.waitForEvent('download', { timeout: 20000 }); await button.click(); const d = await dl;
  const path = `${S}/web/${label}-${d.suggestedFilename()}`; await d.saveAs(path);
  const buf = readFileSync(path); const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf; const dbl = buf.slice(3, 6).equals(Buffer.from([0xef, 0xbb, 0xbf]));
  const text = buf.toString('utf8'); const bad = /\uFFFD|Ã[£§©¡³ª]/.test(text);
  if (!bom || dbl || bad) throw new Error(`bom=${bom} duplo=${dbl} acentoQuebrado=${bad} ${d.suggestedFilename()}`);
  return { name: d.suggestedFilename(), text, lines: text.trim().split(/\r?\n/).length - 1, accents: [...new Set(text.match(/[À-ÿ]/g) ?? [])].join('') };
}
const lj = await context('b058', { viewport: { width: 390, height: 844 } }); const p = lj.page;
await lojistaLogin(p); await sleep(4000);
await step('BUG-058', 'extrato da loja: botão baixa o CSV pelo proxy, com BOM, e a soma bate com o resumo', async () => {
  await p.goto('https://lojista.webag.test/lojista/financeiro');
  await p.getByTestId('lojista.financeiro.kpi-result').waitFor(); await sleep(1000);
  const screen = (await p.getByTestId('lojista.financeiro.simulated').innerText()).replace(/\n+/g, ' / ');
  await p.getByTestId('lojista.financeiro.tab-statement').click(); await sleep(1500);
  const f = await grab(p, p.getByTestId('lojista.financeiro.export'), 'loja');
  const [h, ...rows] = f.text.replace(/^\uFEFF/, '').trim().split(/\r?\n/); const H = h.split(';');
  const col = (k) => rows.reduce((a, r) => a + Math.round(Number(r.split(';')[H.indexOf(k)].replace(/\./g, '').replace(',', '.')) * 100), 0);
  const api_ = (await api('GET', `/v1/stores/${W.storeId}/finance/summary?from=2026-12-25&to=2026-12-26`, { token: m })).body.simulated;
  const apiText = (await api('GET', `/v1/stores/${W.storeId}/finance/statement.csv?from=2026-12-25&to=2026-12-26`, { token: m })).text;
  if (col('comissao') !== api_.commission.amount || col('liquido') !== api_.result.amount) throw new Error(`csv com=${col('comissao')} liq=${col('liquido')} resumo=${JSON.stringify(api_)}`);
  const fmt = (c) => (c / 100).toFixed(2).replace('.', ',');
  if (!screen.includes(fmt(api_.result.amount)) ) throw new Error('tela não mostra o resultado ' + fmt(api_.result.amount) + ' :: ' + screen);
  await p.screenshot({ path: `${S}/web/extrato-058.png`, fullPage: true });
  return `${f.name} linhas=${f.lines} acentos="${f.accents}" comissao=${fmt(col('comissao'))} liquido=${fmt(col('liquido'))} | tela: ${screen.slice(0, 200)}`;
});
await lj.ctx.close();
const adm = await context('b058a'); const a = adm.page;
await adminLogin(a); await sleep(3000);
await step('BUG-058', 'admin Relatórios: operações, pedidos, receita, estornos e teste baixam com BOM', async () => {
  await a.goto('https://admin.webag.test/admin/relatorios'); await a.getByTestId('admin.relatorios.export-orders').waitFor(); await sleep(2000);
  const out = [];
  for (const [label, btn] of [['ops', a.getByTestId('admin.relatorios.export')], ['orders', a.getByTestId('admin.relatorios.export-orders')], ['revenue', a.getByTestId('admin.relatorios.export-revenue')], ['refunds', a.getByRole('button', { name: /Estornos.*CSV/i })], ['teste', a.getByRole('button', { name: 'Exportar CSV do teste' })]]) {
    if (!(await btn.count())) { out.push(`${label}: sem botão`); continue; }
    if (await btn.first().isDisabled()) { out.push(`${label}: desabilitado`); continue; }
    const f = await grab(a, btn.first(), label); out.push(`${label}: ${f.name} linhas=${f.lines} acentos="${f.accents}"`);
  }
  const names = await a.getByRole('button', { name: /CSV/ }).allInnerTexts();
  return out.join(' | ') + ' || botões: ' + names.join(', ');
});
await step('BUG-058', 'admin Comissões: CSV baixa com acentos', async () => {
  await a.goto('https://admin.webag.test/admin/comissoes'); await sleep(3000);
  const btn = a.getByRole('button', { name: /CSV/ }).first();
  await btn.waitFor(); await sleep(1000);
  const dl = a.waitForEvent('download'); await btn.click(); const d = await dl; const path = `${S}/web/com-${d.suggestedFilename()}`; await d.saveAs(path);
  const buf = readFileSync(path); return `${d.suggestedFilename()} bom=${buf[0] === 0xef} :: ${buf.toString('utf8').replace(/\r?\n/g, ' // ').slice(0, 300)}`;
});
await adm.ctx.close();
console.log('problemas:', problems.length); for (const x of problems) console.log('  ', x);
console.log(`TOTAL ${results.length} FALHA ${results.filter((r) => !r[1]).length}`);
