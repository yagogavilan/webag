import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { api, state, totp, S, step, results, randomUUID } from './lib.mjs';
import { w, sleep, token } from './lib3.mjs';
const sql = (q) => execFileSync('docker', ['exec', '-i', 'qa3-golive-postgres-1', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: q }).toString().trim();
const W = w(); const [c1, c2] = W.clients; c1.tk = await token(c1.email, c1.pw); c2.tk = await token(c2.email, c2.pw); const m = await token(W.email, W.pw);
const li = await api('POST', '/v1/auth/login', { body: { email: 'admin@webag.test', password: readFileSync(`${S}/run/admin.pw`, 'utf8').trim() } });
await sleep(31000 - (Date.now() % 30000));
const adm = (await api('POST', '/v1/auth/mfa/verify', { body: { mfaToken: li.body.mfaToken, code: totp(state().admin.secret) } })).body.tokens.accessToken;
await step('G4-AV-10', 'push só para quem ativou (1 por aparelho); favoritante com aparelho não recebe (provedor log)', async () => {
  for (const [c, n] of [[c1, 'aaaaaaaaaaaaaaaaaaaaaa'], [c2, 'bbbbbbbbbbbbbbbbbbbbbb']]) { const r = await api('PUT', '/v1/me/push-devices', { token: c.tk, body: { token: `ExponentPushToken[${n}]`, platform: 'android' } }); if (r.status !== 204) throw new Error(r.text); }
  await api('PUT', `/v1/me/favorites/stores/${W.storeId}`, { token: c2.tk, body: {} });
  const f = (await api('GET', `/v1/me/stores/${W.storeId}/follow`, { token: c1.tk })).body;
  const on = await api('PUT', `/v1/me/stores/${W.storeId}/follow`, { token: c1.tk, body: { acceptedTextVersion: f.consentVersion } }); if (on.status !== 200) throw new Error(on.text);
  const en = await api('PATCH', `/v1/admin/store-notices/stores/${W.storeId}`, { token: adm, body: { enabled: true, perDay: 1, perWeek: 2, perMonth: 8 } }); if (en.status !== 200) throw new Error(en.text);
  const s = await api('POST', `/v1/stores/${W.storeId}/notices`, { token: m, body: { text: 'Chegou novidade na loja.', channel: 'push', acceptOfferTerms: true }, headers: { 'idempotency-key': randomUUID() } });
  if (s.status >= 300) throw new Error(s.text);
  await sleep(15000);
  const hour = new Date(Date.now() - 3 * 3600_000).getUTCHours();
  const rows = sql(`select r.status || ':' || (case when r.user_id='${c1.id}' then 'ativou' when r.user_id='${c2.id}' then 'favoritou' else 'outro' end) from store_notice_recipients r join store_notices n on n.id=r.notice_id where n.store_id='${W.storeId}'`);
  const st = sql(`select status from store_notices where store_id='${W.storeId}' order by created_at desc limit 1`);
  return `resposta ${s.status} ${s.body.status}; hora SP ${hour}h; aviso=${st}; destinatários=[${rows.split('\n').join(', ')}]`;
});
