import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
export const API = 'https://api.webag.test';
export const results = [];
export function check(id, name, cond, extra) {
  results.push({ id, name, ok: !!cond });
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${id} ${name}${!cond && extra !== undefined ? ' :: ' + JSON.stringify(extra).slice(0, 400) : ''}`);
}
export function summary() { console.log(`\nTOTAL ${results.length}; OK ${results.filter(r => r.ok).length}; FALHA ${results.filter(r => !r.ok).length}`); }
export async function api(method, path, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(API + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, body: json, text };
}
export async function mailCode(email) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`http://mailpit:8025/api/v1/search?query=${encodeURIComponent('to:' + email)}`)).json();
    for (const m of list.messages ?? []) {
      const full = await (await fetch(`http://mailpit:8025/api/v1/message/${m.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(full.Text)?.[1];
      if (code) return code;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  return null;
}
export async function mails(email) {
  const list = await (await fetch(`http://mailpit:8025/api/v1/search?query=${encodeURIComponent('to:' + email)}&limit=50`)).json();
  const out = [];
  for (const m of list.messages ?? []) { const full = await (await fetch(`http://mailpit:8025/api/v1/message/${m.ID}`)).json(); out.push({ subject: full.Subject, text: full.Text }); }
  return out;
}
export function totp(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = ''; for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const uploadLog = [];
/** upload real: presign na API, POST multipart no armazenamento via nginx (arquivos.webag.test), complete */
export async function upload(token, meta, file) {
  const bytes = readFileSync(file);
  const created = await api('POST', '/v1/uploads', { token, body: { ...meta, contentType: 'image/jpeg', sizeBytes: bytes.length } });
  if (created.status !== 201) return { step: 'presign', status: created.status, body: created.body };
  const form = new FormData();
  for (const [k, v] of Object.entries(created.body.upload.fields)) form.set(k, v);
  form.set('file', new Blob([bytes], { type: 'image/jpeg' }), 'f.jpg');
  const put = await fetch(created.body.upload.url, { method: 'POST', body: form });
  if (put.status >= 300) return { step: 'storage', status: put.status, url: created.body.upload.url, body: (await put.text()).slice(0, 200) };
  const done = await api('POST', `/v1/uploads/${created.body.id}/complete`, { token, body: {} });
  return { step: 'complete', status: done.status, body: done.body, id: created.body.id };
}
export const state = existsSync('/smoke/state.json') ? JSON.parse(readFileSync('/smoke/state.json', 'utf8')) : {};
export const save = () => writeFileSync('/smoke/state.json', JSON.stringify(state, null, 1));
export { randomUUID };
