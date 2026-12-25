import https from 'node:https';
import { readFileSync } from 'node:fs';
import { createHmac, randomUUID } from 'node:crypto';
import pw from '/home/user/webag/apps/web/node_modules/@playwright/test/index.js';
export const { chromium, expect } = pw;
export const S = '/tmp/claude-0/s/673438776317/scratchpad/qa2';
const ca = readFileSync(`${S}/tls/ca.pem`);
export { randomUUID };
export const ADMIN_PW = readFileSync(`${S}/run/admin.pw`, 'utf8').trim();
export const state = () => JSON.parse(readFileSync(`${S}/smoke/state.json`, 'utf8'));
export function api(method, path, { token, body, headers = {} } = {}) {
  const data = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = https.request({ host: '127.0.0.1', port: 443, servername: 'api.webag.test', ca, method, path,
      headers: { host: 'api.webag.test', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...headers } }, (res) => {
      let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch {} resolve({ status: res.statusCode, body: j, text: t }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
export async function mailCode(email) {
  for (let i = 0; i < 60; i++) {
    const list = await (await fetch(`http://127.0.0.1:18025/api/v1/search?query=${encodeURIComponent('to:' + email)}`)).json();
    for (const m of list.messages ?? []) { const full = await (await fetch(`http://127.0.0.1:18025/api/v1/message/${m.ID}`)).json(); const c = /\b(\d{6})\b/.exec(full.Text)?.[1]; if (c) return c; }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}
export function totp(secret, at = Date.now()) {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))); const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(msg).digest(); const o = h[h.length - 1] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const problems = [];
export async function context(name, opts = {}) {
  const ctx = await chromium.launchPersistentContext(`${S}/web/prof-${name}-${Date.now()}`, {
    executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
    args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP *.webag.test 127.0.0.1', '--ignore-certificate-errors-spki-list=NJIYRIHYg+vmkmjYkcVvpzBvrNJj0ESJakO89k7/XrI='],
    locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...opts,
  });
  ctx.setDefaultTimeout(20000);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${name}] console ${page.url()} :: ${m.text().slice(0, 250)}`); });
  page.on('pageerror', (e) => problems.push(`[${name}] pageerror ${e.message.slice(0, 250)}`));
  page.on('response', (r) => { if (r.status() >= 500) problems.push(`[${name}] HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 150)}`); });
  return { ctx, page };
}
export const results = [];
export async function step(id, name, fn) {
  await new Promise((r) => setTimeout(r, 4000));
  try { const extra = await fn(); results.push([id, true]); console.log(`OK    ${id} ${name}${extra ? ' :: ' + extra : ''}`); }
  catch (e) { results.push([id, false]); console.log(`FALHA ${id} ${name} :: ${e.message.split('\n').slice(0, 6).join(' | ').slice(0, 600)}`); }
}
