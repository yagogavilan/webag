# Revisão de segurança: v1.2 leva B e rodada de fechamento (2026-12-25)

- **Autor:** security-engineer. **Base:** `f74f258` (main) até `527c00a` (HEAD de `claude/admiring-lamport-62tq1a`).
- **Parecer:** **APROVADO COM RESSALVAS** para o G4 do teste fechado (sem Crítica nem Alta). Duas Médias (SEC-241, SEC-244) eram **condição para o go-live**. Detalhe em §7.
- **Re-revisão (2026-12-25, sobre `0107ff9`):** SEC-241 a SEC-244 **Corrigidos**; veto do Security ao go-live **levantado** nas partes SEC-241 e SEC-244 (segue a condição dos textos de privacidade). Novo SEC-245 (Baixa). Ver §8.
- **Parecer G4 (2026-12-25, sobre `03bff40`):** **APROVADO COM RESSALVAS** para o código do v1.2. SEC-245 **Corrigido**. Sem achado novo com SEC. Go-live do teste segue vetado só pelos textos de privacidade (§9.6).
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
| SEC-241 | Média | Corrigido (7a7148d; §8) | Convite do teste fechado reivindicado com e-mail ou celular **sem prova de posse**: fura o SEC-234 e tranca o convidado | backend-dev |
| SEC-242 | Baixa | Corrigido (3b0f04b + endurecimento §8.3) | `APP_DOWNLOAD_HOSTS` compara só o host; o guia manda acrescentar `expo.dev` (qualquer conta Expo hospeda APK ali) | backend-dev; guia WB-420 |
| SEC-243 | Baixa | Corrigido (30bdbb6; §8) | `store_notice_recipients` (quem recebeu cada aviso) fica até a exclusão da conta; o teto por cliente só precisa de 7 dias | backend-dev |
| SEC-244 | Média | Corrigido (9afb0ae; §8) | `engine.io` 6.6.11 e `ws` 8.21.3 com DoS públicos (GHSA-v775-f652-7rv6, GHSA-c8pq-854x-25q2, GHSA-37g9-w4hg-h9qr) no gateway Socket.IO exposto | backend-dev |
| SEC-245 | Baixa | Corrigido (544ca59; §9.4) | Teste fechado: "corrigir e-mail" leva a conta para um e-mail fora da lista (conta não convidada existe, confirma e vira lojista; o pedido segue barrado). Variante do SEC-241, §8.2 | backend-dev; mobile-dev e web para a mensagem |

#### SEC-241 | Severidade: Média | Status: Corrigido (ver §8)
- **Onde:** `apps/api/src/modules/admin/test-access.service.ts:40-52` (`claim` casa `email_key` OU `phone`), `:44` (celular, nunca verificado no sistema), `:55` (`claimAtSignup` com e-mail ainda não confirmado), `:66`; `identity/auth.service.ts:93` (reivindica na transação do cadastro); `identity/auth.service.ts:142-158` (`correctEmail` troca o e-mail não confirmado e não revê o convite); `orders/orders.service.ts:198` (`assertCanOrder` só olha `claimed_by_user_id`).
- **Problema:** a linha da lista de convidados é presa à conta no cadastro por um identificador que ninguém provou possuir. Depois disso o pedido só confere "esta conta tem uma linha", não "o e-mail confirmado desta conta é o convidado".
- **Cenário de ataque (provado em e2e; PoC em `docs/seguranca/poc/sec-241-guest-claim.e2e-spec.ts.txt`, copiar para `apps/api/test/` como `.e2e-spec.ts` para rodar; hoje as asserções passam = falha presente):** (a) Celular: o fundador convida um lojista pelo celular (o guia sugere "e-mail ou celular"; celular de loja costuma ser público). O atacante cria conta com o próprio e-mail e esse celular (201), confirma o próprio e-mail e faz pedido (201). (b) E-mail: o atacante cadastra `vitima<tag>+x@gmail.com` (o apelido cai na mesma linha), chama `POST /v1/auth/email/correct` para o e-mail dele, confirma e faz pedido (201); a convidada verdadeira recebe **403 `NOT_INVITED`** ao criar a conta. Consequência provável, não executada: a exportação de dados do atacante (`testInvitation`) devolve nome e celular da linha. Volta o cenário do SEC-234 (pedidos falsos contra as 10 lojas) por quem conhece um contato da lista, e tira um convidado do teste.
- **Correção recomendada:** (1) no cadastro, com o teste fechado, só **conferir** que existe linha livre para o `email_key` (sem reivindicar); reivindicar em `verifyEmail`, pelo e-mail confirmado; (2) em `assertCanOrder`, exigir `test_guests.email_key = normalizeEmailAlias(users.email)` com `email_verified_at` preenchido (a linha reivindicada por outra conta continua recusando); (3) `correctEmail` e a troca de e-mail soltam a linha na mesma transação; (4) não reivindicar por celular enquanto não houver verificação por SMS: convite só com e-mail (o admin pode manter o celular como anotação) e ajustar o texto 5.7 do guia. Exemplo de (2): `where(and(eq(testGuests.claimedByUserId, userId), eq(testGuests.emailKey, normalizeEmailAlias(user.email))))`.
- **Como verificar a correção:** os 2 cenários da PoC viram 403 `NOT_INVITED` no pedido; a convidada verdadeira cria conta (201) e pede (201); o e2e atual `v12-security.e2e-spec.ts:128-130` (convite só por celular abre conta) muda de expectativa.

#### SEC-242 | Severidade: Baixa | Status: Corrigido (ver §8)
- **Onde:** `apps/api/src/modules/admin/app-version.service.ts:28-37` (só `hostname`); `docs/deploy/guia-go-live-teste-v1-2.md:304` ("acrescente `,expo.dev`").
- **Problema:** host permitido não diz de quem é o arquivo. Em `expo.dev` qualquer conta publica um APK; em `play.google.com` qualquer app tem página.
- **Cenário:** admin com sessão e TOTP comprometidos (ou insider) põe `minVersion` alta e um link `https://expo.dev/artifacts/eas/<apk do atacante>`: os ~30 aparelhos são levados a instalar o APK. A reautenticação, a auditoria e a defesa na leitura (`:61`) já tornam isso caro; por isso Baixa.
- **Correção recomendada:** trocar a lista de hosts por lista de **prefixos** (`APP_DOWNLOAD_URL_PREFIXES`, ex.: `https://play.google.com/store/apps/details?id=br.com.webag`, `https://testflight.apple.com/join/<código>`, `https://expo.dev/accounts/<conta-webag>/`), ou tirar a sugestão do `expo.dev` do guia e usar só Play teste interno e TestFlight.
- **Como verificar:** com o prefixo configurado, `https://expo.dev/artifacts/eas/x.apk` e `https://play.google.com/store/apps/details?id=com.outro` dão 400.

#### SEC-243 | Severidade: Baixa | Status: Corrigido (ver §8)
- **Onde:** `apps/api/src/modules/privacy/privacy-map.ts` (`store_notice_recipients`: apagado só na exclusão); `notices/dispatch.service.ts` (`classify` lê só a semana corrente).
- **Problema:** o registro "quem recebeu qual aviso de qual loja" é perfil de interesse do cliente e fica sem prazo; a finalidade (no máximo 1 push por aviso e teto por cliente) acaba em 7 dias (LGPD art. 6º III e 15).
- **Correção recomendada:** passo no `retention.service.ts` apagando linhas com mais de 30 dias (aviso já fechado) e o prazo no `PRIVACY_MAP`. A contagem `recipients_count` do aviso já guarda o agregado.
- **Como verificar:** e2e da retenção: linha de 31 dias apagada, a de 6 dias fica; o teto por cliente continua valendo.

#### SEC-244 | Severidade: Média | Status: Corrigido (ver §8)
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

## 8. Re-revisão das correções (2026-12-25, sobre `0107ff9`)

Escopo: `7a7148d` (SEC-241), `9afb0ae` (SEC-244), `3b0f04b` (SEC-242), `30bdbb6` (SEC-243), `0330228` (resíduos SEC-235/238, passada rápida), `1dac5f1` (guia e contrato, só os trechos do convite e do download). Contexto: DEC-164, DEC-165. Não relido: `886b273` (seed), telas do app.

### 8.1 Testes executados (Docker local, PostgreSQL 18/PostGIS e Redis 8)
| Comando | Resultado |
|---|---|
| `REQUIRE_DB_ROLES=1 TEST_DB_NAME=webag_sec_test TEST_REDIS_DB=13 npx vitest run --config ./vitest.config.e2e.ts` com `sec-241-guest-claim`, `v12-security`, `v12-notices`, `realtime`, `fix-r5-realtime`, `contract`, `production-boot`, `auth`, `codes-reset`, `privacy-export`, `privacy-dsr-retention`, `sec167-privacy-map`, `stores-team-payment`, `v12-direct-mode` | **14 arquivos, 155/155** (142 s) |
| PoC de variantes `docs/seguranca/poc/sec-241-variantes.e2e-spec.ts.txt` (rodada em `apps/api/test/` e retirada) | **5/5** com as asserções do comportamento observado (§8.2) |
| Sonda do casamento de prefixos (27 URLs maliciosas ou normalizáveis, script descartável sobre `matchesDownloadPrefix`) | 2 aceitações indevidas por barra codificada e 3 prefixos genéricos aceitos no boot: corrigidos em §8.3 |
| `npx vitest run src/platform src/modules/identity src/modules/admin` (API) | **33 arquivos, 458/458** (inclui `download-links.spec` com os casos novos); `tsc --noEmit` limpo |
| `npx vitest run src/features/direct-mode/admin-direct.spec.tsx` (web) | **15/15** |
| `pnpm audit --prod` (2026-12-25) | 1 crítica, 4 altas, 14 moderadas, 2 baixas; **nenhum** dos 3 GHSA do SEC-244; lockfile e `node_modules` resolvem `engine.io@6.6.13` -> `ws@8.23.0` |
| Node: `emailSchema` com Unicode (`K` Kelvin, `İ`, `ı`, `ą`, espaço de largura zero) | Só o Kelvin passa, e vira `k` ASCII **antes** de gravar (o endereço gravado é o de entrega); os outros são recusados |

### 8.2 SEC-241: Corrigido. Evidência por ponto pedido
| # | Ponto | Veredito | Evidência |
|---|---|---|---|
| a1 | Normalização não junta e-mails distintos | OK. `normalizeEmailAlias` só tira `+tag` (todo provedor) e pontos em `gmail.com`/`googlemail.com`; caixa baixa vem do `emailSchema`, ASCII apenas. Pontos em outro provedor contam: `ab@outlook.com` contra convite `a.b@outlook.com` = 403 | `platform/identifiers/email.ts:5-17`; `auth.schemas.ts:5-10`; PoC (a) |
| a2 | Dois e-mails reivindicando a mesma linha | OK. Índice único em `email_key`; reserva por `UPDATE ... WHERE claimed_by IS NULL OR = eu` (a 2ª transação reavalia e perde). Dois apelidos confirmando ao mesmo tempo: 1 pedido 201, outro 403 | `admin/db/schema.ts:227`; `test-access.service.ts:64-75`; PoC (a) concorrência |
| a3 | `+` tirado de todo provedor | Aceito. Colisão exigiria provedor compartilhado que aceita `+` no **nome** da caixa `[HIPÓTESE: Gmail, Outlook, Yahoo, iCloud, UOL e BOL não aceitam]`; domínio próprio já é do atacante | Sem teste possível aqui |
| b1 | Redefinição de senha | OK. O código devolve o destino e só vale se for o e-mail atual; o `UPDATE` exige o mesmo e-mail (corrida com "corrigir"); reset de conta já confirmada com outro e-mail não mexe no convite | `identity/code.service.ts:103-130`; `auth.service.ts:358`, `:393-400`; e2e `sec-241` "código mandado a um endereço..."; PoC (b) |
| b2 | Correção de e-mail | OK. Só sem confirmação (`WHERE email_verified_at IS NULL`, 403 depois de confirmado), solta a linha na mesma transação, invalida códigos e tickets. `verifyEmail` confere `users.email = destino` | `auth.service.ts:155-180`, `:140-151`; PoC (b) 403 |
| b3 | Outros caminhos que marcam e-mail como confirmado | OK. Só 4: `verifyEmail`, reset, aceite de convite de equipe (o token foi ao e-mail; trava `FOR UPDATE` contra a correção) e convite de admin (sem reserva; o pedido continua barrado). Nenhum `PATCH /v1/me` aceita `email` | `team.service.ts:104-122`; `admin-users.service.ts:159`; `account.controller.ts:55-62` |
| b4 | Pedido confere o vínculo, não só a linha | OK. `assertCanOrder` lê o e-mail atual, exige confirmação e reserva pela chave dele; linha presa a outra conta (dado antigo) = 403 | `test-access.service.ts:80-93`; e2e `sec-241` "o vínculo é conferido no pedido" |
| c | Exportação | OK. Só a linha cuja chave é a do e-mail **confirmado** da conta; conta não confirmada com linha presa não recebe nome nem celular | `data-export.service.ts:312`; e2e `sec-241` (2 casos); PoC (c) |
| d | Celular | OK. Convite sem e-mail = 400; celular é anotação e não abre conta nem pedido; painel e guia (6.6, 5.7) dizem isso | `test-access.controller.ts:11-21`; `test-guests-page.tsx:27-32`; guia linhas 464-522 |
| e | "Conta sem convite existe corrigindo o e-mail, mas não pede" | **Aceitável para o go-live, com dono (SEC-245).** Confirmado na PoC (e): a conta corrige para um e-mail livre, confirma, ganha o papel de lojista (`cadastro_lojista` nasce ligado e o guia precisa dele para as lojas) e pode seguir lojas e denunciar; o pedido dá 403. O ativo do SEC-234 (pedidos falsos contra as lojas) está protegido no pedido; loja nova passa pela análise manual do admin | PoC (e); `auth.service.ts:468-479`; `feature-flags.definitions.ts:21` |

#### SEC-245 | Severidade: Baixa | Status: Corrigido (544ca59; ver §9.4)
- **Onde:** `apps/api/src/modules/identity/auth.service.ts:155-180` (`correctEmail` não confere a lista com o teste fechado); variante do SEC-241 (a porta do cadastro confere o e-mail num momento só, outro caminho troca o e-mail depois).
- **Problema:** com `teste_fechado` ligado, a conta criada com um e-mail convidado pode trocar para qualquer outro e-mail ainda não confirmado. Fica uma conta confirmada fora da lista, que não pede, mas vira lojista, envia cadastro de loja com documentos, segue lojas e denuncia conteúdo.
- **Cenário:** quem conhece um e-mail convidado cria a conta com ele (não precisa da caixa), corrige para o próprio e manda cadastros de loja falsos ou denúncias em série. Custo para o atacante baixo; impacto limitado a ruído na fila do admin e dado pessoal de não convidado guardado. Por isso Baixa.
- **Correção recomendada:** em `correctEmail`, com o teste fechado, depois do `release` chamar `testAccess.assertCanSignup(tx, closed, newEmail)` (403 `NOT_INVITED`, já coberto pelo `403` documentado da rota; atualizar a descrição no contrato); `closed` lido antes da transação, como no cadastro. App (`app/(auth)/verify-email.tsx:96-114`) e web (`features/lojista/email-code-step.tsx`) mostram "Esse e-mail não está na lista de convidados" (hoje o app cairia em "sem conexão"). Não corrigi aqui porque depende do texto no app.
- **Como verificar:** PoC (e) passa a receber 403 `NOT_INVITED` na correção; correção para outro apelido do mesmo convite continua 204.

### 8.3 SEC-242: Corrigido, com endurecimento aplicado pelo Security
- **Correto em `3b0f04b`:** host exato, https sem usuário/senha/porta, caminho por segmento inteiro, `?id=` exato e sem repetição, URL gravada normalizada (`new URL().href`) e conferida de novo na leitura. Sonda: `play.google.com.evil.com`, `play.google.com.`, `@`, `\@`, `#@`, `%2e` no host, `..` e `%2e%2e` em claro, tab/quebra de linha, caixa no caminho, `%69d=` e `id` duplicado: todos recusados ou normalizados para dentro do prefixo.
- **Achado na sonda e corrigido neste commit** (`apps/api/src/platform/config/download-links.ts` e `.spec.ts`):
  1. Barra ou ponto **codificado** dentro do prefixo passava (`.../br.com.webag.app/..%2fcom.outro`, `https://expo.dev/accounts/webag/..%2f..%2faccounts%2fatacante%2fx.apk`). Só vira desvio se o servidor de destino decodificar e resolver `..` (suspeita, não provada no expo.dev). Agora `%2f`, `%5c` e `%2e` no caminho do link = recusado.
  2. O boot aceitava prefixos genéricos de loja (`https://testflight.apple.com/join/`, `https://play.google.com/apps/testing/`, `https://apps.apple.com/br/app/`): um `.env` assim reabria o SEC-242. Agora TestFlight exige `/join/<código>`, Play `/apps/testing/<pacote>` ou `details?id=`, App Store `.../id<número>`; o padrão, o `.env` de exemplo, o e2e e o guia 6.5 continuam válidos (TestFlight com o código real; o marcador `SEU-CODIGO` derruba o boot, de propósito).
- Resíduo aceito: parâmetros extras livres (`ID=` maiúsculo convive com `id=`); a Play distingue caixa nos parâmetros `[HIPÓTESE]`.

### 8.4 SEC-243: Corrigido
`retention.service.ts` apaga em lotes destinatários de avisos **encerrados** (nunca `scheduled`/`sending`, que ainda precisam da marca de "já enviado") com mais de `retencao_aviso_destinatario_dias` (padrão 30, mínimo 8, acima da janela de 7 dias do teto por cliente); `PRIVACY_MAP` atualizado; e2e `v12-notices` (31 dias apagado, recente fica) verde com `REQUIRE_DB_ROLES=1` (o papel da aplicação tem `DELETE`).

### 8.5 SEC-244: Corrigido
`pnpm.overrides` (`engine.io >=6.6.13 <7`, `ws >=8.0.0 <8.23.0 -> >=8.23.0 <9`) no `pnpm-workspace.yaml`; lockfile só com `engine.io@6.6.13`, `ws@8.23.0` e `ws@7.5.14` (Metro, fora do `--prod`); `socket.io@4.8.4` resolve `engine.io@6.6.13` no disco. `pnpm audit --prod` sem os 3 GHSA. Restante igual à triagem de §3 (`cross-spawn` só Windows na instalação; `domutils`/`css-what` no SVG embutido do app). Novos moderados/baixos (`glob`, `minimatch`, `terser`, `node-forge`) são de ferramentas de build/teste do app e do Sentry: sem entrada externa no servidor. O override deve sair quando o `socket.io` trouxer as versões (anotado no próprio arquivo).

### 8.6 Resíduos SEC-235/238 (`0330228`, passada rápida)
"Ausente" saiu de `cancelled_by_store` no resumo do teste (`reports.service.ts:304`). Alerta `store_location_moved` quando loja aprovada move o ponto mais que `loja_ponto_alerta_m` (500 m) em **uma** edição; mover em passos de 499 m não alerta (cada passo fica na auditoria). Melhor medir contra o último ponto validado pelo admin: anotado para antes de abrir ao público, sem SEC.

### 8.7 Observações (sem SEC)
1. **Dados antigos de convite:** linhas reservadas antes de `7a7148d` (por celular ou e-mail não confirmado) continuam reservadas até a conta corrigir o e-mail ou ser excluída. Não dão pedido (o pedido confere a chave), mas barram o convidado verdadeiro no cadastro. Linhas só com celular agora não liberam ninguém. Antes do go-live: na tela de convidados, conferir linhas sem e-mail e linhas "usadas" por conta desconhecida (remover e cadastrar de novo). Se o banco de produção nasce vazio, não se aplica.
2. **Oráculo da lista:** cadastro (201 x 403) e pedido (422 `EMAIL_UNVERIFIED` x 403) dizem se um e-mail está convidado. É inerente a lista fechada; limites de cadastro (20/h por IP, 3/dia por aparelho) seguram a enumeração. Aceito.
3. **`completeReset` (admin com TOTP)** relê a conta depois do ticket e não guarda o destino do código: só importaria para admin com e-mail não confirmado que corrigisse o e-mail entre os passos, e quem faz isso já é admin ativo com TOTP. Guardar o destino no ticket quando alguém mexer ali.
4. O celular continua com índice único na lista: anotação repetida dá "já está na lista" (só UX).

### 8.8 Parecer atualizado
- **Veto do Security ao go-live: LEVANTADO** quanto a SEC-241 e SEC-244 (condições 1 e 2 de §7). SEC-234 passa a estar cumprido de fato (convite só por e-mail confirmado, conferido no pedido).
- **Continua condição:** textos de privacidade do teste publicados (§7 condição 3; threat model §21.6-4; rascunho `docs/produto/legal/aditivo-teste-fechado-v1-2.md`).
- **Com dono, sem bloquear o teste fechado:** SEC-245 (Baixa), observações 8.7-1 (conferir a lista antes do go-live) e 8.6; as de §6 seguem.
- **Limites:** revisão de código e e2e locais; não testei e-mail real, provedores de e-mail, Play/TestFlight reais nem o servidor de produção. Pentest antes de abrir ao público continua recomendado.

## 9. Parecer G4 do v1.2 (2026-12-25, sobre `03bff40`)

Escopo: `69f020d..03bff40` (25 commits, 105 arquivos). Lidos por inteiro, risco alto: `f356f44` (storage, nginx, compose, scripts, CI), `9238d22` (estorno), `544ca59` (SEC-245). Passada de risco médio: `cc71380` e `66c787d` (CSV do extrato e do admin), `04fe20d` (banners), `81a0256`, a rota `admin/direct-orders/unblocked` usada pelo web (`@AdminOnly('users:read')`). Passada rápida: diffs do app e do web (sem token, log, storage local nem URL nova), docs. **Não lidos:** evidências do QA (`docs/qa/evidencias/r1-0-v1-2/*.mjs`), testes de UI, Playwright. Contexto: DEC-164 a DEC-169, BUG-051 a BUG-056, R1.0, revisão do TL, guias.

### 9.1 Testes executados (Docker local)
| Teste | Resultado |
|---|---|
| `sh infra/scripts/check-nginx-headers.sh` | 14/14 ok (Permissions-Policy por host e caminho) |
| Sonda própria num nginx com os modelos reais (rede sem `api`/`web`: o 502 prova o caminho) | Resposta 502 de `api`, `admin` e `arquivos` com HSTS, `nosniff`, `X-Frame-Options DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP (e CSP na API): os cabeçalhos **não** dependem do upstream. PUT, DELETE, PATCH em `arquivos` = 403. SNI `api` com `Host: evil.com` ou `Host: storage:9000` = 404 do servidor padrão (não chega à API nem ao storage). PUT com SNI `api` e `Host: arquivos` = 403. URI absoluta `GET http://169.254.169.254/...` = 404. SNI desconhecido = handshake recusado |
| `sh infra/scripts/smoke-prod-compose.sh` (com `SMOKE_EXTRA_OVERRIDE` só para a CA do proxy de saída desta sandbox no build; nada do compose do produto mudou) | **SMOKE OK**: 8 serviços no ar pelo `init-tls.sh`; banner e foto de produto enviados e processados; PUT e DELETE externos 403; banner recusado apagado; exportação gravada e lida pela API; exclusão de conta apaga foto de troca e exportação do storage; 200 nos 4 hosts depois de recriar API/web 2x (IPs trocados), de `--force-recreate` e de religar tudo com o nginx por último |
| Sonda anônima contra o storage pelo nginx, com o smoke no ar | Listar buckets, listar `webag-public`/`webag-private`, POST de formulário sem política, `POST ?uploads`, `/rustfs/admin` e `/minio/admin`: 403. `POST ?delete` (DeleteObjects) chega ao RustFS e volta `AccessDenied` por chave nos dois buckets. Portas: só o nginx publica (80/443); `storage` 9000/9001 só na rede interna; console do RustFS desligado |
| e2e como `webag_app` (`TEST_DB_AS_APP=1`): `sec-241-guest-claim`, `finance` (inclui 4 estornos simultâneos), `qa-onda3-5-concorrencia`, `refund-queue` | 4 arquivos, 38/38 |
| unit `s3.storage.spec`, `infra-config.spec` | 22/22 |
| `pnpm audit --prod` | 1 crítica, 4 altas, 14 moderadas, 2 baixas: igual a §8.1 (lockfile sem mudança no range; triagem do SEC-244 vale) |
| Busca de segredos no diff (`APP_USR-`, `-----BEGIN`, `AKIA`, `ghp_`, `sk_live`) | Nada |

### 9.2 BUG-051: armazenamento pela rede interna. OK
- **Separação correta:** `s3.storage.ts:35-36`: `signer` (host público) só assina o POST de envio (`:44`) e o GET de leitura (`:87-88`), sem chamada de rede; `client` (interno) faz `put/get/deleteObject`. A assinatura continua presa ao host público, então link assinado não serve contra `storage:9000` (inalcançável de fora de qualquer jeito).
- **Exposição:** `storage` sem `ports` (compose); 9000 só na rede `webag`; `arquivos.<domínio>` aceita só GET, HEAD, POST, OPTIONS (`default.conf.template:198`). Credenciais do storage sorteadas pelo `gen-secrets.sh`, o boot de produção recusa as de dev (`env.ts:283`). Bucket público: política só `s3:GetObject` (sem listar); privado sem política; GET privado assinado, curto e com `attachment`. HTTP em claro só dentro da rede do Docker no mesmo servidor: aceitável.
- **Se a variável faltar (falha fechado: sim):** a API grava pelo host público e o nginx devolve 403. Envio de foto dá erro; a exclusão de conta lança antes de anonimizar, conta falhas e alerta o admin (`account-deletion.service.ts:355-363`, SEC-160); o original de banner recusado fica no storage porque `media.service.ts:182` engole o erro. Nada fica mais aberto; o dano é operacional e de prazo LGPD, visível. `env.prod.example` já traz `http://storage:9000` e o guia tem a linha de diagnóstico.

### 9.3 BUG-053: resolver do Docker e upstream por variável. OK
- As variáveis são constantes (`set $webag_api http://api:3000`, `:44`, `:90`, `:122`, `:155`, `:228`): nenhuma parte vem da requisição, então não há SSRF pelo `proxy_pass`. `Host` repassado continua `$host` (`proxy-common.conf`) nos painéis e na API, e `$http_host` só no bloco de arquivos (SigV4), como antes. `resolver 127.0.0.11` (`00-global.conf.template:9`) só responde dentro da rede do Docker; envenenar exige já estar nela.
- **`ip_range: 172.30.0.128/25`** (`docker-compose.prod.yml:31`): IP automático nunca cai no `.10` do nginx, que é o único confiado em `TRUST_PROXY` (`:196`). Reforça o SEC-114 (nenhum outro contêiner assume o IP confiado).
- Cabeçalhos de segurança intactos (9.1).

### 9.4 BUG-056 e SEC-245
- **BUG-056: sem corrida de estorno duplo.** `ledger.service.ts:57-59`: `pg_advisory_xact_lock(hashtextextended('ledger:<pedido>'))` antes de ler venda, chave de idempotência e já estornado, nos três caminhos (estorno, chargeback, cobertura). Em READ COMMITTED cada comando depois da trava vê o que o anterior gravou; a trava só solta no fim da transação. Os 3 chamadores (`orders.service.ts:867`, `:883`, `:1126`) recebem `Tx` da transação do pagamento. Defesas extras continuam: `dedupe_key` única, `refundLines` recusa passar do total (teste "r3"). Teste de 4 estornos simultâneos verde como `webag_app`. Colisão de hash só serializa a mais. O dinheiro que sai (pedido de estorno ao provedor) é controlado em `payment_refunds`, não mudou, e no teste com `none` não há estorno.
- **SEC-245: Corrigido.** `auth.service.ts:162` lê `closed` antes da transação; `:173` chama `assertCanSignup` depois do `release`; sem convite, 403 `NOT_INVITED` e a transação desfaz a troca. O limite de envio roda antes (gasta o intervalo de 60 s; segura enumeração). Contrato 0.10.1, app (`verify-email.tsx:112`) e web (`email-code-step.tsx:181`) tratam o código. e2e verde como `webag_app`.

### 9.5 CI: `smoke-prod` e e2e como `webag_app`. OK
Gatilho `push` no `main` e `pull_request` (sem `pull_request_target`); `permissions: contents: read` no topo; nenhum `secrets.*`; o smoke sorteia tudo na hora, não publica portas no host e não usa o `.env` da raiz; a senha do Postgres do CI é descartável. Em repositório público, PR de fork roda sem segredo e sem token de escrita: o risco é só minutos de Actions. Pendências antigas, sem bloquear: actions por tag e não por SHA (DT-013); imagens `:latest` (certbot, aws-cli, mailpit) puxadas no smoke e na produção.

### 9.6 Condição §21.6-4 (textos de privacidade) e o G4
- **O G4 do código pode ser aprovado com essa condição para o go-live/G5.** Ela não depende de código da API, e sem ela nenhuma das ameaças do §21 reabre.
- **Fica uma ressalva sobre P1:** se o fundador escolher a opção A ("paga a loja por fora"), a frase do app "nada será cobrado" precisa mudar ("nada é cobrado **no app**"). Isso é texto embutido no app, então pede build novo. Decidir P1 **antes** de congelar o build que vai para TestFlight/Play.
- **O go-live (primeiro convite) continua vetado pelo Security até:** P1 a P3 decididos; os 4 documentos publicados com a versão do teste (aditivo §0) e linkados no app; e P4 (abrir sem advogado) registrado em `docs/decisoes.md`, se for o caso. Sou eu que confiro a publicação, não o jurídico (não sou advogado).

### 9.7 Observações (sem SEC; dono indicado)
1. **POST com query no host de arquivos** (`?delete`, `?uploads`) chega ao RustFS. Hoje quem barra é a autenticação do storage (provado na sonda), não o nginx. Endurecer a borda para a DEC-168 valer também aí: recusar `POST` com `$args` não vazio no bloco de arquivos (o POST assinado do navegador vai sem query). Dono: backend-dev, antes de abrir ao público.
2. **Trava contra erro de configuração:** `prod.sh` (ou o boot) avisar/recusar `up` quando `COMPOSE_PROFILES` tem `storage-local` e `S3_INTERNAL_ENDPOINT` está vazio. Hoje a falha é fechada e visível (9.2), por isso não é SEC. Dono: backend-dev.
3. **`recordRefund/Chargeback/Coverage` aceitam `DbOrTx`:** chamado com `this.db` (fora de transação), a trava consultiva solta no fim do próprio comando e a serialização some sem erro. Hoje todos passam `Tx`. Estreitar o tipo para `Tx`. Dono: backend-dev (armadilha de API, não falha atual).
4. **`check-nginx-headers.sh` só confere `Permissions-Policy`.** Conferi o resto à mão (9.1). Acrescentar HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` e COOP ao script, para o CI pegar regressão. Dono: backend-dev.

### 9.8 Parecer
- **G4 do v1.2 (código): APROVADO COM RESSALVAS.** Nenhuma Crítica ou Alta aberta; nenhum controle enfraquecido no range; BUG-051/053/056 corrigidos sem abrir superfície (smoke e sondas acima); SEC-245 Corrigido.
- **Condições para o go-live do teste (veto do Security):**
  1. Textos de privacidade conforme 9.6 (P1 decidido antes do build das lojas).
  2. 2ª rodada do QA verde no mesmo commit que vai ao `main`, com os jobs `smoke-prod` e e2e como `webag_app` verdes no CI.
  3. No servidor: `S3_INTERNAL_ENDPOINT=http://storage:9000` com `COMPOSE_PROFILES=storage-local` (ou vazio com R2); só 80/443 abertos no firewall; conferir `curl -X PUT https://arquivos.<domínio>/webag-public/x` = 403 depois da subida.
  4. Lista de convidados conferida (8.7-1) antes do primeiro convite.
- **Com dono, sem bloquear o teste fechado:** 9.7-1 a 4; as pendências de §6, 8.6 e 8.7; DT-013.
- **Limites:** revisão de código, e2e e smoke em sandbox Docker. Não testei o servidor real, DNS/Let's Encrypt, firewall do provedor, e-mail real, Play/TestFlight nem builds das lojas. Pentest antes de abrir ao público continua recomendado.

## 10. Re-revisão pós-G4 (2026-12-25, `d9edbe0..a35e052`)

Escopo: correções do veto da 2ª rodada do QA (DEC-170, BUG-057 a BUG-061). Lidos por inteiro, risco alto: `636b88a`/`ab438b8` (overrides, `turbo.json`), `412160d` (`.gitleaks.toml`), `a899fb3` (nginx e script), `e62ff33`/`bef1030` (boot e tipo `Tx`), `bfe72e5` (proxy e `upstream.ts`). Passada de risco médio: `8c8a334` e `28c5781` (SQL do relatório: só filtros fixos, nenhuma interpolação nova). Passada rápida: `9876079` e `e3d9ec3` (CSS/texto de UI), `b04c5e6` (guia). **Não lidos:** evidências e testes Playwright do QA, PNGs.

### 10.1 Testes executados (neste container)
| Teste | Resultado |
|---|---|
| `sh infra/scripts/check-nginx-headers.sh` | 22/22 ok (14 de Permissions-Policy + 8 novos: estáticos sem 429, `/api/session` com 429, caminho disfarçado 404, `POST ?delete`/`?uploads` 403) |
| Sonda própria: nginx com os modelos reais + upstream `web` que ecoa a URI recebida | Ver 10.3. Cabeçalhos no `location` de estáticos: HSTS, `nosniff`, `X-Frame-Options DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP presentes |
| Sonda no `next start` (build standalone, env fictício, sem `.env`) | `%2e%2e` simples É normalizado pelo Next (chega a `/api/proxy/admin/*`); `%252e%252e` NÃO (404). Confirma que a trava do nginx precisa de `%2e` e que ela basta (10.3) |
| `gitleaks git` 8.28.0 (binário oficial, checksum do CI) com `.gitleaks.toml` | 897 commits, **no leaks found** |
| `pnpm audit --prod` | **0 críticas, 0 altas**, 10 moderadas, 2 baixas (antes: 1 crítica, 4 altas). `pnpm audit` completo: 0 críticas/altas, 11 moderadas, 2 baixas |
| `tsc --noEmit` da API (prova do `Tx` nos 3 chamadores) | ok |
| unit `env.spec`, `infra-config.spec` (API); `proxy-route.spec` (web) | 76/76; 15/15 |

### 10.2 (a) Exceção do gitleaks. OK
Fica dentro de `[[rules]] id = "generic-api-key"` (`.gitleaks.toml:70-74`), `condition = "AND"`, caminho exato (`^docs/seguranca/poc/sec-241-variantes\.e2e-spec\.ts\.txt$`) e valor exato ancorado (`^outra-senha-bem-forte-9$`). Segue a regra SEC-222 do topo do arquivo; regras específicas (private-key, jwt, `mercadopago-access-token`) continuam valendo no arquivo; outro valor no mesmo arquivo, ou o mesmo valor em outro arquivo, dispara. O valor só aparece em teste e na PoC (`git grep`), nunca em seed, compose ou env.

### 10.3 (b) Estáticos com zona própria e burst 80. Não enfraquece login/OTP/API
- **Separação:** `panel-static.conf` casa só `^/(_next/static|brand|fonts)/` (caminho normalizado), só GET/HEAD (POST = 403, testado). `/api/session` e `/api/proxy` continuam no `limit_req zone=webag_panel` do `server` (20 r/s). A trava `$request_uri ~* (\.\.|%2e|%2f|%5c|\\)` impede que um caminho disfarçado caia na zona folgada e seja lido pelo Next como outra rota.
- **Tentativas de desvio (sonda):** `%2e%2e`, `%2E%2E`, `..%2f`, `a.js;/../..` a partir de `/_next/static/`: o próprio nginx resolve para `/api/proxy/...` e a requisição sai pelo `location /` (zona das páginas), não pelo de estáticos. `%5c`, `..`, `//..`, `/lojista/../_next/...`: 404. `%252e%252e` cai nos estáticos, mas o Next responde 404 (não normaliza duas vezes). `/_NEXT/` (maiúsculas) vai à zona das páginas.
- **Força bruta:** 300 requisições paralelas de um IP em `/api/session/admin`: 50 passam, 250 levam 429 (o `limit_conn 50` corta antes do burst). Saturar os estáticos (500/500 ok) não consome a zona das páginas (57 ok, 243 com 429 logo depois). A taxa sustentada não mudou (20 r/s); o burst 40 -> 80 só muda o pico inicial. O controle que de fato segura senha e código continua na API e não foi tocado: `auth.controller.ts:56` (login 60/min), `:64` (2º fator 30/min), `:116-133` (recuperação), falhas por conta com bloqueio (`auth.service.ts:201-209`), tentativas por código e por ticket (`code.service.ts:116-124`, `ticket.service.ts:39-49`). Host `api.` (app) sem mudança (30 r/s, burst 60).
- **9.7-1: Corrigido.** `map "$request_method:$args"` + `if ... return 403` no bloco de arquivos (`00-global.conf.template`, `default.conf.template:204`). Sonda: `POST ?delete=`, `?uploadId=1`, `?restore`, `?select&select-type=2` = 403; POST sem query (e com `?` vazio) segue ao storage, como deve (o POST assinado do navegador não leva query).

### 10.4 (c) `domutils` 4 sem `isTag`. Sem caminho de produção afetado
Único consumidor no lockfile: `@webag/mobile > react-native-svg 15.16.0 > css-select 5.2.2 > domutils 4.1.2` (`pnpm why -r`); web e API não têm `css-select`. No `react-native-svg`, só `src/css/css.tsx` importa `css-select`, e passa adaptador próprio com `isTag` (`css.tsx:42`, `:191-198`). A entrada principal (`src/index.ts`) não importa `css`, e o app só importa `'react-native-svg'` (8 arquivos, nenhum `react-native-svg/css`, `SvgCss*` ou `LocalSvg`). Se um dia alguém importar `/css`, o efeito seria quebra funcional, não brecha. O `domutils@3.2.2` que ainda aparece em `node_modules/.pnpm` é sobra da loja local, fora do lockfile.

### 10.5 (d) CSV do extrato pelo proxy. Sem path traversal nem IDOR
- **Proxy:** `STATEMENT_CSV = /^stores\/[0-9a-f-]{36}\/finance\/statement\.csv$/` (`route.ts:24`), só área `lojista` e só GET (`:38`); a recusa de segmentos `..`, `.` e vazios continua antes (`:39`). O ponto só é aceito no sufixo fixo, então não abre `.` em geral. Segmento com `%2F` decodificado gera o mesmo caminho canônico (o regex é sobre o resultado). Teste com 8 variantes de recusa e POST 404 sem chamar a API (`proxy-route.spec.ts`).
- **Autorização é da API e não mudou:** `@StorePermission('finance')` + `uuidParam` (`store-finance.controller.ts:94-98`), rate limit 20/h e auditoria da exportação. e2e já prova: funcionário sem `finance` 403, outra loja e cliente 404 (`store-finance.e2e-spec.ts:97-104`, SEC-020).
- **BOM:** `upstream.ts:79-81` só troca a decodificação (`ignoreBOM`) quando o upstream diz `text/csv`; o corpo continua neutralizado contra fórmula na API (`csvCell`). Sem efeito de segurança.

### 10.6 Demais mudanças
- **9.7-2: Corrigido.** `env.ts:285-289`: com `STORAGE_DRIVER=s3` e `storage-local` em `COMPOSE_PROFILES`, sem `S3_INTERNAL_ENDPOINT` o boot de produção recusa (falha fechado; teste em `env.spec.ts`). Limite: se o operador ligar o perfil por `--profile` na linha de comando em vez do `.env`, a variável chega vazia e a checagem não dispara; volta ao comportamento de 9.2 (falha fechada e visível no primeiro envio). O `prod.sh` usa o `.env`; sem SEC.
- **9.7-3: Corrigido.** `recordRefund/Chargeback/Coverage` e `lockOrder` exigem `Tx` (`ledger.service.ts:58`, `:81`, `:101`, `:119`); `tsc` verde.
- **`turbo.json` repassa `REQUIRE_DB_ROLES`:** reforça o SEC-212 (o teste de papéis do banco não é pulado em silêncio).
- **Overrides:** limitados por faixa (`<versão corrigida`) e com nota para remover quando o pai atualizar. `cross-spawn` está em produção via `argon2 > cross-env` (uso em build/instalação); `minimatch` e `parse5` só desenvolvimento.

### 10.7 9.7-4 (mais cabeçalhos no script): Aberto, parcial
O script ganhou limites e recusas, mas ainda confere só `Permissions-Policy` entre os cabeçalhos. HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` e COOP conferidos à mão de novo (10.1, inclusive no `location` novo de estáticos, que poderia perdê-los se ganhasse um `add_header` próprio). Dono: backend-dev; sem bloquear. Sugestão: uma função `header host caminho nome valor` no script, nos 5 hosts e no `location` de estáticos.

### 10.8 Parecer
- **G4 do v1.2 (código): APROVADO COM RESSALVAS, mantido sobre `a35e052`.** Nenhum achado novo (0 Crítica, 0 Alta, 0 Média, 0 Baixa); nenhum controle enfraquecido; 9.7-1, 9.7-2 e 9.7-3 Corrigidos; `audit --prod` sem Crítica/Alta pela primeira vez no v1.2; gitleaks verde.
- **Condições do go-live (9.8) continuam todas valendo**; a 2 passa a se referir ao commit que o QA aprovar na 3ª rodada.
- **Limites:** sondas em nginx e Next locais com upstream falso; não testei o servidor real, Cloudflare/CDN à frente (mudaria o IP visto pelo `limit_req`), nem a rede de verdade. Pentest antes de abrir ao público continua recomendado.

## 11. PR #5 (2026-12-26, `origin/main..072022a`, draft)

Escopo: ajustes do aceite do PO (DEC-173, DEC-174), 29 arquivos. Lidos por inteiro, risco alto: `b8cf9c9` (`seed/onda1.ts`, `legal-variables.ts`, `promo-pages.service.ts`), `fe7d55c` (`legal.service.ts`), compose, `env.prod.example`, `smoke-prod-compose.sh`. Passada de risco médio: `seed/index.ts`, `users.service.ts` (aceite sem termo publicado), `feature-flags.service.ts`, OpenAPI. Passada rápida: `66b653d` (site público e app), docs, cliente gerado. **Não lidos:** board, status, PRD, backlog, guia de go-live (só docs).

### 11.1 Testes executados (neste container)
| Teste | Resultado |
|---|---|
| unit `legal-variables.spec`, `contract-r2.spec` | 90/90 |
| e2e `legal-texts`, `v12-promo-pages` (PostgreSQL e Redis locais, banco próprio `_test`) | 14/14 |
| Bancada de regex própria: as 5 expressões de `pendingLegalMarkers` com 200 mil caracteres adversariais (`[` repetido, `[` + espaços, `RASCUNHO` + espaços, `a` + espaços, NFD, 200 mil quebras de linha) | Linear: 1,5 a 7 ms; pior caso 207 ms com 200 mil linhas vazias (custo do `split`, não retrocesso) |
| Busca de segredos e dado pessoal no diff (`APP_USR-`, `-----BEGIN`, `AKIA`, `ghp_`, `sk_live`, CPF, CNPJ, e-mail) | Só `00.000.000/0001-00` e e-mails `@webag.test` (fictícios) |
| Smoke de produção | Não rodado: há um smoke de outra sessão no ar neste Docker; não mexi nele. O passo novo do smoke fica coberto pelo job `smoke-prod` do CI |

### 11.2 (a) Seed de produção sem valores legais. OK, falha fechado
- **Antes de gravar:** `onda1.ts:97-108` calcula o que falta e lança antes de parâmetros, flags, categorias, admin e textos. Produção = `NODE_ENV=production`, definido no serviço `seed` (`docker-compose.prod.yml:441`) e na imagem (`apps/api/Dockerfile:23`, `:29`).
- **Mensagem:** só nomes de variável e a dica do nome alternativo; nunca o valor. `seed/index.ts` imprime só `error.message`. `resolveCompanyValues` roda o detector sobre todo o `process.env` (inclui segredos), mas sem log nem retorno do valor.
- **Valor de exemplo e marcador contam como ausente:** `(exemplo`, CNPJ zerado, `[PREENCHER...`, `a definir` (unit cobre). Segunda passada no próprio texto (`onda1.ts:171-173`) recusa qualquer marcador em produção.
- **Deploy não fica inseguro:** a API sobe independente do seed, mas sem termo publicado o cadastro devolve 503 `LEGAL_NOT_PUBLISHED` (`users.service.ts:47-51`) e flag ausente lança erro (`feature-flags.service.ts:99`), então o teste fechado não abre por falta de linha. No primeiro deploy também não há admin: dano só operacional, visível.
- **Smoke:** só valores fictícios (`Ficticia`, `@webag.test`, `não há`), num `.env` em `mktemp -d` (`smoke-prod-compose.sh:13-15`), não no `.env` da raiz. Prova a recusa com `FORO_COMARCA` vazio e o texto `Nada foi gravado`.

### 11.3 (b) `LEGAL_PENDING_MARKER`. OK
- **ReDoS:** nenhuma expressão tem quantificador aninhado nem alternância ambígua; bancada linear (11.1). Entrada limitada antes do serviço: `content` até 200 mil caracteres, `title` 120 e `changeSummary` 500 (`admin.controllers.ts:65-71`), e só `legal:write` (super admin) chega lá. O 422 lista no máximo 20 ocorrências.
- **Cobertura:** `title`, `content` e `changeSummary`, antes da validação de variáveis e sem gravar (e2e). Os dois únicos caminhos que inserem em `legal_documents` são `legal.service.ts:69` e o seed (`git grep`), e os dois checam. Sem diferenciar caixa, com espaço após o colchete, `\[` do Markdown, NFD, hífen ou meia-risca. Os formatos do aditivo (`` `[PREENCHER: ...]` ``, `[DECIDIR: P3]`, `[REVISAR JURÍDICO T..]`) são todos pegos.
- **Desvios possíveis, fora do modelo:** caractere invisível ou largo (`[\u200BPREENCHER`, `［PREENCHER`), negrito dentro do colchete (`[**PREENCHER**]`) e `RASCUNHO:` sem travessão não são detectados (sonda própria). O controle serve contra esquecimento, não contra super admin mal-intencionado, que publica o que quiser. Também passam valores reais ruins no `.env` (`TBD`, `xxx`): depende do fundador e do jurídico. Sem SEC.

### 11.4 (c) `GET /v1/promo-pages/{id}` com `items: []`. OK
`promo-pages.service.ts:119-120`: inexistente = 404, `isLive` falso (despublicada, não começou, encerrada) = 410 **antes** de ler itens, e o 410 não traz título nem texto. Só a página publicada e no período chega ao 200, e esse conteúdo já é público (o banner apontava para ela). Removido só o `throw` de lista vazia; os filtros de disponibilidade de produto e loja não mudaram. A diferença 404/410 já existia e o ID é UUID aleatório (`gen_random_uuid()`). e2e cobre despublicada e futura com item = 410.

### 11.5 (d) Site e Open Graph. OK
`page.tsx`: só texto institucional (sem forma de pagamento, telefone, e-mail ou dado de empresa); Open Graph = título, descrição e `/`. Links das lojas continuam só `https:` (`config.ts:88-96`). App: nova chave de texto `promo.unavailable`, sem dado.

### 11.6 Observações (sem SEC; dono indicado)
1. **"Nada foi gravado" vale só para a falta de variável.** A segunda verificação (`onda1.ts:171-173`) roda dentro do laço, depois de parâmetros, admin e textos anteriores. Hoje é inalcançável em produção (unit garante textos do seed sem marcador), mas se alguém colar um marcador em `seed/legal/*.md`, o seed para no meio. Sugestão: mover essa verificação para antes da primeira gravação, junto da `missingForProduction`. Dono: backend-dev, sem bloquear.
2. **Produção decidida só por `NODE_ENV`.** `pnpm db:seed` rodado de uma máquina de dev contra o banco de produção sem `NODE_ENV` gravaria "a definir" (e os dados de demonstração das ondas 2 e 3). Já era assim antes do PR e está documentado. Pelo guia, o seed só roda pelo serviço do compose. Dono: backend-dev, backlog.

### 11.7 Parecer
- **G4 do v1.2 (código): APROVADO COM RESSALVAS, mantido sobre `072022a`.** Nenhum achado novo (0 Crítica, 0 Alta, 0 Média, 0 Baixa). Nenhum controle enfraquecido: o único `throw` removido (promoção sem item) não protegia dado, e os controles novos falham fechado.
- **DEC-174 (2) atende a condição do G5 do lado do código:** texto com marcador ou "a definir" não vai ao ar pelo painel nem pelo seed de produção. As condições do go-live (9.8 e 9.6) continuam valendo. Eu confiro a publicação dos 4 documentos com os valores reais antes do primeiro convite.
- **Limites:** revisão de código, unit e e2e locais. Não rodei o smoke (11.1), não testei o servidor real nem o conteúdo jurídico dos textos (não sou advogado).

## 12. PR #6 (2026-12-26, `4acce67..685c485`, 9 commits, 18 arquivos)
Revisão diferencial. Risco Alto: `seed/onda1.ts` (texto legal imutável) e `media/image.processor.ts` (upload). Médio: `logistics/domain/hours.ts`, `web/features/legal/publish-error.ts` e `editor-page.tsx`. Baixo, passada rápida: testes e2e/mobile, `fake-api/server.mjs`, docs de bug. Nenhum arquivo do range ficou sem leitura.

### 12.1 Testes executados (neste container)
| Teste | Resultado |
|---|---|
| unit `image.processor.queue.spec`, `image.processor.spec`, `hours.spec` | 9/9 |
| unit web `legal.spec.tsx` | 13/13 |
| e2e `legal-texts` (PostgreSQL e Redis locais, banco `_test`), inclui o caso novo "Security §11.6" | 13/13 |
| Busca no diff (`APP_USR-`, `-----BEGIN`, `AKIA`, `ghp_`, `sk_live`, `console.log`, `password`) | Nada |

### 12.2 §11.6 item 1: Fechado
- `onda1.ts:110-119`: todos os textos são preenchidos e validados (variável proibida e marcador) num `map` que roda antes do primeiro `insert` (`:122`, parâmetros). Antes disso só há leitura (`legalDocsToWrite`, `:75-83`). Em `seed/index.ts:22` a Onda 1 é a primeira gravação do seed. As mensagens agora dizem "Nada foi gravado" e isso é verdade.
- Prova: `legal-texts.e2e-spec.ts:259`: com marcador em `exchange_policy` (o texto bom `customer_terms` vem antes na ordem), em dev e com `NODE_ENV=production` o seed falha e a contagem de documentos e de feature flags fica igual. O mock de `node:fs` só altera o arquivo escolhido e o `finally` desfaz.

### 12.3 §11.6 item 2: Aberto (backlog, sem bloquear)
Só registrado em `docs/qa/bugs/BUG-066.md:40`. Ainda não tem ID de dívida. Recomendo que o `tech-lead` abra uma DT para ele não depender de um arquivo de bug já fechado. Dono: backend-dev.

### 12.4 `image.processor.ts` (545c143): não é regressão. Achado anterior ao PR registrado como SEC-246
- **O que mudou:** o relógio de 10 s (`:42-51`) começa quando o trabalho ganha a vaga, não quando entra na fila.
- **O que não mudou:** o teto de 2 trabalhos do sharp (`:11`, `:21-39`), `limitInputPixels`/40 MP e o teto do PNG (`:61-64`). O timeout nunca cancelou o sharp. **Antes também não havia limite de espera de fato:** em `4acce67` o `Promise.race` recusava o pedido HTTP em 10 s, mas o trabalho continuava na fila (`withSlot(job)` já tinha sido chamado) e rodava depois, segurando o buffer. A fila sem teto já existia. O PR só fez o pedido HTTP esperar o resultado, em vez de abandonar um trabalho que continuava rodando. Do lado do recurso ficou igual ou melhor: o cliente não recebe 422 e reenvia enquanto o trabalho antigo ainda ocupa a fila.
- **Caminho do timeout:** o `reject` do timer resolve a promessa de fora; o `finally` limpa o timer; a vaga só volta quando o sharp termina. Teste `image.processor.queue.spec.ts` (relógio falso): fila mais processamento acima de 10 s passa, e processamento acima de 10 s é recusado sem liberar a vaga antes da hora.

```
SEC-246 | Severidade: Baixa | Status: Aberto
Onde: apps/api/src/modules/media/image.processor.ts:21-39 (fila sem teto); media.service.ts:115-119 (conclusão sem reserva do asset)
Problema: a fila de imagens não tem tamanho máximo, e cada item guarda o arquivo inteiro na memória (até upload_max_mb, padrão 5 MB, máximo 20: parameters.definitions.ts:133). Além disso, `complete` checa `status === 'pending'` sem reservar o asset, então vários `complete` simultâneos do mesmo asset baixam o objeto e entram na fila cada um.
Cenário de ataque: uma conta convidada (cliente com exchange_photo, ou lojista) dispara em paralelo até 120 `POST /v1/media/{id}/complete` por IP por hora (media.controller.ts:44; limite por IP em rate-limit.guard.ts:58), inclusive repetindo o mesmo id. Isso dá cerca de 600 MB presos com o padrão de 5 MB, e mais com vários IPs. O compose não limita a memória do container. Pode chegar a OOM e derrubar a API inteira (pedidos, painel). Não envolve dinheiro nem dado pessoal. Exige conta autenticada, e o teste é só para convidados.
Correção recomendada: (1) teto de espera em withSlot (ex.: waiting.length >= 8 -> ImageBusy, que vira 503 "tente de novo em instantes" sem rejeitar o asset); (2) reservar o asset antes de baixar: UPDATE media_assets SET status='processing' WHERE id=$1 AND status='pending' RETURNING, e quem não reservou recebe o estado atual (ou 409); um job de limpeza devolve a 'pending' o que ficar preso em 'processing'.
Como verificar a correção: unit com sharp falso: com a fila cheia, o próximo inspectImage falha rápido com ImageBusy e imageJobStats.waiting() não passa do teto; e2e: 5 `complete` simultâneos do mesmo asset fazem só 1 getObject/processamento e todos recebem o mesmo estado final.
```
Proporcionalidade: com 10 lojas, 30 convidados e sem dinheiro real, **não bloqueia o teste fechado**. Corrigir antes de abrir o cadastro ao público. Dono: backend-dev.

### 12.5 `hours.ts` (d60847b). OK, sem efeito de segurança
`isAllDay` (`:40`) só vale para `00:00` com fim `>= 23:59`, o maior que o admin aceita. É usado em `isLogisticsOpen` (`:45`) e em `endsBeforeClosing` (`:69`, que só trocou para o helper). Dia fechado continua fechado (`hours.spec`, caso BUG-066). Único chamador: `logistics-availability.service.ts:50`. Só muda a disponibilidade do último minuto do dia. Não toca preço, papel nem dados.

### 12.6 `publish-error.ts` e `editor-page.tsx` (6e8e513). OK, sem vazamento
- O trecho mostrado vem do `content` que o próprio admin está editando no navegador (`editor-page.tsx:169`), cortado em 60 caracteres (`publish-error.ts:4,11`). A API só manda marcador e número da linha (`legal.service.ts:35-36`). Nenhum dado novo sai do servidor e nada chega a outro usuário.
- Tudo é exibido como texto do React (`Banner` em `reason-dialog.tsx:114`, `error` do `TextArea`). Não há `dangerouslySetInnerHTML` em `features/legal` nem em `components/ui`.
- A regex é montada com o marcador escapado e é linear (`[^\]]*`). Se der erro inesperado, cai na mensagem padrão do painel. O 403 para quem não tem `legal:write` continua coberto no e2e.
- O `fake-api` só existe no e2e do web e importa a regra da API: não chega à produção.

### 12.7 Demais mudanças
Só testes (`bug017`, `logistics-report`, `wb262`, mobile `catalog-stale-time`): número de pedido fixo e relógio de Brasília. Nenhum guard, papel ou validação removida.

### 12.8 Parecer
- **§11.6:** item 1 Fechado (12.2). Item 2 Aberto, em backlog (12.3).
- **Achados novos:** 0 Crítica, 0 Alta, 0 Média, 1 Baixa (SEC-246, anterior ao PR, não é regressão). Nenhum controle foi enfraquecido no range.
- **G4 do v1.2 (código): APROVADO COM RESSALVAS, mantido sobre `685c485`.** As condições do go-live de 9.8 e 9.6 continuam valendo sem mudança.
- **Limites:** revisão de código, unit e o e2e `legal-texts` locais. Não rodei a suíte e2e inteira, o smoke nem um teste de carga real de upload. O tamanho do OOM em SEC-246 é estimativa (buffer vezes quantidade), não foi medido.

## 13. Re-revisão de SEC-246 (2026-12-26, `7284118..1aee0c5`, branch `claude/admiring-lamport-62tq1a`)
Revisão diferencial. Risco Alto: `media/media.service.ts` (upload, concorrência), migração `0071` e a reversão `down/0071.sql`. Médio: `media/db/schema.ts`. Baixo: testes e2e (`media-complete-concurrency`, `migrations-down`, `qa-r13-exploratorio`). Fora do escopo: `docs/gestao/board.md`, `docs/status.md` e o snapshot gerado do Drizzle (não lidos linha a linha). Também li, sem mudança no range: `image.processor.ts`, `s3.storage.ts` (`getObject`), `media.controller.ts`, `rate-limit.guard.ts` e `problem.filter.ts`.

### 13.1 Testes executados (neste container, PostgreSQL e Redis locais, banco `_test`)
| Teste | Resultado |
|---|---|
| e2e `media-complete-concurrency` (6 casos: repetição depois do WebP, 5 simultâneos, recusa simultânea, reserva de outro processo e reserva vencida, falha passageira, teto por conta e global) | 6/6 |
| e2e `stores-onboarding` filtrado por `complete`/`O2-DOC` (inclui `complete` de upload de outro usuário -> 404) | 11/11 |

### 13.2 SEC-246: Fechado
| Parte do achado | Como ficou | Evidência |
|---|---|---|
| Vários `complete` do mesmo asset baixam e processam cada um | No mesmo processo, a repetição recebe a mesma promessa (`media.service.ts:138-139`). Entre processos, `UPDATE ... SET processing_until WHERE status='pending' AND (processing_until IS NULL OR < now()) RETURNING` antes de qualquer leitura do storage (`:151-157`). Quem não reserva recebe o estado final ou 503 sem baixar (`:158-162`) | e2e "5 simultâneos": 1 `getObject`; e2e "reservado no banco": 503 sem `getObject` |
| Recusa ou conclusão por quem não processou | `ready` e `reject` só gravam com `id`, `status='pending'` e `processing_until = lease` desta chamada (`:172-174`, `:239-258`). Sem a reserva, `reject` não apaga o objeto | e2e "recusa simultânea": 1 `deleteObject` |
| Fila sem teto, memória sem limite | Admissão ANTES de baixar: no máximo 8 `complete` por processo e 4 por conta (`:140-141`). `getObject` lê no máximo `maxBytes + 1` (`s3.storage.ts:59`, `Range`). O sharp continua com 2 vagas | e2e "fila cheia": o 9º não chama `getObject` |

**Memória máxima agora é limitada.** Pior caso por processo: 8 buffers de download (8 x `upload_max_mb`: 40 MB no padrão de 5 MB, 160 MB no teto de 20 MB), mais até 2 buffers de trabalhos do sharp que estouraram os 10 s e seguem rodando depois de o pedido sair do mapa (ocupam uma das 2 vagas, então não acumulam), mais a decodificação de no máximo 2 imagens (limitada por `limitInputPixels`: 40 MP, 25 MP no PNG). Antes: cerca de 120 x 5 MB por IP por hora, sem teto. A conta é estimativa a partir do código, não foi medida.

### 13.3 Respostas às perguntas
1. **Dá para contornar o teto por conta com várias contas e IPs?** Sim, em parte, e não importa no teste fechado. Duas contas enchem as 8 vagas do processo, e quem chegar depois recebe 503 com `Retry-After: 5` enquanto durar. O efeito agora é **indisponibilidade só do envio de fotos**, não OOM da API (pedido, pagamento e painel continuam). Manter as vagas cheias exige assets novos o tempo todo: cada `complete` termina o asset, `create` é limitado a 60 por hora por IP (`media.controller.ts:36`) e `complete` a 120 (`:44`). Seriam dezenas de IPs e contas para sustentar mais que alguns minutos. As contas são convidadas e identificáveis (`media_assets.owner_user_id`), então dá para revogar. **Antes de abrir o cadastro ao público** (mesma condição de 12.4): limite de `create` e `complete` também por conta, não só por IP (`rate-limit.guard.ts:57-58`).
2. **A reserva trava asset de outro usuário (IDOR ou DoS)?** Não. `ownedAsset` filtra por `owner_user_id` (`media.service.ts:123-127`) e roda antes do mapa e da reserva: quem não é dono recebe 404 sem tocar em nada. O ID é UUID aleatório. Uma reserva presa (processo que caiu) só afeta o próprio dono, e por no máximo 3 min (risco residual já declarado).
3. **O 503 vaza algo?** Não. Corpo fixo (`SERVICE_UNAVAILABLE`, título e detalhe genéricos, `media.service.ts:35-40`), o mesmo para o teto por conta, o teto global e a reserva de outro processo, e só depois da checagem de dono. Não diz quantas vagas há nem de quem são. `processing_until` não sai na API (`presentMedia` é explícito, `media.controller.ts:19-30`). O único sinal é "o processo está ocupado agora", sem valor prático.
4. **Memória máxima limitada?** Sim (13.2).

### 13.4 Regressões verificadas
- **SEC-195 (EXIF):** o original privado agora é regravado DEPOIS das variantes (`:230-231`). As variantes continuam saindo da versão recodificada (`source`), então nada com EXIF vai para o público. Se a regravação falhar, o asset fica `pending` com o original no bucket privado, igual a antes do `complete`, e não pode ser usado em produto (`drafts.service.ts:391-402`, `UPLOAD_NOT_READY`). Não é regressão.
- **SEC-050 / O2-DOC-05 (dono, tamanho, magic bytes):** checagens iguais, só passaram a receber `lease`. O 404 para outro usuário continua coberto.
- Nenhum guard, `@RateLimit` ou validação foi removido no range.

### 13.5 Observações (sem SEC, backlog)
1. **Sem sinal de saturação:** o 503 do teto não gera log nem métrica, e o teste não mostra quem encheu as vagas. Para detectar abuso, registrar um evento (`media.complete_busy`, com `userId` e ocupação, limitado por janela como `http.db_saturated`). Dono: backend-dev.
2. **[suspeita] `S3Client` sem `requestTimeout`** (`s3.storage.ts:28-34`). Se o storage travar a leitura, o `complete` não termina e a vaga não volta: com 8 travados, o envio fica em 503 naquele processo até reiniciar (a reserva no banco vence em 3 min, a vaga em memória não). Não é provocável por um usuário. Verificar o padrão do SDK 3.1171 e, se não houver, definir um timeout de leitura menor que o lease (ex.: 30 s). Dono: backend-dev.
3. Falta um caso e2e "outro usuário chama `complete` durante a reserva do dono -> 404 e a conclusão do dono não muda". Hoje a ordem do código garante isso. Seria um teste de regressão barato.

### 13.6 Parecer
- **SEC-246: Fechado** sobre `1aee0c5`.
- **Achados novos:** 0 Crítica, 0 Alta, 0 Média, 0 Baixa. 3 observações de backlog (13.5).
- **G4 do v1.2 (código): APROVADO COM RESSALVAS, mantido sobre `1aee0c5`.** As condições de 9.6 e 9.8 continuam valendo. Para abrir o cadastro ao público, soma-se o limite por conta em `create`/`complete` (13.3 item 1).
- **Limites:** revisão de código e e2e focados. Não fiz teste de carga, não medi a memória e não rodei a suíte e2e inteira nem a migração `0071` em banco com dados reais.
