// Comportamento humano: F5 e navegacao por clique logo apos abrir o painel; e admin + lojista na mesma rede.
import { totp, context, state, ADMIN_PW, expect } from './lib.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function meter(page) { const m = { n: 0, r429: [] }; page.on('response', (r) => { m.n++; if (r.status() === 429) m.r429.push(new URL(r.url()).pathname); }); return m; }
const report = (label, m) => console.log(`${label}: ${m.n} respostas, ${m.r429.length} com 429 (static: ${m.r429.filter((x) => x.startsWith('/_next/static')).length})`);
async function loginAdmin(a) {
  await a.goto('https://admin.webag.test/admin/entrar'); await sleep(2000);
  await a.getByTestId('admin.login.email-input').fill('admin@webag.test');
  await a.getByTestId('admin.login.password-input').fill(ADMIN_PW);
  await a.getByTestId('admin.login.submit').click();
  await a.getByTestId('admin.login.totp-input').waitFor();
  await sleep(31000 - (Date.now() % 30000));
  await a.getByLabel('Dígito 1 de 6').pressSequentially(totp(state().admin.secret));
  await expect(a.getByTestId('user-name')).toBeVisible();
}
const c = await context('rl2'); const a = c.page; await loginAdmin(a); await sleep(8000);
let m = meter(a);
for (const id of ['nav-lojas', 'nav-convidados', 'nav-banners', 'nav-financeiro', 'nav-flags', 'nav-lojas']) { const l = a.getByTestId(id); if (await l.count()) await l.first().click(); else console.log('sem', id); await sleep(1500); }
report('admin: 6 cliques no menu, 1,5 s entre eles', m); a.removeAllListeners('response');
await sleep(8000); m = meter(a);
for (let i = 0; i < 2; i++) { await a.reload({ waitUntil: 'domcontentloaded' }); await sleep(900); }
await a.reload({ waitUntil: 'load' }).catch(() => {}); await sleep(4000);
report('admin: F5 tres vezes em ~3 s', m); a.removeAllListeners('response');
console.log('    tela depois:', (await a.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' / ').slice(0, 200));
await a.screenshot({ path: '/tmp/claude-0/s/673438776317/scratchpad/qa2/web/rl-f5.png' });
// duas pessoas na mesma rede: admin recarrega enquanto o lojista abre o cadastro
await sleep(8000);
const l = await context('rl2-lj', { viewport: { width: 390, height: 844 } }); const ml = meter(l.page); const ma = meter(a);
await Promise.all([a.goto('https://admin.webag.test/admin', { waitUntil: 'load' }).catch(() => {}), (async () => { await sleep(300); await l.page.goto('https://lojista.webag.test/lojista/cadastro', { waitUntil: 'load' }).catch(() => {}); })()]);
await sleep(4000); report('mesma rede: admin', ma); report('mesma rede: lojista/cadastro', ml);
await l.page.screenshot({ path: '/tmp/claude-0/s/673438776317/scratchpad/qa2/web/rl-lojista.png' });
await l.ctx.close(); await c.ctx.close();
