import { api, check, totp, upload, state, save, summary } from './lib.mjs';
const email = 'admin@webag.test';
const login = await api('POST', '/v1/auth/login', { body: { email, password: process.env.ADMIN_PW } });
check('S01', 'login do admin do seed', login.status === 200, login);
console.log('  chaves:', Object.keys(login.body ?? {}), 'mfaSetupRequired=', login.body?.mfaSetupRequired);
let token = login.body.tokens?.accessToken; let refresh = login.body.tokens?.refreshToken;
const blocked = await api('GET', '/v1/admin/parameters', { token });
check('S02', 'sem 2o fator o admin nao acessa rota admin', [401, 403].includes(blocked.status), blocked.status);
const setup = await api('POST', '/v1/admin/totp/setup', { token, body: {} });
const secret = setup.body?.secret ?? /secret=([A-Z2-7]+)/.exec(setup.body?.otpauthUrl ?? '')?.[1];
check('S03', 'setup do TOTP', setup.status < 300 && secret, setup);
const conf = await api('POST', '/v1/admin/totp/confirm', { token, body: { code: totp(secret) } });
check('S04', 'confirmacao do TOTP', conf.status === 200, conf);
if (conf.body?.tokens) { token = conf.body.tokens.accessToken; refresh = conf.body.tokens.refreshToken; }
let ok = await api('GET', '/v1/admin/parameters', { token });
if (ok.status !== 200) { const r = await api('POST', '/v1/auth/refresh', { body: { refreshToken: refresh } }); token = r.body.tokens?.accessToken ?? r.body.accessToken; ok = await api('GET', '/v1/admin/parameters', { token }); }
check('S05', 'admin com 2o fator lista parametros', ok.status === 200, ok);
state.admin = { token, refresh, secret }; save();
const up = await upload(token, { purpose: 'banner' }, '/smoke/banner.jpg');
check('S06', 'upload de imagem de banner (armazenamento)', up.status === 200, up);
summary();
