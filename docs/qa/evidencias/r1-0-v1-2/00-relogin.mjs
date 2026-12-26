import { api, check, totp, state, save } from './lib.mjs';
const l = await api('POST', '/v1/auth/login', { body: { email: 'admin@webag.test', password: process.env.ADMIN_PW } });
const v = await api('POST', '/v1/auth/mfa/verify', { body: { mfaToken: l.body.mfaToken, code: totp(state.admin.secret) } });
check('S01b', 'login do admin em 2 passos (senha + TOTP)', l.body.mfaRequired === true && v.status === 200, [l.status, v.status, v.body]);
state.admin.token = v.body.tokens.accessToken; state.admin.refresh = v.body.tokens.refreshToken; save();
