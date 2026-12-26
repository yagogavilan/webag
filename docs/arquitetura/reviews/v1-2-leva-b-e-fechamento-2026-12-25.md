v1.2 leva B, fechamento e SEC-241..245 | APROVADO COM RESSALVAS | tech-lead | 2026-12-25

Escopo: `38abebe..8a7f452` (fim da leva A até o HEAD; contrato 0.8.0 a 0.10.1; migrações 0069 e 0070, 0067 e 0068 reconferidas). Revisão dirigida pelos focos do pedido (contrato x API x app/web, migrações, módulos, virada de pagamento, CSV), não linha a linha das 50 mil linhas (a maior parte é snapshot do Drizzle, cliente gerado e testes).

O veredito é sobre o código do diff. Não substitui o G4: o QA abriu `BUG-051` a `BUG-055` em paralelo (`../../qa/bugs/`, ainda sem commit quando li). `BUG-051` a `053` são de infra de produção que este diff não altera e que eu não revisei (nem na leva A).

## Bloqueantes (do code review)
Nenhum.

## Ressalvas

| # | Rótulo | arquivo:linha | Problema | O que fazer | Dono |
|---|---|---|---|---|---|
| R1 | Importante, antes do G4 | `../api/openapi.yaml` (respostas de `POST /v1/orders` e da criação de troca) | `ORDERS_BLOCKED` (com a extensão `orderId`, que o app usa), `DIRECT_ORDER_LIMIT`, `OPEN_ORDER_LIMIT` e `PICKUP_NOT_AVAILABLE` não aparecem no contrato. Vêm da leva A e passaram no meu primeiro parecer | Documentar os quatro `code` e o `orderId` (patch 0.10.2, só texto) | backend-dev |
| R2 | Importante, antes do QA fechar | `../../produto/prd/v1-2-teste-real-app-cliente.md` (WB-407 C2, WB-410 C1) | R2 da leva A segue aberta em parte: o PRD ainda proíbe a troca automática (contra a DEC-151) e pede a célula "Todas", que o app não tem e a spec de design (§1.2) dispensa. Duplicar banner (WB-411 C3) foi entregue | PO alinha o PRD às decisões; senão o QA reprova critério que já foi decidido | product-owner |
| R3 | Importante (= `BUG-054`) | `apps/api/src/modules/finance/store-finance.service.ts:202-265` | Extrato e CSV do teste somam pedido ainda não entregue; o resumo conta só `delivered`. A soma do CSV não bate com a tela | Recomendo tratar pedido direto não entregue como o cancelado (valores zerados no extrato e no CSV, mesma regra em `finance/domain/direct.ts`). Mantém `vendas + entrega - estornos - comissao = liquido` sem coluna nova. PO confirma | backend-dev, product-owner |
| R4 | Ajuste, antes de ligar o pagamento | `apps/api/src/modules/discovery/banners.service.ts` (`deadDestinations`) | Banner de produto não exige `paymentReady` (o de loja e a página de promoção exigem). Depois da virada, produto de loja sem conta Mercado Pago continua no carrossel e leva a "indisponível" | Somar `paymentReady` na consulta de produto, com e2e | backend-dev |
| R5 | Ajuste | `apps/web/e2e/fake-api/server.mjs` | R5 da leva A aberta (DT-121); a API falsa cresceu em cerca de 290 linhas | DT-121 | mobile-dev (web) |

## Ressalvas da leva A: o que fechou

| Item | Situação | Evidência |
|---|---|---|
| B1 pedir revisão do bloqueio | Fechado | `NoShowBlock.tsx`, `checkout/errors.ts`; `no-show.test.tsx` e `direct-mode.test.tsx` verdes |
| B2 devolução aumentava o resultado | Fechado | `finance/domain/direct.ts` nos quatro pontos, `orders.direct_refunded_cents` (0070); e2e `v12-direct-mode` verde |
| B3 geolocalização no nginx | Fechado | `check-nginx-headers.sh` rodado em nginx real: 14/14 |
| R1 `onTouchCancel` | Fechado | `BannerCarousel.tsx:86` |
| R2 PRD | Parcial | R2 acima |
| R3 teste x real / DT-120 | Fechado | relatórios, financeiro e indicadores filtram `settlement` |
| R4 `APP_DOWNLOAD_HOSTS` | Fechado | compose, `env*.example`, `infra-config.spec.ts` |
| R5 API falsa / DT-121 | Aberto | R5 acima |
| R6 textos de dinheiro na troca | Fechado | `settlement` na troca e `moneyMode` (`unknown` não mostra dinheiro) |
| DT-124 favoritas | Paga | `Favorite.store` devolve os campos |
| DT-122, DT-123 | Abertas | DT-123 cresceu (abaixo) |

## Focos do pedido

| Foco | Conclusão |
|---|---|
| Contrato x API x cliente x app/web | `generate:check` sem diferença; `settlement`, `paymentInApp`, `unblocked`, `NOT_INVITED`, `EMAIL_UNVERIFIED` e `DAILY_ORDER_LIMIT` consumidos pelos tipos de `@webag/shared`, sem tipo à mão. Exceção: R1 |
| Migrações 0067 a 0070 | Aditivas, com default, `lock_timeout` 5 s e `down/` para as quatro (e2e `migrations-down` verde). CHECKs e índices sem `NOT VALID`/`CONCURRENTLY`: aceitável no volume do teste. 0068 apaga de propósito as chaves antiabuso antigas. 0070 sem backfill (DEC-163). **A `down/0067` recusa rodar depois do 1º pedido sem pagamento: a partir daí a volta é por backup.** O `down` é testado sem linhas nas tabelas novas |
| Virada sem migração (WB-417 C8) | Continua valendo: `settlement` por pedido, nada novo depende do modo na estrutura, `v12-payment-switch` verde. Só provado com `fake`; sandbox do Mercado Pago fica para o go-live. R4 aparece na virada |
| CSV `vendas + entrega - estornos - comissão = líquido` | Confere nas linhas simuladas (e2e linha a linha e no total). Real: `entrega` 0,00 e a fórmula não se aplica (documentado na spec §4.1). Diferença para o resumo: R3 |
| Módulos (ADR-007) | Sem ciclo novo. `notices`, `discovery/promo-pages` e `reports` leem tabelas alheias: somado à DT-123 |
| Avisos (ADR-022) | Limite sob trava da linha da loja, destinatário marcado antes do envio, lease e varredura: idempotente. ADR **aceito**, com nota sobre o reenvio único (DEC-162). Envio dentro da requisição: DT-127 |
| Segurança óbvia | Lista de seguidores só com primeiro nome e bairro; exclusão e exportação de conta cobrem adesões e envios. O resto é do Security (`../../seguranca/revisao-v1-2-leva-b-2026-12-25.md`) |
| Histórico | Linear, sem merge, `HEAD` = `origin`. `704a263` só toca `apps/mobile`, `d785a22` só `apps/web`; `544ca59`, `66c787d` e `81a0256` só `apps/api`; contrato (`e3861ab`) antes do código. Coerente |
| `refund-queue.e2e-spec.ts:68` | **Corrigido neste review** (só teste; DT-125). Causa: lote de 50 da conciliação cheio de sobras de outros arquivos. Reproduzido com 50 intenções mais antigas (`expected [] to have a length of 1`); com a correção, passa |

## Dívida registrada
DT-125 (paga), DT-126 (R1) e DT-127 novas; DT-120 e DT-124 pagas; DT-123 ampliada. Em `../divida-tecnica.md`.

## Verificado
`8a7f452`, Node 22, PostgreSQL 18 e Redis em Docker, 2026-12-25, com o QA usando a mesma máquina.

| Comando | Resultado |
|---|---|
| `turbo run typecheck lint --force` | 11/11 tarefas, sem cache |
| `pnpm generate:check` | sem diferença |
| API unitários | 890/890 (85 arquivos) |
| API e2e completo, `REQUIRE_DB_ROLES=1` (1 execução) | 1.341/1.341 (140 arquivos) |
| Web (Vitest) / app (Jest) | 979/979 (111 arquivos) / 552/552 (56 suítes) |
| `sh infra/scripts/check-nginx-headers.sh` | 14/14 |
| `refund-queue.e2e-spec.ts` depois da correção | 7/7; eslint e `tsc` da API sem erro |

Não executado: Playwright, Maestro, aparelho real, build do app e do web, CI do HEAD, Mercado Pago sandbox.

## PR #6

PR #6 (pós-G4, `4acce67..685c485`) | APROVADO | tech-lead | 2026-12-26

**Bloqueantes:** nenhum. **Importantes:** nenhum introduzido pelo PR. Contrato, cliente gerado e migrações sem mudança no intervalo.

| # | Rótulo | arquivo:linha | Achado | O que fazer | Dono |
|---|---|---|---|---|---|
| A1 | Ajuste (anterior ao PR) | `apps/api/src/modules/media/image.processor.ts:21-39`; `media.service.ts:115-119`, `reject()` | Fila de imagens sem teto (= SEC-246). Além do que o Security descreve: o app desiste em 15 s e repete o `complete` da foto de troca, e `reject()` não exige `status = 'pending'`; um 2º `complete` que leia o objeto já regravado em WebP pode apagar a foto aceita (por leitura, não reproduzido) | DT-128; não bloqueia o teste fechado | backend-dev |
| A2 | Nit | `apps/web/e2e/fake-api/server.mjs:8` | Import de `.ts` da API exige Node 22.18+; `engines` diz `>=22.12` (CI e `.nvmrc` usam 24) | Nada agora; nota na DT-121 | mobile-dev (web) |

**Fila de imagens sem limite de espera (dúvida do backend): aceitável no teste fechado, sem limite novo agora.**
- O limite antigo não continha carga: aos 10 s o pedido era recusado, mas o trabalho ficava na fila com o buffer e rodava depois. O PR não piora memória nem CPU; deixa de recusar envio válido.
- Volume: 10 lojas enviando fotos, 2 vagas. A borda ainda corta a espera (app 15 s, nginx 60 s) `[HIPÓTESE: sem teste de carga]`.
- Sobra um caso: sharp travado nas 2 vagas deixa os envios pendurados em vez de recusados. Raro; o teto de espera da DT-128 resolve.
- Sobre a correção proposta na SEC-246: não expor `processing` em `MediaAsset.status` (valor novo de enum no contrato, com app publicado). Reservar em coluna própria, ou devolver `pending` no DTO.

**Import cross-app na API falsa: aceito como está (só teste), sem dívida nova.** Não entra em build nem imagem e evita uma segunda cópia da regra de marcadores. Condição: `legal-variables.ts` continua sem imports (se ganhar um, o Playwright falha na subida, à vista).

**Padrão a repetir:** `image.processor.queue.spec.ts` (sharp e relógio falsos) prova a regra de tempo sem depender da máquina.

**Dívida registrada:** DT-128 (fila e `complete`), DT-129 (produção só por `NODE_ENV`, pedida pelo Security §12.3); DT-121 anotada. Em `../divida-tecnica.md`.

**Regressão (cada teste falha com o código de `4acce67`, conferido em worktree separado):**

| Mudança | Teste | Sem a correção |
|---|---|---|
| Timeout de imagem (`545c143`) | `image.processor.queue.spec` | falha (quem esperou é recusado) |
| 00:00-23:59 (`d60847b`) | `hours.spec`, caso BUG-066 | falha |
| Seed valida antes de gravar (`07be2fd`) | `legal-texts.e2e`, Security §11.6 | falha (grava 1 documento e 1 flag) |
| Marcador e linha no 422 (`6e8e513`) | `legal.spec.tsx` | 2 falhas |

**Verificado** (código de `685c485`, 2026-12-26, PostgreSQL e Redis locais):

| Comando | Resultado |
|---|---|
| `turbo run typecheck lint --force` | 11/11, sem cache |
| `pnpm generate:check` | sem diferença |
| API unitários / e2e completo com `REQUIRE_DB_ROLES=1` | 918/918 (87 arquivos) / 1346/1346 (140 arquivos) |
| Web (Vitest) / app (Jest) | 1003/1003 (113 arquivos) / 559/559 (56 suítes) |
| Playwright (`playwright.tmp.config.ts`, build de produção) | 100 passaram, 3 pulados |
| CI em `ef428b8` (mesmo código) | `lint, typecheck, test, build`, Playwright e smoke de produção com sucesso |

Não executado: Maestro, aparelho real, teste de carga de upload.

## BUG-067/SEC-246

BUG-067/SEC-246 (`7284118..0f988ff`, código em `1aee0c5`) | COM RESSALVAS | tech-lead | 2026-12-26

**Bloqueantes:** nenhum. A correção faz o que DT-128 e BUG-067 pediam e não muda o contrato. Ressalvas abaixo não seguram o merge nem o teste fechado.

| # | Rótulo | arquivo:linha | Achado | O que fazer | Dono |
|---|---|---|---|---|---|
| R1 | Importante (anterior, fora do diff; por leitura, não executado) | `apps/mobile/src/features/exchanges/PhotoPicker.tsx:36-56` | `upload()` atualiza a lista a partir da cópia tirada quando a foto foi adicionada. Com 2 envios sobrepostos: o 1º que termina remove a 2ª foto da tela; o 2º devolve a 1ª como `uploading` para sempre e o "enviar pedido de troca" não responde (`app/(customer)/exchange/new.tsx:185`) até o cliente remover a foto | Atualização funcional (`setPhotos(cur => ...)`) e teste com 2 envios sobrepostos. Antes do próximo build do teste; QA registra o BUG | mobile-dev |
| R2 | Ajuste (anterior) | `apps/mobile/src/api/exchanges-api.ts:70-71` | O retorno do `complete` é ignorado: repetição de um asset já recusado responde 200 `rejected` e o app marca a foto como enviada; o erro só aparece ao enviar o pedido | Exigir `status === 'ready'`; senão, marcar `failed` com o motivo | mobile-dev |
| R3 | Ajuste | `apps/mobile/src/api/http.ts:139-141` | No 503 o app repete em cerca de 0,4 s e 0,8 s e ignora `Retry-After: 5`; com a fila cheia, desiste antes da hora e o "tentar de novo" cria outro upload e reenvia o arquivo | Respeitar `retryAfter` no 503 (teto de ~5 s). Antes de abrir o cadastro | mobile-dev |
| R4 | Verificar | `apps/api/src/platform/storage/s3.storage.ts:28-34`; `media.service.ts:141-142` | O `S3Client` não define timeout. Antes, uma leitura travada prendia só o próprio pedido; agora prende uma das 8 vagas até reiniciar (8 travadas = todo envio em 503). Concordo com o Security §13.5 item 2 | DT-130: timeout menor que o lease e evento de log no 503 do teto | backend-dev |
| R5 | Ajuste | `docs/arquitetura/api/openapi.yaml:3162` | `completeUpload` não lista `503`; o texto de `ServiceUnavailable` só cita banco saturado. Aditivo, não quebra o app | Declarar o 503 e a nova causa (0.11.1) | backend-dev |
| R6 | Ajuste | `apps/api/test/media-complete-concurrency.e2e-spec.ts:103-105` | "Recusa simultânea" libera a leitura sem esperar a 2ª chamada entrar; em máquina lenta ela chega depois e responde 200 `rejected` (teste instável) | Esperar os 2 `ownedAsset`, como no 1º caso | backend-dev |

**(a) Migração 0071: segura e reversível.** Coluna nula sem default (só metadado), `lock_timeout` de 5 s, `when` do journal igual ao do `down`, sem diferença entre schema e snapshot. O compose de produção roda `migrate` antes da API. Ida, volta e reaplicação passaram como `webag_migrator`. Cuidado na volta: o código novo lê `processing_until` em toda consulta a `media_assets` (vitrine, carrinho, pedidos), então rodar `down/0071.sql` com a API nova no ar derruba essas telas. Trocar a imagem primeiro. Voltar só a imagem também é seguro, sem o `down`.

**(b) Reserva como `webag_app`: funciona.** É um `UPDATE` condicional (o segundo reavalia o `WHERE` após o bloqueio da linha), sem `FOR UPDATE`, trava consultiva ou DDL; o privilégio de tabela já cobre a coluna nova. Os 6 casos passaram com `TEST_DB_AS_APP=1`.

**(c) O que o usuário vê no 503.** Nenhuma tela mostra o `detail` da API, e nenhuma mensagem afirma algo falso.

| Onde | Mensagem | Tentar de novo |
|---|---|---|
| Galeria do produto, foto rápida, colar lista, perfil, documento | "Não foi possível enviar..." (genérica) | Reenvia o arquivo com upload novo |
| Novidade da loja | "A imagem não subiu... Tente escolher de novo." | Escolher de novo |
| Banner (admin) | "A imagem não subiu. O que você preencheu continua aqui." | Botão, upload novo |
| App, foto de troca | "Foto {n} não enviou. Tentar de novo." | Upload novo (ver R3) |

O painel web não exige mudança para o teste fechado. Melhoria para antes da abertura: repetir o mesmo `complete` respeitando `Retry-After` em `apps/web/src/lib/image/upload.ts` (resíduo (b) da DT-128).

**(d) Riscos residuais: aceitáveis no teste fechado.**
- Falha entre regravar o original e gravar `ready`: custa reenviar uma foto que continua no aparelho. A janela inclui também o `putObject` que grava e devolve erro (timeout), não só queda do processo ou do banco. No caso de produto, ficam variantes públicas órfãs, já sem EXIF.
- Asset preso por 3 min: efeito quase nulo, porque painel e botão "tentar de novo" do app criam asset novo; o pendente sai na retenção (`retention.service.ts:199`, conferido).
- Web sem repetição no 503: exige 5 envios simultâneos na conta ou 9 no total.
- Tetos 8/4 (decisão do CEO): sem objeção. Memória de download limitada a 8 x `upload_max_mb`.

**Padrão a repetir:** reservar com `UPDATE` condicional antes do trabalho caro e exigir a mesma reserva em toda escrita final.

**Dívida registrada:** DT-130; DT-128 anotada. Em `../divida-tecnica.md`.

**Verificado** (código de `1aee0c5`, PostgreSQL 18.6 e Redis locais, `REQUIRE_DB_ROLES=1`):

| Comando | Resultado |
|---|---|
| e2e focados (16 arquivos: novo, upload/mídia, `migrations-down`, `qa-r13`, `db-roles`) | 279/279 |
| e2e de upload com `TEST_DB_AS_APP=1` (5 arquivos) | 71/72; a falha é DDL do próprio teste (`O2-DOC-09`, `alter table audit_log`), modo que `vitest.config.e2e.ts` já declara |
| unitários `media`, `database`, `storage`, `http` | 68/68 (10 arquivos) |
| Novo e2e contra o serviço de `7284118` (troca temporária, restaurada) | 6/6 falham |
| `tsc --noEmit` (API); ESLint em `media` e nos 3 e2e alterados | sem erros |
| `drizzle-kit generate` | "No schema changes" |

Não executado: `generate:check` (contrato e cliente sem diff), suíte completa, web, app, Playwright, build, Maestro, teste de carga. Ficam com o CI.

### Adendo: re-review dos ajustes (`e453843..6d3501d`)

BUG-067/SEC-246, adendo | APROVADO (liberado para o QA) | tech-lead | 2026-12-26

**Bloqueantes:** nenhum. R1 a R6 fechados; BUG-068 corrigido no código (falta o reteste do QA em aparelho); DT-130 paga.

| Ponto pedido | Conclusão |
|---|---|
| PhotoPicker (`a32ea52`) | Toda mudança da lista é funcional; foto removida não volta; só `ready` conta como enviada |
| "Requisição repetível" (`294eb52`) | É `retry: true` ou `idempotencyKey` (`http.ts`, `canRetry`), regra que já valia. Sem nenhum dos dois não há repetição. Pedido e troca usam `Idempotency-Key`; cartão, pagamento da troca e avaliação não repetem. Dos POSTs com `retry: true`, endereço é deduplicado no servidor, cancelar/contestar/trocar dependem do estado, e `createUpload` repetido só deixa um asset órfão (sai na retenção). O commit não aumenta o número de tentativas |
| Prazos do S3 (`ec8dba9`) | Cobrem conexão, socket ocioso e operação inteira, inclusive o corpo; teste com servidor HTTP real |
| Log `media.complete_busy` | Só `reason`, `userId` (UUID interno), `inFlight`, `count`, `windowMs`. Sem e-mail nem nome |
| Prazo vencido responde 500, não 503 | Aceito no teste fechado: o app repete 5xx no `complete`, a reserva é solta (e2e) e o resíduo está na DT-130 (c) |
| Contrato 0.11.1 (`6d3501d`) | Aditivo (503 em `completeUpload`), cliente regenerado, não quebra o app |

**Ajustes (não seguram o QA):**
- `apps/mobile/app/(customer)/exchange/new.tsx:174-185` (anterior): com uma foto enviada e outra `failed`/`rejected`, "Pedir troca" segue só com a enviada. O cliente vê o aviso na tela; decidir depois se o envio deve pedir a remoção. Dono: mobile-dev.
- `media.service.ts`, `busy()`: no `process_limit`, o `userId` é o de quem foi recusado, não de quem ocupa as vagas. Para achar o abuso citado no Security §13.5, consultar `media_assets` com `processing_until > now()`.

**Verificado** (`6d3501d`, PostgreSQL 18/PostGIS e Redis locais, `REQUIRE_DB_ROLES=1`):

| Comando | Resultado |
|---|---|
| unitários `platform/storage`, `modules/media`, `contract-r2` | 89/89 (4 arquivos) |
| e2e `media-complete-concurrency` | 9/9 |
| Jest `exchange-photos`, `api-client` | 29/29; com os 3 fontes de `e453843` (troca temporária, restaurada), 11 falham |
| CI em `6d3501d` | `lint, typecheck, test, build`, Playwright e smoke de produção com sucesso |

Não executado localmente: lint, typecheck, `generate:check`, suíte completa (ficam com o CI acima); Maestro e aparelho real.
