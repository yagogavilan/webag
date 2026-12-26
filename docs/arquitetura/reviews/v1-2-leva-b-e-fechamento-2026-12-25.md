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
