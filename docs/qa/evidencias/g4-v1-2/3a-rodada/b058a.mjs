import { readFileSync } from 'node:fs';
import { api, context, step, state, expect, problems, results, S } from './lib.mjs';
import { w, sleep, token, order, lojistaLogin, adminLogin } from './lib3.mjs';
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw);
const m = await token(W.email, W.pw);
const act = (id, a, body = {}) => api('POST', `/v1/stores/${W.storeId}/orders/${id}/${a}`, { token: m, body });
async function grab(page, button, label) {
  await sleep(1500);
  const dl = page.waitForEvent('download', { timeout: 20000 }); await button.click(); const d = await dl;
  const path = `${S}/web/${label}-${d.suggestedFilename()}`; await d.saveAs(path);
  const buf = readFileSync(path); const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf; const dbl = buf.slice(3, 6).equals(Buffer.from([0xef, 0xbb, 0xbf]));
  const text = buf.toString('utf8'); const bad = /\uFFFD|Ã[£§©¡³ª]/.test(text);
  if (!bom || dbl || bad) throw new Error(`bom=${bom} duplo=${dbl} acentoQuebrado=${bad} ${d.suggestedFilename()}`);
  return { name: d.suggestedFilename(), text, lines: text.trim().split(/\r?\n/).length - 1, accents: [...new Set(text.match(/[À-ÿ]/g) ?? [])].join('') };
}
const adm = await context('b058a'); const a = adm.page;
await adminLogin(a); await sleep(3000);
await step('BUG-058', 'admin Relatórios: operações, pedidos, receita, estornos e teste baixam com BOM', async () => {
  await a.goto('https://admin.webag.test/admin/relatorios'); await sleep(4000); await a.getByTestId('admin.relatorios.see-orders-link').click(); await a.getByTestId('admin.relatorios.export-orders').waitFor(); await sleep(2000);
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
  await a.goto('https://admin.webag.test/admin/financeiro'); await sleep(3000);
  const btn = a.getByRole('button', { name: /CSV/ }).first();
  await btn.waitFor(); await sleep(1000);
  const dl = a.waitForEvent('download'); await btn.click(); const d = await dl; const path = `${S}/web/com-${d.suggestedFilename()}`; await d.saveAs(path);
  const buf = readFileSync(path); return `${d.suggestedFilename()} bom=${buf[0] === 0xef} :: ${buf.toString('utf8').replace(/\r?\n/g, ' // ').slice(0, 300)}`;
});
await adm.ctx.close();
console.log('problemas:', problems.length); for (const x of problems) console.log('  ', x);
console.log(`TOTAL ${results.length} FALHA ${results.filter((r) => !r[1]).length}`);
