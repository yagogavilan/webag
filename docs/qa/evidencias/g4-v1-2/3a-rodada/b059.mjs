import { context, expect, problems, S, state } from './lib.mjs';
import { w, sleep, lojistaLogin, adminLogin } from './lib3.mjs';
const meters = new Map();
function meter(name, page) { const m = { n: 0, st: 0, st429: 0, o429: [], nav429: 0 }; meters.set(name, m);
  page.on('response', (r) => { m.n++; const p = new URL(r.url()).pathname; const s = /^\/(_next\/static|brand|fonts)\//.test(p); if (s) m.st++; if (r.status() === 429) { if (s) m.st429++; else m.o429.push(p + (r.request().headers()['next-router-prefetch'] || p.includes('_rsc') ? '(prefetch)' : '')); if (r.request().isNavigationRequest()) m.nav429++; } }); return m; }
const reset = () => { for (const m of meters.values()) { m.n = 0; m.st = 0; m.st429 = 0; m.o429 = []; m.nav429 = 0; } };
const report = (label) => { console.log('## ' + label); for (const [k, m] of meters) if (m.n) { const c = {}; for (const p of m.o429) c[p] = (c[p] ?? 0) + 1; console.log(`   ${k}: ${m.n} respostas (${m.st} estaticos); 429 em estatico=${m.st429}; 429 em pagina/api/proxy=${m.o429.length}; navegacao 429=${m.nav429} ${m.o429.length ? JSON.stringify(c).slice(0, 300) : ''}`); } };
const noCache = async (page) => { const c = await page.context().newCDPSession(page); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); };
const adm = await context('r059a'); const a = adm.page; await noCache(a); meter('admin', a);
await adminLogin(a); await sleep(3000);
const lj = await context('r059l', { viewport: { width: 390, height: 844 } }); const l = lj.page; await noCache(l); meter('lojista', l);
await lojistaLogin(l); await sleep(3000);
await a.goto('https://admin.webag.test/admin'); await l.goto('https://lojista.webag.test/lojista/pedidos'); await sleep(6000);
async function f5(page, n, gap) { for (let i = 0; i < n; i++) { await page.reload({ waitUntil: 'domcontentloaded' }).catch((e) => console.log('   reload', e.message.split('\n')[0])); await sleep(gap); } await page.waitForLoadState('load').catch(() => {}); await sleep(3000); }
const alive = async (label) => { const t = (await a.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' / ').slice(0, 90); const t2 = (await l.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' / ').slice(0, 90); console.log(`   ${label} telas -> admin: ${t} || lojista: ${t2}`); };
const pause = async () => { await sleep(8000); reset(); };
await pause(); await f5(a, 3, 900); report('admin: F5 3x em ~3 s (cenario original a)'); await alive('');
await pause(); await f5(a, 6, 900); report('admin: F5 6x, 1 por segundo'); await alive('');
await pause(); await f5(l, 6, 900); report('lojista: F5 6x, 1 por segundo'); await alive('');
await pause(); await Promise.all([f5(a, 3, 900), f5(l, 3, 900)]); report('admin + lojista, F5 3x cada ao mesmo tempo, mesmo IP'); await alive('');
await pause(); { const lj2 = await context('r059c', { viewport: { width: 390, height: 844 } }); await noCache(lj2.page); meter('visitante-cadastro', lj2.page);
  await Promise.all([a.reload({ waitUntil: 'load' }).catch(() => {}), (async () => { await sleep(300); await lj2.page.goto('https://lojista.webag.test/lojista/cadastro', { waitUntil: 'load' }).catch(() => {}); })()]); await sleep(4000); report('admin recarrega + outra pessoa abre o cadastro 0,3 s depois (cenario original b)');
  await lj2.page.getByTestId('lojista.signup.submit').click(); await sleep(800); console.log('   cadastro interativo (validacao do cliente aparece, URL nao muda):', new URL(lj2.page.url()).search === '', /obrigat|Informe|Digite/i.test(await lj2.page.locator('body').innerText())); await lj2.ctx.close(); meters.delete('visitante-cadastro'); }
await pause(); await f5(a, 10, 500); report('ESTRESSE admin: F5 10x em ~5 s'); await alive('');
await sleep(5000); await a.reload(); await sleep(5000); await alive('5 s depois do estresse:');
await a.screenshot({ path: `${S}/web/rl3-admin.png` }); await l.screenshot({ path: `${S}/web/rl3-lojista.png` });
await lj.ctx.close(); await adm.ctx.close();
console.log('problemas:', problems.length); for (const x of problems.filter((x) => !/429/.test(x)).slice(0, 10)) console.log('  ', x);
