# Revisão de segurança: v1.2 leva B e rodada de fechamento (2026-12-25)

- **Autor:** security-engineer. **Base:** `f74f258` (main) até `527c00a` (HEAD de `claude/admiring-lamport-62tq1a`).
- **Parecer:** **APROVADO COM RESSALVAS** para o G4 do teste fechado (sem Crítica nem Alta). Duas Médias (SEC-241, SEC-244) são **condição para o go-live**. Detalhe em §6.
- Contexto lido: DEC-150 a DEC-163, threat model v1.1 §20 e §21, ADR-021, ADR-022, revisão do TL `v1-2-leva-a-2026-12-25.md`, guia `docs/deploy/guia-go-live-teste-v1-2.md`.

## 1. Escopo

| Área | Commits | Profundidade |
|---|---|---|
| API leva B | `9c0d647` (novidades das lojas, limites, páginas de promoção, migração 0069) | Alta: `modules/notices/*` lido inteiro; `discovery/banners*`, `promo-pages*`, `feedback` (remoção), `media` (finalidade `store_notice`), `privacy/*`, `reports` |
| API correções SEC-234..240 | `c0672af` (migração 0068) | Alta: `admin/test-access*`, `feature-flags.service`, `app-version*`, `orders` (antiabuso, ausência, revisão), `stores.service` (ponto), gatilho SEC-240 |
| API fechamento | `96d21f4`, `6b2760a`, `8f284f4`, `e00047e` (migração 0070) | Alta em `orders` (teto diário, bloqueados), `reports`/`finance` (CSV, `settlement`), `push.transport`; média no resto (feeds, favoritos) |
| Cupons R2.2 (DEC-150) | `e9899b5`, `08e9829` | Focada nos 3 pontos pedidos: `coupons:activate`, quem paga, cupom no modo direto. O motor inteiro **não** foi relido linha a linha (ver §5) |
| App | `2f4771a`, `8017cc6`, `73d9110`, `71063fa` | Média: push/deep link, novidades e consentimento, promoção, "Atualize o app", revisão da falta |
| Painéis web | `61a1a3f`, `3bf8837`, `d01e7b9`, `4e3c1c3`, `28ea85a`, `d30e9a1`, `f094815` | Média: clientes de API novos, BFF (sem mudança no range), espelho de permissões, padrões perigosos por busca |
| Infra | `6b2760a` (nginx B3, `APP_DOWNLOAD_HOSTS`) | Alta: template, snippet, script de conferência executado |

Fora: `docs/` de outros papéis, marketing, protótipos; alterações não commitadas de outros agentes em `apps/web` (vistas no `git status`, não revisadas).

## 2. Método e testes executados (neste container, Docker com PostgreSQL 18/PostGIS e Redis 8)

| Comando | Resultado |
|---|---|
| `REQUIRE_DB_ROLES=1 TEST_DB_NAME=webag_sec_test TEST_REDIS_DB=13 npx vitest run --config ./vitest.config.e2e.ts` com `v12-notices`, `v12-promo-pages`, `v12-direct-mode`, `v12-security`, `v12-payment-switch`, `v12-payment-confirmation`, `rbac`, `view-as`, `contract`, `production-boot`, `r2-campaigns`, `qa-r2-reteste`, `db-roles`, `db-role-boot` | **14 arquivos, 159/159 verdes** (119 s) |
| `npx vitest run src/modules/notices src/modules/notifications/push.transport.spec.ts src/platform/config src/platform/openapi src/modules/finance/domain` (API, unitários) | **10 arquivos, 288/288** |
| `npx vitest run src/lib/admin-permissions.spec.ts src/lib/admin-access.spec.ts src/lib/lojista-access.spec.ts src/server` (web) | **18 arquivos, 150/150** |
| `npx jest __tests__/push-open.test.ts notices.test.tsx no-show.test.tsx promo.test.tsx` (app) | **4 suítes, 28/28** |
| Script próprio comparando `ADMIN_PERMISSIONS` da API e do web | **65 x 65 chaves, 0 diferenças** |
| `sh infra/scripts/check-nginx-headers.sh` (nginx:stable-alpine real com os templates) | **14/14 ok** (geolocalização `(self)` só em `/admin` no host do admin e `/lojista` no host do lojista) |
| PoC `docs/seguranca/poc/sec-241-guest-claim.e2e-spec.ts.txt` (rodada em `apps/api/test/` e retirada) | **2/2 confirmam o SEC-241** |
| `pnpm audit --prod` | 1 crítica, 7 altas (nenhuma introduzida no range: lockfile sem mudança desde 2026-11-19); triagem no SEC-244 |
| Busca de segredos no diff (`APP_USR-`, `-----BEGIN`, AWS, `AIza`, `ghp_`, senha literal) e `google-services.json` versionado | Nada encontrado |
| Busca no diff do front por `dangerouslySetInnerHTML`, `innerHTML`, `window.open`, `eval`, `console.log` | Nada; `AsyncStorage` guarda só versão e link de atualização (não sensível) |

## 3. Achados

| ID | Sev. | Status | Resumo | Dono |
|---|---|---|---|---|
| SEC-241 | Média | Aberto | Convite do teste fechado reivindicado com e-mail ou celular **sem prova de posse**: fura o SEC-234 e tranca o convidado | backend-dev |
| SEC-242 | Baixa | Aberto | `APP_DOWNLOAD_HOSTS` compara só o host; o guia manda acrescentar `expo.dev` (qualquer conta Expo hospeda APK ali) | backend-dev; guia WB-420 |
| SEC-243 | Baixa | Aberto | `store_notice_recipients` (quem recebeu cada aviso) fica até a exclusão da conta; o teto por cliente só precisa de 7 dias | backend-dev |
| SEC-244 | Média | Aberto | `engine.io` 6.6.11 e `ws` 8.21.3 com DoS públicos (GHSA-v775-f652-7rv6, GHSA-c8pq-854x-25q2, GHSA-37g9-w4hg-h9qr) no gateway Socket.IO exposto | backend-dev |

#### SEC-241 | Severidade: Média | Status: Aberto
- **Onde:** `apps/api/src/modules/admin/test-access.service.ts:40-52` (`claim` casa `email_key` OU `phone`), `:44` (celular, nunca verificado no sistema), `:55` (`claimAtSignup` com e-mail ainda não confirmado), `:66`; `identity/auth.service.ts:93` (reivindica na transação do cadastro); `identity/auth.service.ts:142-158` (`correctEmail` troca o e-mail não confirmado e não revê o convite); `orders/orders.service.ts:198` (`assertCanOrder` só olha `claimed_by_user_id`).
- **Problema:** a linha da lista de convidados é presa à conta no cadastro por um identificador que ninguém provou possuir. Depois disso o pedido só confere "esta conta tem uma linha", não "o e-mail confirmado desta conta é o convidado".
- **Cenário de ataque (provado em e2e; PoC em `docs/seguranca/poc/sec-241-guest-claim.e2e-spec.ts.txt`, copiar para `apps/api/test/` como `.e2e-spec.ts` para rodar; hoje as asserções passam = falha presente):** (a) Celular: o fundador convida um lojista pelo celular (o guia sugere "e-mail ou celular"; celular de loja costuma ser público). O atacante cria conta com o próprio e-mail e esse celular (201), confirma o próprio e-mail e faz pedido (201). (b) E-mail: o atacante cadastra `vitima<tag>+x@gmail.com` (o apelido cai na mesma linha), chama `POST /v1/auth/email/correct` para o e-mail dele, confirma e faz pedido (201); a convidada verdadeira recebe **403 `NOT_INVITED`** ao criar a conta. Consequência provável, não executada: a exportação de dados do atacante (`testInvitation`) devolve nome e celular da linha. Volta o cenário do SEC-234 (pedidos falsos contra as 10 lojas) por quem conhece um contato da lista, e tira um convidado do teste.
- **Correção recomendada:** (1) no cadastro, com o teste fechado, só **conferir** que existe linha livre para o `email_key` (sem reivindicar); reivindicar em `verifyEmail`, pelo e-mail confirmado; (2) em `assertCanOrder`, exigir `test_guests.email_key = normalizeEmailAlias(users.email)` com `email_verified_at` preenchido (a linha reivindicada por outra conta continua recusando); (3) `correctEmail` e a troca de e-mail soltam a linha na mesma transação; (4) não reivindicar por celular enquanto não houver verificação por SMS: convite só com e-mail (o admin pode manter o celular como anotação) e ajustar o texto 5.7 do guia. Exemplo de (2): `where(and(eq(testGuests.claimedByUserId, userId), eq(testGuests.emailKey, normalizeEmailAlias(user.email))))`.
- **Como verificar a correção:** os 2 cenários da PoC viram 403 `NOT_INVITED` no pedido; a convidada verdadeira cria conta (201) e pede (201); o e2e atual `v12-security.e2e-spec.ts:128-130` (convite só por celular abre conta) muda de expectativa.

#### SEC-242 | Severidade: Baixa | Status: Aberto
- **Onde:** `apps/api/src/modules/admin/app-version.service.ts:28-37` (só `hostname`); `docs/deploy/guia-go-live-teste-v1-2.md:304` ("acrescente `,expo.dev`").
- **Problema:** host permitido não diz de quem é o arquivo. Em `expo.dev` qualquer conta publica um APK; em `play.google.com` qualquer app tem página.
- **Cenário:** admin com sessão e TOTP comprometidos (ou insider) põe `minVersion` alta e um link `https://expo.dev/artifacts/eas/<apk do atacante>`: os ~30 aparelhos são levados a instalar o APK. A reautenticação, a auditoria e a defesa na leitura (`:61`) já tornam isso caro; por isso Baixa.
- **Correção recomendada:** trocar a lista de hosts por lista de **prefixos** (`APP_DOWNLOAD_URL_PREFIXES`, ex.: `https://play.google.com/store/apps/details?id=br.com.webag`, `https://testflight.apple.com/join/<código>`, `https://expo.dev/accounts/<conta-webag>/`), ou tirar a sugestão do `expo.dev` do guia e usar só Play teste interno e TestFlight.
- **Como verificar:** com o prefixo configurado, `https://expo.dev/artifacts/eas/x.apk` e `https://play.google.com/store/apps/details?id=com.outro` dão 400.

#### SEC-243 | Severidade: Baixa | Status: Aberto
- **Onde:** `apps/api/src/modules/privacy/privacy-map.ts` (`store_notice_recipients`: apagado só na exclusão); `notices/dispatch.service.ts` (`classify` lê só a semana corrente).
- **Problema:** o registro "quem recebeu qual aviso de qual loja" é perfil de interesse do cliente e fica sem prazo; a finalidade (no máximo 1 push por aviso e teto por cliente) acaba em 7 dias (LGPD art. 6º III e 15).
- **Correção recomendada:** passo no `retention.service.ts` apagando linhas com mais de 30 dias (aviso já fechado) e o prazo no `PRIVACY_MAP`. A contagem `recipients_count` do aviso já guarda o agregado.
- **Como verificar:** e2e da retenção: linha de 31 dias apagada, a de 6 dias fica; o teto por cliente continua valendo.

#### SEC-244 | Severidade: Média | Status: Aberto
- **Onde:** `pnpm-lock.yaml` (`engine.io@6.6.11`, `ws@8.21.3`, via `socket.io@4.8.4` em `apps/api`); avisos publicados em 2026-12-01 e 2026-12-04, depois do último lockfile (2026-11-19).
- **Problema:** o gateway de tempo real roda no mesmo processo da API e é alcançável pelo nginx. Os avisos descrevem esgotamento de memória e erro de upgrade não tratado sem autenticação.
- **Cenário:** qualquer pessoa que ache o host da API (está no APK) manda upgrades/pongs malformados e derruba ou trava o processo: pedidos, painel e status ficam fora para as 10 lojas até reiniciar.
- **Correção recomendada:** `pnpm.overrides` com `engine.io >=6.6.13` e `ws >=8.23.0` (ou `socket.io` que já os traga), `pnpm install`, e2e do tempo real e do `contract`.
- **Como verificar:** `pnpm audit --prod` sem os três GHSA; e2e do gateway verde.
- **Triagem do resto do audit (sem SEC):** `cross-spawn` (1 crítica, 3 altas) vem de `argon2 > cross-env`, script de instalação e falha só no Windows: não alcança o servidor Linux. `domutils` (2 altas) vem de `react-native-svg > css-select` no app, que só desenha SVG embutido (logos e banners são imagens): sem entrada externa. Reavaliar quando houver atualização dos pacotes-pai.

## 4. Verificação dos pontos pedidos

| # | Ponto | Veredito | Evidência |
|---|---|---|---|
| 1a | Follow/unfollow | OK. Só a conta logada (`v1/me/...`), loja aprovada, versão do texto conferida (409 `CONSENT_OUTDATED`), reativar = consentimento novo; o app manda a versão do texto exibido | `notices/follows.service.ts:36-52`; `public-notices.controller.ts:15-40`; e2e `v12-notices` "opt-in por loja"; app `FollowRow.tsx:55-77` |
| 1b | "Quem ativou" | OK (LGPD). Só o dono (`settings`); resposta só `firstName` e `neighborhood`, cursor pelo id da adesão; `X-View-As` negado por padrão (handler sem `@ViewAs`) | `follows.service.ts:88-104`; `store-notices.controller.ts:41-45`; `identity/view-as.service.ts:147-154` |
| 1c | Cotas e janela no servidor | OK. Cota dia/semana/mês e janela `aviso_loja_janela` conferidas na criação sob `FOR UPDATE` da linha de limite e de novo no envio; teto por cliente sob trava global | `notices.service.ts:134-152`; `dispatch.service.ts:80-110`, `:122`; e2e "fora da janela agenda", "teto por cliente" |
| 1d | Corrida de envio duplo | OK. 2 publicações para 1 vaga: só 1 passa; destinatário marcado `sent` antes do provedor; push só repete com falha certa de envio | `notices.service.ts:134`; e2e "2 envios simultâneos para 1 vaga"; `push.transport.ts` + spec |
| 1e | Imagem sem EXIF | OK. Original trocado pela versão WebP sem metadados; imagem de outra loja 404 | `media/media.service.ts:147`; `notices.service.ts:127`; e2e "imagem sem EXIF" (confere `exif` indefinido no objeto guardado) |
| 1f | Deep link `store_notice` | OK. Só UUIDs, abre rota interna `/store/[id]`, URL nunca aberta; o aviso exibido precisa ser da mesma loja | `apps/mobile/src/features/notifications/open.ts:20-37`; `StoreNews.tsx:47`; jest `push-open` |
| 1g | Moderação e `disableSends` | OK. Remoção com `moderation:write`; `disableSends` sem `store-notices:write` = 403 antes de remover (perfil lido do banco, não do token); auditado | `feedback/feedback.controllers.ts:164-172`; `identity/principal.service.ts:38-62`; e2e: financeiro 403, Operação 403 e nada removido, Super 200 |
| 2a | `none` não marca pago | OK. Nenhuma mudança em `payments/` desde a leva A; nenhum `markPaid`/`recordSale` novo no diff | `git diff a86b10f..HEAD -- apps/api/src/modules/payments` vazio; `production-boot` verde |
| 2b | Webhooks | OK. `/v1/webhooks/none` 401, `/fake` 404; `/v1/dev/payments` 404 em produção | `v12-direct-mode.e2e-spec.ts:103-104`; `production-boot.e2e-spec.ts:100-111` |
| 2c | Troca de provedor (SEC-237) | OK. Pagamento só liga com `confirmedProvider` igual ao provedor atual; virada pela variável não liga | `admin/feature-flags.service.ts:43-49`; e2e `v12-payment-confirmation`, `v12-payment-switch` |
| 2d | Teto diário 429 | OK. Conta pedidos diretos de 24 h em qualquer estado, sob a trava `order-create:<conta>`; padrão 5 (1 a 50) | `orders/orders.service.ts:346-349`; `parameters.definitions.ts` (`pedidos_sem_pagamento_dia_max`); e2e "teto diário" |
| 2e | `customerAbsent` | OK. Só após `cliente_ausente_espera_min` (padrão 10, mínimo 5) desde "saiu"; sem evento de saída, recusa; nunca após "não recebi"; bloqueio só na loja; aviso ao cliente; alerta com mais de 3 em 7 dias. Resíduo: o índice de cancelamento da loja ainda ignora o "ausente" (`orders.service.ts:1182`) | `store-orders.service.ts:347-355`; `orders.service.ts:332`; `notifications/domain/catalog.ts` (absence); e2e SEC-235 |
| 2f | `no-show-review` | OK. Só o dono do pedido (404 para outro), só com falta em aberto, 1 vez por pedido (repetir não duplica alerta), 10/h, texto até 300, alerta sem o texto | `orders.service.ts` `requestNoShowReview`; `orders.controller.ts` (`reviewSchema`, `@RateLimit`) |
| 2g | Lista de bloqueados | OK. `users:read` (Super, Operação, Suporte; financeiro 403, cliente 403, anônimo 401); nome `Maria L.` e e-mail `m***@`; sem texto da revisão | `admin-orders.controller.ts:75`; `direct-standing.service.ts:52`; `v12-direct-mode.e2e-spec.ts:560-581` |
| 3a | Banners e duplicar | OK. `banners:write`; cópia nasce desativada (não fura o limite), mesma imagem já validada; limite de no ar sob trava | `discovery/banners.service.ts:233-251`, `assertRoom`; e2e "banner sem data de fim e cópia" (Suporte 403) |
| 3b | Destino `campaign` | OK. Escondido só no painel (DEC-162), mas o servidor só aceita 3 listas automáticas fixas (`BANNER_CAMPAIGNS`); não envolve cupom | `discovery/db/schema.ts:11`; `banners.service.ts` `validate` |
| 3c | Páginas de promoção | OK. `banners:write`; imagem precisa ser `banner` pronta; página pública só no ar e só com itens à venda (preço vigente, nunca alterado) | `promo-pages.service.ts:110-140`, `:208`; e2e `v12-promo-pages` |
| 3d | `app-version` | OK com ressalva SEC-242. `@RequireReauth`, `maintenance:write`, host exato sem porta nem usuário, defesa na leitura; app mostra o host antes de abrir | `app-version.controller.ts:38-44`; `app-version.service.ts:28-37`, `:61`; `UpdateGate.tsx`; e2e SEC-236 (4 URLs maliciosas 400) |
| 3e | `PUT /v1/admin/stores/{id}/location` | OK. Operação 200, Suporte e lojista 403, fora da região 422, sem motivo 400, auditado; o lojista também é conferido e auditado (SEC-238) | `v12-direct-mode.e2e-spec.ts:147-176`; `stores.service.ts:255`, `:366-372`; e2e SEC-238 |
| 4a | BFF | OK. Nenhum arquivo de `apps/web/app/api` ou `src/server` mudou no range; as rotas novas passam pelo proxy genérico (Bearer do cookie HttpOnly, CSRF, lista por área, `Idempotency-Key` só em POST) | `app/api/proxy/[area]/[...path]/route.ts:15-19`; `src/lib/api/store-notices.ts`, `admin-direct.ts`, `admin-campaigns.ts` |
| 4b | Espelho de permissões | OK. Idêntico (65 chaves, 0 diferenças); `admin-permissions.spec.ts` verde | `apps/web/src/lib/admin-permissions.ts`; script em §2 |
| 5 | nginx B3 | OK. Mapa por `$server_name$uri` (o cliente não controla `$server_name`); 14/14 no nginx real; snippet incluído no nível `server` | `infra/nginx/templates/00-global.conf.template:28-35`; `snippets/security-headers.conf:8`; script |
| 6a | CSV com fórmula | OK. Nome de loja por `csvCell` (apóstrofo e aspas); números formatados pelo servidor | `reports/reports.service.ts:340`; `platform/http/csv.ts:8-13`; `finance/store-finance.controller.ts:28-35` |
| 6b | IDOR entre lojas | OK. `test-summary` e `commissions` são do admin (`reports:operations`, `reports:finance`); financeiro da loja sob `@StorePermission`, `settlement` é só filtro e toda consulta tem `store_id` | `reports.controller.ts:30-38`, `:68-83`; `store-finance.service.ts` (`eq(orders.storeId, storeId)`) |
| R2.2 | Cupons (DEC-150) | OK nos 3 pontos. Ativar, retomar e encerrar exigem `coupons:activate` (Super e Financeiro) e 2º fator recente quando a fonte **gravada** tem custo da Webag (troca concorrente barrada por `expectedVersion`); 4 flags nascem desligadas e orçamento global R$ 0; no modo direto nenhum cupom vale (`COUPON_NOT_ALLOWED`) e o CHECK `orders_settlement_chk` exige desconto 0 | `campaigns.controller.ts:61-90`; `campaigns.service.ts:389-392`, `:420-431`; `cart/cart.service.ts:286`; e2e `r2-campaigns` (18 casos) e `v12-direct-mode` "cupom não vale no modo direto" |

## 5. O que NÃO foi verificado
- Motor R2.2 linha a linha (reserva, antifraude, varredura): coberto só pelos e2e (`r2-campaigns`, verdes) e pelo desenho do §20; não há rota de loja para campanhas no código (Q4/Q7 do §20 ficam para a R2.3).
- Suíte e2e completa (rodei 14 arquivos); telas do web e do app além dos testes e das buscas; mudanças não commitadas de outros agentes em `apps/web`.
- Exportação de dados com o convite reivindicado pelo atacante (consequência do SEC-241 deduzida do código, não executada).
- Servidor real: TLS, domínios, `TRUST_PROXY`, cofre, Expo/FCM/APNs de verdade, recibos do Expo, carga de 30 pessoas. Revisão de código não substitui pentest antes de abrir ao público.
- Textos jurídicos: o guia de go-live (seção 0, item 2) registra que Termos e Política ainda não falam do teste (§21.6, condição 4).

## 6. Observações (sem SEC)
1. **Reagendamento após a janela** (`dispatch.service.ts:100-104`): muda o `push_day` para o dia seguinte sem reconferir a cota desse dia; no máximo 1 envio acima do limite e só se o envio imediato falhar perto das 20h.
2. **"Desfazer" do desligar novidades** (`useFollowToggle.ts:44`): sem versão, busca a do servidor e aceita; se o texto mudar nesses segundos, o aceite é de um texto não exibido. Passar a versão já lida.
3. **Expo "enhanced push security"**: `EXPO_ACCESS_TOKEN` é opcional; ligar antes do go-live (custo zero) impede que um token de aparelho vazado seja usado para mandar push com texto falso em nome da Webag (o app já ignora URLs).
4. **SEC-238 parcial**: mudança grande do ponto em loja aprovada continua sem alerta nem análise; fica com dono antes de abrir ao público.

## 7. Parecer
- **APROVADO COM RESSALVAS** (leva B, rodada de fechamento e R2.2 nos pontos pedidos). O que mais importava está certo e testado: cotas e janela no servidor com trava, "Quem ativou" mínimo, EXIF removido, deep link fechado, `disableSends` só do Super, nenhum caminho novo para "pago", teto diário, ausência com tempo mínimo e por loja, nginx conferido em servidor real, espelho de permissões idêntico.
- **Condições para o go-live do teste (veto do Security):** (1) **SEC-241** corrigido (correção pequena; enquanto isso o SEC-234 não está cumprido); (2) **SEC-244**: dependências atualizadas; (3) textos de privacidade do §21.6-4 publicados.
- **Com dono, antes de plugar o pagamento ou abrir ao público:** SEC-242, SEC-243, observações 1 a 4, resíduos do SEC-235 e do SEC-238.
- SEC-234 a SEC-238 e SEC-240 passam a **Corrigido** (§21 atualizado, `threat-model-v1-1.md` §21.7).
