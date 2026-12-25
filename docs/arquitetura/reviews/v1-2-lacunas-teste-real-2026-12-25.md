v1.2 | MAPEAMENTO (não é aprovação de release) | tech-lead | 2026-12-25

Objetivo: app do cliente em teste real fechado, sem pagamento no app. Tudo abaixo vem de leitura do código no branch `claude/admiring-lamport-62tq1a` (HEAD `ac1335c`). Nada foi executado (ver "Verificado"). Conciliado com o PRD `docs/produto/prd/v1-2-teste-real-app-cliente.md` e a DEC-147, publicados durante este mapeamento: onde o PRD pede mais que o pedido original, a diferença está em §0.1.

## 0. Antes de planejar

**DEC-148 (respostas do fundador, registrada durante este mapeamento) prevalece onde divergir do PRD.** Teste simulado com operação real (~30 amigos, 10 lojas, ninguém recebe dinheiro); comissão calculada e mostrada como simulada; entrega pela loja ou retirada; lojista vê quem ativou novidades; servidor e contas de loja só depois do app pronto; o escopo é leva A e B com G4 local e R1.0 provada. O efeito está em §0.2.

| # | Fato | Consequência |
|---|---|---|
| 1 | `CLAUDE.md` §7.2 e ADR-002: "Pagamento é sempre via Mercado Pago" | O modo direto contraria regra inviolável. Exige decisão escrita do fundador em `decisoes.md`, ADR-021 e o fundador ajustando o `CLAUDE.md` |
| 2 | Cliente real = produção (`CLAUDE.md` §7.3 e §7.6) | Precisa de G4 com escopo "teste fechado" e autorização escrita. SEC-200 (limite por IP em rede móvel, DEC-115/117) bloqueia deploy até G4 ou aceite do fundador |
| 3 | O branch tem a R2 (contrato, migrações 0064 a 0066, motor de cupons R2.2) fora da `main`, sem QA (DEC-145) e sem CI no HEAD. `main` (`f74f258`) está com CI verde | Decidir a base. Recomendo seguir neste branch, campanhas desligadas (orçamento R$ 0), rodar a suíte inteira e abrir PR antes de construir |
| 4 | Parte do pedido já existe: carrossel de banners, admin de banners com upload, favoritos de loja e produto, filtros na tela de resultados | A rodada é bem menor que o pedido sugere. Se o fundador vê "um banner só", `[HIPÓTESE]` está olhando o protótipo HTML (`docs/prototipo/app-cliente-v3.html`) ou um ambiente com 1 banner: confirmar antes |

### 0.1 O que o PRD v1.2 acrescenta ao mapa

| Leva | Item (história) | Impacto no código | O/M/P | E |
|---|---|---|---|---|
| A | Pix ou dinheiro e "troco para quanto" (400 C2) | 2 colunas no pedido, contrato, telas | 0,2/0,3/0,5 | 0,3 |
| A | Loja registra "recebi em Pix/dinheiro/não recebi" (402 C4 a C6) | Coluna, campo no concluir, estado "não informado" com lembrete | 0,5/0,8/1,5 | 0,9 |
| A | "Devolvi o valor" e troca só conclui depois (403 C4) | Muda a conclusão da troca (`exchanges.service.ts`, `passInspection`) e alerta | 0,5/0,8/1,5 | 0,9 |
| A | Limite por endereço, teto de R$ 300, bloqueio por não comparecimento e desbloqueio (404) | Parâmetros, contagem, tela do admin | 0,5/0,8/1,5 | 0,9 |
| A | "Atualize o app" (406 C5) | **Não existe** (sem versão mínima na API nem no app). Precisa estar no 1º APK | 0,3/0,5/1 | 0,6 |
| A | Banner: prévia, duplicar, recusar o 9º (411) | Hoje o limite (10) é só da listagem pública | 0,3/0,5/1 | 0,6 |
| B | Página de promoção com produtos e lojas escolhidos (412) | Exige busca de produto no admin | 0,6/1/2 | 1,1 |
| B | Painel do teste (405) | Consultas e tela novas | 1/1,5/2,5 | 1,6 |
| B | Imagem no aviso, denúncia e moderação (414, 416) | Finalidade de upload, fila de denúncias | 1/1,5/3 | 1,7 |

Acréscimo com revisões: leva A ~+5, leva B ~+5.

### 0.2 O que a DEC-148 muda

| Decisão | Mudança técnica | O/M/P | E |
|---|---|---|---|
| Entrega pela loja | **Não existe no código:** o papel da loja termina em `ready_for_collection` (DEC-036, `orders/domain/state.ts`). Em pedido direto, a loja passa a marcar `out_for_delivery` e `delivered`, e `readyForCollection` não cria corrida. Gravar no pedido quem entrega (`delivery_by: store \| webag`) para não quebrar a logística da Webag depois | 1/1,5/2,5 | 1,6 |
| Comissão simulada | Calcular e gravar a comissão real no pedido; painel, financeiro e relatórios mostram "simulada, não cobrada" | 0,5/0,8/1,5 | 0,9 |
| Lojista vê quem ativou; limite por dia, semana e mês por loja | Lista só com primeiro nome e bairro; aviso no opt-in; 3 limites por loja no admin. Substitui "só contagem" (RN-T16, PO atualiza) | 0,5/0,8/1,5 | 0,9 |
| DEC-149: tela do admin "Notificações das lojas" | Habilitar por loja, limites dia/semana/mês com padrão global, uso de cada janela, total de inscritos, histórico auditado de envios e de mudanças de limite | 0,8/1,2/2 | 1,3 |

Pagamento registrado pela loja (PRD 402 C4 a C6): como ninguém recebe dinheiro, o PO pode cortar (~0,9 UT).

## (a) Item a item

PERT em UT (1 UT = 1 janela de um agente) `[HIPÓTESE, não calibrada]`. O/M/P e E = (O+4M+P)/6.

| Item | O que existe | O que falta | O/M/P | E |
|---|---|---|---|---|
| **1. Concluir sem pagamento** | Pedido exige `pix` ou `card` (`orders.controller.ts:25`); visibilidade da loja exige conta MP ativa | Tudo (seção b) | | |
| 1a API | | Flag, provedor `none`, visibilidade, criação direta, migração, limites, textos, extrato | 3/4,5/7 | 4,7 |
| 1b Mobile | `checkout.tsx`, `pay/`, `confirmed/` | Opção "pagar à loja", pular PIX, textos do pedido e do cancelamento | 1,5/2/3,5 | 2,2 |
| 1c Web | Painéis lojista e admin | "Cobrar R$ X", cadastro sem etapa do MP, flag, textos da logística, extrato | 1/1,5/3 | 1,7 |
| **2. Banners** | `discovery/banners.*` (cidade, destino, período, ordem, métricas, máx. 10); `BannerCarousel.tsx` (arrasta, snap, pontos); `/admin/banners` (upload, recorte 2:1, reordenar) | Próximo banner aparecendo na borda (hoje ocupa a largura toda); banners somem no modo "Retirar" (`(tabs)/index.tsx:107`) | 0,3/0,5/1 | 0,5 |
| **2. Telas de promoção** | Não existe. Destino do banner só loja, categoria, produto ou cupom (produto = colar UUID) | API + admin + tela (seção c) | 2,7/4/7 | 4,3 |
| **3. Filtros na home** | `search/products` já filtra categoria, preço, nota, distância, frete e ordena por `discount`; `results.tsx` + `FiltersSheet.tsx` | Atalhos na home (categoria, preço, ofertas, melhor avaliadas); `discount` não está em `PRODUCT_SORTS` (`filters.ts`); `results` receber `sort`/`tab` por parâmetro; `promoOnly` na API | 0,5/1/1,8 | 1,1 |
| **4. Categorias visíveis** | `CategoryRow.tsx`: lista horizontal, bloco de 88 px; seed tem 8 raízes | Grade 4 x 2; exibir também no modo "Retirar" | 0,2/0,3/0,5 | 0,3 |
| **5. Favoritar loja** | Pronto: tabela `favorites` (loja OU produto), `PUT/DELETE /v1/me/favorites/*`, `favorites.tsx` com aba Lojas, coração na loja | Só descoberta: atalho na home (hoje só pela Conta) e coração no cartão da loja. Visibilidade depende de 1a | 0,4/0,7/1,2 | 0,7 |
| **6. Novidades da loja** | Push transacional e campanhas do admin; não há "postagem de loja" | Assinatura por loja, postagem no painel, envio, tela (seção e) | 3,6/5,4/9 | 5,7 |
| 6 pré-requisito: push no aparelho | `expo-notifications`, `push_devices`, `PushTransport` | **Push não chega hoje em build Android:** sem `android.googleServicesFile` (FCM) em `app.config.ts`. API envia `channelId: 'default'` (`push.transport.ts:57`) e o app só cria `orders` (`push.ts:30`) `[verificar em aparelho]`. Toque em push de campanha não navega (`notifications/open.ts` só trata pedido e troca) | 0,4/0,7/1,2 | 0,7 |

### Bloqueantes de go-live que não estavam no pedido

| # | arquivo | Problema | Correção |
|---|---|---|---|
| B1 | `stores/geocoding.ts` (`centerOf`), `stores.service.ts:236-241`, `lojista/onboarding/step2.tsx` | Em produção sem `GEOCODER_URL` (padrão) o CEP volta sem coordenada e o painel não tem como marcar o ponto: a loja recebe 422 `CEP_LOOKUP_INCOMPLETE` e **não consegue se cadastrar**. O guia de deploy diz que o lojista "ajusta o pino no mapa"; essa tela não existe | Botão "usar minha localização atual" (na loja) e campo lat/lng para o admin; ou contratar geocodificador (conta do fundador). E 0,7 |
| B2 | `env.ts:248`, `docker-compose.prod.yml:218` | Produção só sobe com Mercado Pago real (5 chaves) | Provedor `none` (seção b) |
| B3 | `stores.service.ts:401` e 6 consultas de visibilidade | Sem conta MP a loja não envia o cadastro nem aparece | Seção b |
| B4 | `logistics/domain/whatsapp.ts:37`, `logistics/delivery-dialog.tsx:299` | Mensagem ao motoboy diz "pago no app. Não cobrar do cliente": no modo direto a loja entrega de graça | Texto por `settlement`, com o valor a cobrar |

`APP_ENV=staging` com provedor `fake` **não** é atalho: não há rota de simulação (o pedido ficaria aguardando PIX) e o guia proíbe cliente real.

## (b) Pagamento direto à loja

### Chaves
| Chave | Camada | Regra |
|---|---|---|
| `PAYMENT_PROVIDER=none` (novo) | env (infra) | Aceito em produção, sem chaves MP. `createPayment`/`refund` respondem 503, webhook 401, OAuth 503 |
| flag `pagamento_no_app` (padrão ligada) | admin (negócio) | Efetivo = flag E provedor diferente de `none`. Ligar com `none` = 409. Padrão ligada mantém os testes atuais; no teste, desligar |

**Armadilha:** `payments.module.ts:23-24` e `stores.module.ts:48` fazem `=== 'mercadopago' ? mp : fake`. Acrescentar `none` sem mexer nas duas fábricas faz a produção rodar o provedor **fake** em silêncio. Trocar por `switch` exaustivo, com teste.

### Estados (sem estado novo)
`awaiting_payment` -> `received` na **mesma transação** da criação -> fluxo normal (`accepted`, `in_preparation`, `ready_for_*`, `delivered`; `refused`/`cancelled` devolvem estoque).

- Extrair de `markPaid` um `confirmReceived` (baixa estoque, confirma reserva, `acceptDeadlineAt`, ETA, evento `awaiting_payment` -> `received`). Só o caminho `in_app` chama o ledger. Assim e-mail à loja, tempo real e push continuam funcionando (dependem de `from === 'awaiting_payment'`).
- Migração: `orders.settlement text not null default 'in_app'` (`in_app` | `direct`). `paid_at` passa a significar "recebido pela loja" (RN-15), documentado; renomear vira dívida. Ampliar o `CHECK payment_method in ('pix','card')` de `dashboard_daily_facts` (`drizzle/0065:90`).
- Sem `payment_attempts`: estorno não dispara (`closeOrder` já exige `paymentAttemptId`), `adminRefund` responde `ORDER_NOT_PAID`.

### Dinheiro e razão
| Campo | Modo direto |
|---|---|
| `total` | subtotal + entrega |
| `commission` | **Calculada pela regra normal e gravada** (DEC-148), marcada como simulada por `settlement = direct` |
| `serviceFee`, `applicationFee` | 0 (sem taxa e sem split) |
| Entrega | Da loja: entra no que ela recebe, fora da base da comissão |
| Ledger | **Nenhum lançamento** (razão é dinheiro real e append-only), nenhum repasse, nenhum estorno |
| Cupons | **Todos desligados** (RN-T06, DEC-147): recusar na sacola, inclusive os da loja |
| Financeiro e relatórios | Hoje comissão e líquido do lojista vêm do ledger (viriam 0). Para pedido direto, calcular do snapshot do pedido e separar em linha "simulada"; nunca somar à receita real. `payoutStatus: direct` |

A regra vale na **cotação da sacola** (mesma conta do pedido), senão `expectedTotalCents` diverge.

### Contrato (tudo antes do primeiro APK)
- `Cart.paymentOptions: ('pix'|'card'|'on_delivery')[]` (o app obedece ao servidor, não a uma constante).
- `createOrder.paymentMethod` + `on_delivery`; recusado se a flag está ligada; `pix`/`card` recusados se desligada (409 `PAYMENT_UNAVAILABLE`).
- `Order.payment`: `method: on_delivery`, `status: not_applicable`. Pedido do lojista ganha `payment { method, collectCents }`.
- `StatementLine.payoutStatus` + `direct`; campos de comissão simulada no extrato, resumo e relatórios; filtro do admin + `on_delivery`; `MerchantStore.payout.required`; ações `dispatch`/`complete` da loja em entrega direta.

### Onde mexer (além do pedido)
- Visibilidade, num único fragmento SQL em `stores` (hoje repetido): `store-feed.service.ts:135`, `browse.service.ts:115`, `favorites.service.ts:36,101`, `cart.service.ts:183,462`, `stores.service.ts:81` + `domain/visibility.ts:11`, `:401`. Não criar conta de pagamento falsa para contornar.
- Textos que ficam falsos: push/e-mail "Pedido pago", "Recebemos o pagamento", "estorno foi iniciado", "valor devolvido" (`notifications/domain/catalog.ts`); app `order/[id].tsx:213` (mostraria "Cartão") e `:321`; "O Webag cuida do pagamento" (`pt-BR.ts`); Termos e Privacidade.
- Loja precisa do telefone também em **retirada** direta (hoje só entrega): é como confirma o pedido. Atualizar aviso de privacidade.
- Trocas: desligar `trocas_voluntarias` (taxa e diferença cobram pelo provedor). Arrependimento e defeito continuam (CDC): tela e push dizem "a loja devolve o valor", sem estorno automático.
- Parâmetros sem código: `entrega_compensacao_tipo=nenhuma` (cria cupom pago pela Webag), `frete_gratis_acima_cents=0`, `taxa_servico` desligada, `loja_aceite_timeout_min=30` (RN-T09).
- Mudar `pagamento_no_app`: só super admin, com 2º fator e motivo, auditado (WB-401 C6) `[verificar o que as flags já exigem]`.
- PRD 402/403 acrescentam ao pedido `direct_method` (`pix` | `cash`), `change_for_cents`, `received_method` (`pix` | `cash` | `not_received`) e a marca de devolução. São registros informativos: nunca geram ledger.

### Abuso e segurança
| Risco | Controle mínimo |
|---|---|
| Pedido falso trava estoque (baixa na criação) | RN-T07: máx. 1 pedido aberto por conta **e por endereço** (CEP + número), sob trava; teto `pedido_sem_pagamento_max_cents`. `pedidos_pendentes_max` não cobre (só conta `awaiting_payment`). Aparelho (HMAC do `deviceId`) é reforço barato, recomendo incluir |
| Conta descartável | E-mail confirmado obrigatório no modo direto; telefone preenchido; teto diário |
| Não comparece | Retirada expira em `retirada_prazo_horas` (já devolve estoque); bloqueio após 2 ocorrências em 30 dias (RN-T08), admin desfaz com motivo |
| Loja infla nota/mais vendidos sem custo | Barrar membro comprando na própria loja `[verificar se já há bloqueio]`; admin remove avaliação |
| `X-Device-Id` é forjável | Aceito no teste fechado; não tratar como identidade |

### Testes exigidos
Criação direta (estoque baixado, sem tentativa, sem ledger, sacola vazia); repetição idempotente; limites sob concorrência; cancelamento e timeout de aceite devolvem estoque; método errado para a flag; loja sem MP visível só com a flag desligada; virar a flag não altera pedido aberto; boot de produção com `none` sobe e nunca resolve `fake`; extrato e relatórios; texto do motoboy e das notificações. A suíte atual passa **sem edição** com a flag ligada.

### O que não pode quebrar quando plugar o pagamento real
1. O APK já contém os dois caminhos e obedece `paymentOptions`: ligar é só servidor.
2. `settlement` é por pedido; aberto como direto termina como direto.
3. Ligar a flag esconde loja sem conta MP: a tela da flag mostra quantas e pede confirmação; o lojista conecta o MP antes (fluxo mantido).
4. Consultas de dinheiro filtram por `settlement`; nada de lançamento retroativo sem decisão.

## (c) Banners, carrossel e telas de promoção

- **Banners:** reaproveitar tudo. Só: borda do próximo banner (`width` um pouco menor), mostrar no modo "Retirar". Rotação automática: não (acessibilidade, decisão atual). No navegador de desktop o mouse não arrasta a `FlatList`: testar em celular.
- **Upload (pronto, repetir o padrão):** `POST /v1/uploads` purpose `banner` -> POST pré-assinado no bucket privado -> `complete` (magic bytes, 5 MB, 40 MP, 2:1) -> variantes WebP sem EXIF no bucket público. O original privado mantém EXIF (aceitável para arte do admin).
- **Página de promoção (WB-412):** tabelas `promo_pages` (título 60, texto 500, `image_asset_id`, `city_id`, `starts_at`, `ends_at`, `active`) e `promo_page_items` (loja ou produto, posição; até 50 produtos e 20 lojas). `GET /v1/promo-pages/{id}?lat&lng` devolve cabeçalho + itens visíveis no ponto via `ProductFeedService` (`productIds` já existe). Banner ganha destino `promo_page` (nome não colide com campanhas de cupom). Aba no `/admin/banners`, permissão `banners:write`, auditada.
- **Não faz:** a página não muda preço (DEC-088); sem construtor de layout. Alternativa mais barata se apertar: regra (categoria, lojas, desconto mínimo) no lugar da escolha item a item, economiza ~1 UT; decisão do PO.
- **Agendamento e cache:** por `starts_at`/`ends_at`, sem job; reusar `cache.wrap('banners', 60 s)` + `bump` e `Cache-Control: max-age=60`; a tela de promoção não precisa de cache no teste.

## (d) Filtros, consultas e índices

| Filtro | Consulta | Índice |
|---|---|---|
| Categoria | `p.category_id = any(...)` (existe) | existente |
| Preço | preço vigente calculado (existe) | nenhum |
| Ofertas / maior desconto | `promoOnly` + `sort=discount` (ordem calculada) | nenhum agora; índice parcial em `products(promo_ends_at) where promo_price_cents is not null` só se o `EXPLAIN` pedir |
| Melhor avaliação | nota da loja, em memória (diretório) | `reviews_store_published_idx` (existe) |
| Distância | `ST_DWithin` | GiST em `stores.location` (existe) |

- Paginação: cursor por deslocamento já em uso; suficiente para dezenas de lojas. Sem migração.
- Loja nova não tem média (mínimo 3 avaliações): "melhor avaliadas" fica sem efeito no começo. Esconder o atalho até existir nota.
- `[verificar]` `selo_de_por`: quando a R2.3 aplicar a regra dos 30 dias, os selos de desconto somem em catálogo novo. Manter a flag desligada no teste.

## (e) Favoritos e novidades por loja

- Favoritar (pronto) e **receber novidades** são coisas separadas: favoritar não inscreve.
- `store_subscriptions(user_id, store_id, subscribed_at, unsubscribed_at)`, única ativa por par: serve de prova de consentimento (LGPD art. 8). `PUT/DELETE /v1/me/stores/{id}/news`; sino na loja; lista com "desligar tudo" em Privacidade > Notificações. Entra no mapa LGPD (SEC-167), exportação e exclusão.
- Envio: **reusar `push_campaigns`** (coluna `store_id`, segmento `store_followers`, janela 9h a 20h, recuperação SEC-165), criado pelo painel do lojista. O aviso (título 60, texto até 300, 1 imagem opcional, sem link nem telefone, 30 dias na página da loja; RN-T14) é registro próprio (`store_news`), e o push leva só título e um trecho; filtro de termos da moderação, denúncia e remoção (WB-416).
- **BullMQ: não.** Não é dependência da API hoje; a varredura com `FOR UPDATE SKIP LOCKED` atende centenas de inscritos (DT-079). Reavaliar acima de alguns milhares ou com 2 réplicas.
- Limites (RN-T15, parâmetros): 2 avisos por loja em 7 dias; 1 push de loja por cliente por dia e 5 por semana, contados à parte do teto da Webag (`push_mkt_max_semana`). Os tetos da loja são por dia, semana e mês, definidos pelo admin por loja (DEC-148); os valores da RN-T15 servem de padrão. A loja vê a lista de quem ativou só com primeiro nome e bairro (nunca telefone, e-mail ou endereço), e o opt-in avisa disso; sem exportação. Passa pelo Security. Flag `novidades_loja`.
- DEC-149: tabela `store_news_settings(store_id, enabled, max_day, max_week, max_month, updated_by, updated_at)`; sem linha vale o padrão global. O envio confere habilitação e as 3 janelas (America/Sao_Paulo) sob trava por loja, na criação e de novo no disparo. Toda mudança vai para o `audit_log` com antes e depois. Loja desabilitada: `[PO definir]` se ainda publica na própria página.
- Sem push configurado, a postagem também aparece na página da loja (não depende do FCM).

## (f) Checklist de go-live do teste fechado

Pela DEC-148 o servidor **não** é preparado agora: até o app ficar pronto fazem-se R1.0 local, `provider none` e G4 local. O restante fica para depois. Contas grátis (Expo, Firebase) são necessárias antes para provar push em aparelho.

| Item | Time | Fundador (conta, dinheiro ou decisão) |
|---|---|---|
| Autorização | Parecer QA + Security com escopo do teste | Registrar em `decisoes.md`; aceitar ou não SEC-200 |
| Servidor e domínio | Deploy pelo `guia-deploy.md` | VPS e domínio (guia: ~R$ 60 a 220/mês e ~R$ 40/ano `[HIPÓTESE]`) |
| HTTPS | nginx + certbot (prontos) | DNS dos 5 hosts |
| R1.0 (Docker, PG 18) | `compose config`, migrar do zero sem superusuário, `db:seed` como `webag_app`, suíte 3x. O CI da `main` já roda PG 18 com `REQUIRE_DB_ROLES=1` | |
| Segredos | `gen-secrets.sh` (inclui `COUPON_FRAUD_HMAC_KEY`, obrigatória no boot); `PAYMENT_PROVIDER=none` | Guardar `.env` e `BACKUP_PASSPHRASE` fora do servidor |
| Backup | `backup-all` + `test-restore` registrados antes do 1º cliente | Bucket R2/S3 separado |
| E-mail | SMTP no `.env` (cadastro e aviso à loja dependem dele) | Conta no provedor, domínio verificado |
| Push | `PUSH_PROVIDER=expo`, canal, `googleServicesFile` | Projeto Firebase (FCM) no EAS; APNs para iOS |
| Android | `eas build --profile preview` (APK por link); `EXPO_PUBLIC_*` reais e `EAS_PROJECT_ID` | Conta Expo (grátis com fila) |
| iOS | Perfil `production` + submit para TestFlight interno | Apple Developer US$ 99/ano; Play (US$ 25) não é preciso para APK |
| Atualizações | `expo-updates` não está instalado: **toda correção no app é um APK novo**; contrato só cresce depois do 1º APK | |
| Monitoramento | Healthcheck externo, `BACKUP_HEARTBEAT_URL`, logs; Sentry só na API (DT-039: app sem captura de erro) | Sentry/healthchecks (planos grátis) |
| Conteúdo | Tabela de frete (seed de produção não cria), cidades, banners, parâmetros da seção b | Lojas reais, fotos, quem opera logística e suporte |
| LGPD | Aviso aos participantes, canal de exclusão | Textos e rodapé hoje com CNPJ de exemplo e `LEGAL_REVIEWED=false`: revisão jurídica ou aceite do risco |

## (g) Ordem e cortes

UT com os acréscimos do PRD (§0.1) e da DEC-148 (§0.2).

| Onda | Conteúdo | E (UT) |
|---|---|---|
| 0 | Base (suíte + PR, 1,7); ADR-021 e contrato (1,1); design (1,0) | 3,7 |
| 1 | Pagamento direto API, depois mobile e web em paralelo; B1; entrega pela loja; comissão simulada; `provider none` e R1.0 (1,7); EAS e push básico (0,7); extras 400, 402 a 404 e "Atualize o app" | 17,7 |
| 2 | Grade, atalhos na home, banner, favoritas | 3,2 |
| Revisões 0 a 2 | TL, Security, QA | ~5,5 |
| **Leva A** | | **~30** |
| 3 (leva B) | Página de promoção, novidades por loja (com a tela da DEC-149), moderação, painel do teste, revisões | ~20 |
| **Total** | O 31 / M 47 / P 81 `[HIPÓTESE, não calibrada]` | **~50** |

A DEC-148 pede leva A e B antes de publicar. Se precisar encurtar (decisão do fundador): (1) push de novidades (fica o sino e o aviso na página da loja); (2) página de promoção por regra em vez de itens escolhidos; (3) painel do teste (WB-405, usar a lista de pedidos). Não cortar: B1 a B4, WB-400 a 404 e 406, backup com restauração antes do 1º cliente, os dois modos de pagamento e "Atualize o app" no primeiro APK.

## Decisões pedidas

**CEO:** base do trabalho (branch com R2 x `main`); sem BullMQ; o PM planejar ~50 UT; PO ajustar RN-T04, RN-T16 e a entrega conforme a DEC-148.

**Fundador:** (1) ajustar o `CLAUDE.md` §7.2 ou registrar a exceção a ele: DEC-147/148 cobrem RN-04 e DEC-036, mas não essa regra; (2) confirmar onde viu o banner único.

## Dívida a registrar (não editei `divida-tecnica.md` nesta rodada)
- `paid_at` com sentido de "recebido" no modo direto.
- Visibilidade da loja repetida em 6+ consultas (paga-se junto com 1a).
- IDs DT-113, DT-114 e DT-115 duplicados em `divida-tecnica.md` (próximo livre: DT-117).

## Verificado
lint / typecheck / testes / build / `generate:check`: **não executados** (mapeamento sem mudança de código; container sem `node_modules`). CI: `main` `f74f258` com os 2 jobs verdes (consulta em 2026-12-25); HEAD deste branch sem checks. B1 a B4 e o `channelId` são de leitura de código: reproduzir em teste antes de fechar a correção.
