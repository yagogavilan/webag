import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPANY_VARIABLES } from '../../modules/admin/legal-variables.js';

/**
 * Configuração de produção que o resto da suíte não sobe (nginx e compose). A prova contra um nginx de verdade é
 * `infra/scripts/check-nginx-headers.sh` (precisa de Docker); aqui o CI barra a regressão no texto.
 */
const infra = (file: string): string => readFileSync(new URL(`../../../../../infra/${file}`, import.meta.url), 'utf8');

const HOSTS = { ADMIN_HOST: 'admin.test', LOJISTA_HOST: 'lojista.test' };

/** Avalia o `map "$server_name$uri" $webag_permissions_policy` como o nginx: a primeira expressão que casa, senão `default`. */
function policyFor(serverName: string, uri: string): string {
  const template = infra('nginx/templates/00-global.conf.template');
  const block = /map "\$server_name\$uri" \$webag_permissions_policy \{([\s\S]*?)\n\}/.exec(template)![1]!;
  const lines = [...block.matchAll(/^\s*(default|"~[^"]*")\s+"([^"]*)";/gm)].map((m) => ({ key: m[1]!, value: m[2]! }));
  const rendered = (key: string) => key.slice(2, -1).replace(/\$\{(\w+)\}/g, (_, name: keyof typeof HOSTS) => HOSTS[name]);
  const hit = lines.find((l) => l.key !== 'default' && new RegExp(rendered(l.key)).test(`${serverName}${uri}`));
  return (hit ?? lines.find((l) => l.key === 'default')!).value;
}

describe('nginx: geolocalização só nos painéis (B3, WB-421)', () => {
  it.each([
    ['admin.test', '/admin'],
    ['admin.test', '/admin/lojas/1'],
    ['lojista.test', '/lojista'],
    ['lojista.test', '/lojista/onboarding/2'],
  ])('%s%s libera só a própria origem', (host, uri) => {
    expect(policyFor(host, uri)).toContain('geolocation=(self)');
  });

  it.each([
    ['admin.test', '/administracao'],
    ['admin.test', '/api/session/admin'],
    ['admin.test', '/lojista'],
    ['lojista.test', '/admin'],
    ['www.test', '/admin'],
    ['api.test', '/admin'],
    ['files.test', '/lojista/x.jpg'],
  ])('%s%s continua bloqueado', (host, uri) => {
    expect(policyFor(host, uri)).toContain('geolocation=()');
  });

  it('o snippet usa o mapa e não há outro Permissions-Policy fixo', () => {
    expect(infra('nginx/snippets/security-headers.conf')).toContain('add_header Permissions-Policy $webag_permissions_policy always;');
    expect(infra('nginx/templates/default.conf.template')).not.toMatch(/add_header Permissions-Policy/);
  });
});

describe('APP_DOWNLOAD_HOSTS chega à API em produção (SEC-236, DEC-161)', () => {
  const STORES = 'https://play.google.com/store/apps/details?id=br.com.webag.app,https://play.google.com/apps/testing/br.com.webag.app';

  it('o compose repassa a variável, com os prefixos do app da Webag na Play como padrão', () => {
    expect(infra('docker-compose.prod.yml')).toContain(`APP_DOWNLOAD_HOSTS: \${APP_DOWNLOAD_HOSTS:-${STORES}}`);
  });

  it.each(['env.prod.example', 'env.example'])('%s documenta o padrão', (file) => {
    expect(infra(file)).toContain(`\nAPP_DOWNLOAD_HOSTS=${STORES}\n`);
  });
});

describe('composição de produção (BUG-051, 052, 053; DEC-168). A prova de verdade é `infra/scripts/smoke-prod-compose.sh`', () => {
  const sites = infra('nginx/templates/default.conf.template');

  it('BUG-051: o host público de arquivos recusa PUT e DELETE, e a API grava pela rede interna', () => {
    expect(sites).toContain('limit_except GET HEAD POST OPTIONS {');
    expect(infra('docker-compose.prod.yml')).toContain('S3_INTERNAL_ENDPOINT: ${S3_INTERNAL_ENDPOINT:-}');
    expect(infra('env.prod.example')).toContain('\nS3_INTERNAL_ENDPOINT=http://storage:9000\n');
    // A API só consegue recusar `storage-local` sem o endereço interno se o compose repassar o perfil (revisão v1.2 §9.7-2).
    expect(infra('docker-compose.prod.yml')).toContain('COMPOSE_PROFILES: ${COMPOSE_PROFILES:-}');
  });

  it('BUG-052: o init-tls termina subindo todos os serviços, também no modo autoassinado', () => {
    const script = infra('scripts/init-tls.sh');
    expect(script).toMatch(/up_all\(\) \{[\s\S]*?\$P up -d\n/);
    expect(script.match(/^\s*up_all$/gm)).toHaveLength(3); // certificado já existente, autoassinado e real
  });

  it('BUG-053: api e web são resolvidos a cada requisição, nunca fixados na carga da configuração', () => {
    expect(infra('nginx/templates/00-global.conf.template')).toMatch(/^resolver 127\.0\.0\.11 /m);
    expect(sites).not.toMatch(/proxy_pass http:\/\//);
  });

  it('o IP fixo do nginx fica fora da faixa dos IPs automáticos', () => {
    expect(infra('docker-compose.prod.yml')).toContain('ip_range: 172.30.0.128/25');
  });
});

describe('guia de go-live do teste, §3 (WB-420 C1)', () => {
  const guide = readFileSync(new URL('../../../../../docs/deploy/guia-go-live-teste-v1-2.md', import.meta.url), 'utf8');
  const section = guide.slice(guide.indexOf('\n## 3. '), guide.indexOf('\n## 4. '));

  it('cita toda variável que o seed escreve nos textos legais e toda obrigatória do compose', () => {
    const required = [...infra('docker-compose.prod.yml').matchAll(/\$\{([A-Z0-9_]+):\?/g)].map((m) => m[1]!);
    const missing = [...new Set([...COMPANY_VARIABLES, ...required])].filter((name) => !section.includes(name));
    expect(missing).toEqual([]);
  });
});
