# Board — Webag

> Mantido pelo `project-manager`. Fonte única do status. Plano: `plano-execucao.md`. Visão para o fundador: `../status.md`. Escopo: `docs/produto/backlog.md`. Fila técnica detalhada: `fila-backend-dev.md`. Retomada após reinício/limite de uso: primeira tarefa não `Aceito` da onda atual.

**Atualizado:** 2026-12-26 (DEC-176). **Frente atual: v1.2, teste fechado.** No `main`: PR #4 (`9e1c5c6`), PR #5 (`975a983`) PR #6 (`3e939bc`) e PR #7 (`a286d76`; CI verde nos 3 jobs em `d6a9f7e`; Tech Lead APROVADO; contrato 0.11.1; Security fechou SEC-246; QA mantém G4 APROVADO COM RESSALVAS). Sem frente nova de código até as respostas P1 a P4. **Próximo marco: G5 (go-live do teste), 0 de 14. Cor: VERMELHO para o go-live** (caminho crítico parado no fundador, sem data; veto de go-live do Security aberto até as condições 9.8). Ver a seção "v1.2". As seções v1.0 e v1.1 abaixo são histórico; R2.3, R3, R4 e R5 estão pausadas (DEC-147).

**Bugs/achados abertos do v1.2:** nenhum Crítico, Alto ou Médio. Baixas: BUG-062, BUG-064, BUG-069, BUG-059 (residual), Security §9.7-4. Fechados no PR #6: BUG-065, BUG-066; no PR #7: BUG-067, BUG-068, SEC-246/DT-128, DT-130.

## v1.2: teste real fechado do app do cliente (DEC-147 a DEC-172)

PRD: `../produto/prd/v1-2-teste-real-app-cliente.md`. Guia: `../deploy/guia-go-live-teste-v1-2.md`. Textos legais (rascunho): `../produto/legal/aditivo-teste-fechado-v1-2.md`.

### Construção (encerrada)

| IDs | Entrega | Dono | Status |
|---|---|---|---|
| WB-400 a 404 | Pedido sem pagamento, sem Mercado Pago, atendimento da loja, cancelamento e troca sem dinheiro, limites | backend-dev + mobile-dev | Feito, aceito no G4 |
| WB-417, 421 | Comissão simulada de 10%; cadastro de loja sem geocodificador pago | backend-dev + mobile-dev | Feito, aceito no G4 |
| WB-406 | Ambiente do teste (lado do time; o ambiente real é item do G5) | backend-dev | Feito, aceito no G4 |
| WB-407 a 412 | Categorias, atalhos e filtros, favoritas, banners e página de promoção | mobile-dev + backend-dev | Feito, aceito no G4 |
| WB-413 a 416, 418, 419 | Avisos das lojas: ativar, ver quem ativou, limites, enviar, receber, moderar | backend-dev + mobile-dev | Feito, aceito no G4 (push real não provado, AV-10) |
| WB-405, 420 | Acompanhamento do teste; guia de go-live | backend-dev + mobile-dev | Feito, aceito no G4 (guia nunca executado em servidor ou aparelho) |

Evidência: QA `../qa/relatorios/g4-v1-2-3a-rodada-2026-12-25.md` (P1 49/51; AV-10 e TX-03 exigem aparelho; §7 reteste do BUG-063), Security `../seguranca/revisao-v1-2-leva-b-2026-12-25.md` §9 e §10, TL `../arquitetura/reviews/v1-2-leva-b-e-fechamento-2026-12-25.md`. Aceite do PO (DEC-173, PRD §14): 7 aceitas, 14 com ressalva, WB-406 não aceita (C2, termos sem o aviso do teste, depende de P1 a P4; C3 corrigido, DEC-174).

### Marco G5: go-live do teste fechado

Status: nada feito do lado do fundador. Datas propostas pelo PM, não confirmadas.

| # | Item (pronto quando) | Dono | Depende de | Status | Até |
|---|---|---|---|---|---|
| G5-01 | P1 a P4 respondidas (aditivo §1). **P1 trava o build:** se o texto "nada será cobrado" mudar, é código novo antes de gerar os apps | Fundador | — | A fazer | 2026-12-29 |
| G5-02 | Se P1 = A: trocar as frases no app e no painel (aditivo §7 item 2), com TL e QA | mobile-dev | G5-01 | Bloqueado (P1) | +1 dia `[HIPÓTESE]` |
| G5-03 | Autorização por escrito para subir o ambiente e gastar (guia §0, inclui ciência do SEC-200), registrada em `decisoes.md` | Fundador; CEO registra | — | A fazer | 2026-12-29 |
| G5-04 | Contas Apple Developer, Google Play, Firebase e Expo criadas | Fundador | G5-03 | A fazer | pedir até 2026-12-29 |
| G5-05 | Servidor, domínio (5 registros DNS), e-mail transacional e R2 de backup contratados | Fundador | G5-03 | A fazer | 2026-12-30 |
| G5-06 | Enviar `projectId` e domínio; time grava em `eas.json` e `app.config.ts`, CI verde no `main` | Fundador; mobile-dev | G5-04, 05 | A fazer | +1 dia |
| G5-07 | Variáveis do guia §3 preenchidas **antes do seed** (ele grava os dados dentro dos textos); `.env` guardado fora do servidor | Fundador | G5-01 (P2), 05 | A fazer | |
| G5-08 | Checklist do servidor: certificado TLS real; `curl -X PUT https://arquivos.<domínio>/webag-public/x` = 403; portas de entrada só 80 e 443 para o público (SSH é a exceção do guia §2.2; confirmar com o Security, A-22); `S3_INTERNAL_ENDPOINT` certo; backup aparece na nuvem e `test-restore` OK | Fundador executa; Security confere | G5-07 | A fazer | |
| G5-09 | 4 textos legais na versão do teste (bloco mais trocas do aditivo §6), sem marcador `[DECIDIR]` nem `[REVISAR JURÍDICO]`, publicados no admin e abrindo no app; se sem advogado, P4 em `decisoes.md` | product-owner redige; fundador publica; Security confere | G5-01, 08 | A fazer | |
| G5-10 | Admin configurado (guia §6): modo teste, parâmetros, frete, lojas aprovadas com produtos, 2 ou mais banners | Fundador | G5-08 | A fazer | |
| G5-11 | Lista de convidados conferida (e-mails de clientes, lojistas, funcionários e revisor da Apple) | Fundador | G5-10 | A fazer | antes do 1º convite |
| G5-12 | Builds EAS: APK, Play teste interno e TestFlight (externo, com revisão beta aprovada); link do TestFlight em `APP_DOWNLOAD_HOSTS` | Fundador (contas); time apoia | G5-02, 04, 06, 09 | A fazer | |
| G5-13 | Roteiro do guia §7.2 sem falha em 1 Android e 1 iPhone, em dados móveis; inclui 5 fotos seguidas em "Pedir troca" com rede fraca (`../qa/relatorios/g4-v1-2-3a-rodada-2026-12-25.md` §10) | Fundador; QA registra | G5-10 a 12 | A fazer | |
| G5-14 | Pareceres finais (QA, Security, PO) e autorização de publicação/convite registrada em `decisoes.md` | QA, Security, PO; fundador autoriza; CEO registra | G5-08 a 13 | A fazer | |

**Caminho crítico:** G5-03 -> G5-04 (Apple) -> G5-12 (TestFlight) -> G5-13 -> G5-14. Em paralelo, com pouca folga: G5-05 -> 07 -> 08 -> 09/10.
**Estimativa do início do fundador ao 1º convite** `[HIPÓTESE]`, dias corridos: O 3 / M 7 / P 14 (PERT 7,5 ± 1,8). O: contas liberadas em 1 dia, revisão beta em 1 dia, P1 = B, sem falha. M: Apple em 2 a 3 dias, uma correção no servidor ou no build. P: verificação da Apple demorada no fim de ano, revisão beta recusada, P1 = A, falha no aparelho. Se começar em 2026-12-29: provável 2027-01-05. Esforço do fundador: 8 a 12 h `[HIPÓTESE]`, a maior parte em cadastro de lojas e servidor.

### Backlog não bloqueante do v1.2

| ID | Item | Dono | Status |
|---|---|---|---|
| BUG-067, BUG-068 | 2º `complete` apagava foto aceita; fotos sobrepostas na troca sumiam | backend-dev + mobile-dev | Fechado (PR #7, `a286d76`) |
| SEC-246 / DT-128, DT-130 | Fila de imagens com teto (8 por processo, 4 por conta) e timeout no storage | backend-dev | Fechado (PR #7, `a286d76`) |
| BUG-069 | Troca segue sem a foto recusada; botão sem retorno (Baixa) | mobile-dev | Antes da abertura pública |
| DEC-176 (a) | Limite de `create`/`complete` de upload por conta | backend-dev | Antes da abertura pública |
| DEC-176 (b) | Painel web repetir no 503 | mobile-dev | Antes da abertura pública |
| DEC-176 (c) | Timeout no POST ao storage no app | mobile-dev | Antes da abertura pública |
| DEC-176 (d) | Timeout de storage responder 503 | backend-dev | Antes da abertura pública |
| DT-129 | Seed decide se é produção só por `NODE_ENV` (DEC-175) | backend-dev | Backlog |
| SEC §11.6-2 | Mesmo tema da DT-129, apontado pelo Security; segue aberto, sem bloquear | backend-dev | Backlog |
| BUG-062 | Modelo de importação sem BOM (Baixa) | backend-dev | A fazer |
| BUG-064 | Trocar imagem durante o envio pode publicar a descartada (Baixa) | mobile-dev | A fazer |
| BUG-059 | Residual: F5 simultâneo ainda pode dar 429 no painel, com "Tentar de novo" | backend-dev / Security | A fazer |
| SEC §9.7-4 | `check-nginx-headers.sh` conferir todos os cabeçalhos | backend-dev | A fazer |
| DT-121 | Restante: 8 rotas fora da validação da API falsa | mobile-dev / backend-dev | A fazer |
| DT-127 | Envio de aviso espera o push; risco de 504 com muitos seguidores | backend-dev | A fazer |
| DEC-140 / DEC-145 | `maxUses` do cupom da loja volta a opcional, com teto mensal obrigatório | backend-dev | Pausado (R2.3) |
| RET-TESTE | Rotina de apagar ou anonimizar no fim do teste (depende de P3; o texto promete prazo) | backend-dev | A fazer antes do fim do teste |

### Pausado

| Item | Motivo |
|---|---|
| R2.3, R3, R4, R5 (e R1.4, já adiada) | DEC-147: até o teste abrir |
| Refazer o material de divulgação | DEC-143: fim da fila |

## Histórico v1.0 e v1.1

**v1.1 (registro de 2026-11-23): ver seção "v1.1" abaixo (2026-11-22).** **Onda atual (v1.0):** Onda 8 (fechamento): código final congelado em `036e791` (DEC-083); só correção de bug achado por QA/Security entra depois   **Meta:** G4 aprovado com ressalvas por QA e Security (sem veto); falta o CEO registrar; G5 depende do fundador   **Atualizado:** 2026-11-20 (tip `3d40959`, só documentos). v1.1 atualizado em 2026-11-23 (após DEC-140): ver seção abaixo

**Bugs/SEC abertos (2026-11-20):** nenhum Crítico, Alto ou Médio aberto (QA e Security). Baixas: BUG-029 (flake de fixture), BUG-030 (e2e-real depende do pedido do seed), BUG-031 (app sem aviso "versão para revisão"), BUG-028b (Chromium); SEC-189, 186, 146, 149, 150, 161, 162, 163 (c/d), 174; SEC-169 aceito (DEC-067); BUG-010 fechado indicativo (capacidade só em staging). Fechados no tip: BUG-019, 026, 027, SEC-187, SEC-188. Checklist do brief §8: `checklist-dod.md`.

Status: `A fazer` · `Em andamento` · `Em revisão` · `Em QA` · `Aceito` · `Bloqueado`.

## Resumo das ondas

| Onda | Escopo | Status | Evidência |
|---|---|---|---|
| 0 | Fundação | Concluída | `review-onda0-api.md` |
| 1 | Identidade, config, base de pagamento | Concluída com ressalvas | `revisao-onda1.md`, DEC-029 |
| 2 | Lojista, aprovação, catálogo | Concluída com ressalvas | `qa/relatorios/onda-2.md`, `review-onda2-api.md` |
| 3 | Descoberta do cliente | Concluída com ressalvas | `qa/relatorios/onda-3-5.md` |
| 4 | Pagamento, ledger, checkout, pedido, tempo real | Concluída com ressalvas | DEC-043 (Security), DEC-047 (TL), DEC-048 (QA) |
| 5 | Logística da Webag, trocas, financeiro, painéis | Concluída com ressalvas | DEC-036/037/045; QA reprova G4 até BUG-016 |
| 6 | LGPD, marketing, relatórios, ajuda, denúncia, cartão seguro | Concluída; Security reverificou e o QA retestou (`0d902ab`, RC, `036e791`) | `seguranca/revisoes/onda-7-pos-dec-059.md` |
| 7 | Seed, carga, docs técnicas | Quase concluída: seed ok, k6 escrito, execução local indicativa; staging é do fundador | `qa/carga/README.md`, `qa/relatorios/setup-do-zero.md` |
| 8 | Fechamento: retestes, revisões, capturas, G4/G5, tag | Time: concluído salvo relatório final e SEC-186 (cerca de 16 de 18 do peso, estimativa); G5 e tag: fundador | G4 Security: APROVADO (adendo final, `036e791`); TL: com ressalvas (A-01/A-02 corrigidos); QA: APROVADO COM RESSALVAS em `036e791` (`g4-final-tip.md`); G5 com condições C1 a C9 e C10 reescrita |

Direção visual v3 (DEC-051/052) e entrega em até 2 h (DEC-053) cruzam as ondas 6 a 8.

## Onda 6 — tarefas

| ID | Tarefa | Dono | Status | Pronto quando |
|---|---|---|---|---|
| T6-01 | API: exportar dados, excluir conta, DSR, retenção (O6.1) | backend-dev | Em revisão | Entregue; Security reverifica |
| T6-02 | API: realtime por ticket, relatórios, push segmentado, cupons, ajuda, denúncia, cartão seguro (O6.2 a O6.5, B.1, B.2) | backend-dev | Em revisão | Entregue |
| T6-03 | Correções do TL R.1 a R.5 | backend-dev | Em revisão | Commits `98a2b14`, `c1064dc`, `bdafb19`, `8cd5202` |
| T6-04 | R.6: N+1 nas listas de pedidos; DT-053 a 058 | backend-dev | Em revisão (confirmar no reteste do QA) | Teste de consultas por requisição |
| T6-05 | Q.1 BUG-011: admin cancela pedido, estorno total cancela | backend-dev | Aceito | Fechado pelo QA com evidência (`onda-7-reverificacao.md` §4) |
| T6-06 | S6.1/S6.2: SEC-155 (G4), 152, 153, 154 (72 h), 156 a 160 e ataques A1 a A6 como e2e | backend-dev | Em revisão | `a7a4ce7`; Security reverifica |
| T6-07 | Q.2: BUG-016 (horário e pausa da logística), BUG-012 (cancelar corrida) | backend-dev | Aceito | BUG-012, 016 fechados pelo QA; BUG-021/022 corrigidos (`c35695e`, `aa41a2a`), reteste na T8-01 |
| T6-08 | Q.3: BUG-014 (retirada 48 h), BUG-015 (retestar), BUG-017 (parâmetros sem efeito), BUG-018, BUG-019 | backend-dev | Aceito (014 a 018); BUG-019/020/023/024/025 corrigidos, reteste na T8-01 | QA reteste |
| T6-09 | S6.3: SEC-161 a 165 e 167; DT-059 a 064 | backend-dev | Em andamento | DT-059 a 064 e SEC-167/177/180 feitos; Baixas restantes não bloqueiam G4 |
| T6-10 | Web: painéis da Onda 6 (ETA, lotes, contato, parâmetros, disputas, avaliações, ajuda, exportação/exclusão, marketing) e `/pagar/cartao` | mobile-dev | Em revisão | `f8c8bc5`, `c235edb`, `26b0e22` |
| T6-11 | App: excluir conta, exportar dados, consentimentos, ajuda, denúncia, push aberto (SEC-166) | mobile-dev | Em revisão | `a6eb5bb`; Security e QA validam |
| T6-12 | App: cartão pela página segura; PIX por relógio do servidor, socket único (I11) | mobile-dev | Em revisão | `972ca19`, `5f2f1b8` |
| T6-13 | Entrega em até 2 h: ETA, teto 120 min, alerta de atraso, lotes (E.1, E.2) | backend-dev + mobile-dev | Em revisão | API `a7a4ce7`, painéis `f8c8bc5`, app na Home/Loja/Sacola |
| T6-14 | Reverificação do Security da Onda 6 | security-engineer | Aceito | `onda-7-pos-dec-059.md`: G4 aprovado com ressalvas; sem Crítico/Alto |
| T6-15 | Reteste do QA: BUG-011, 012, 014 a 017 e SEC-166 no app | qa-engineer | Aceito (parcial) | Preliminar em `onda-7-reverificacao.md`; BUG-011 a 018 fechados; resto vai para T8-01 |

## Direção v3 no app (DEC-051/052)

| ID | Tarefa | Dono | Status |
|---|---|---|---|
| V3-01 | Base (tokens, fontes, ícones, kit, 12 objetos SVG, botão, selos, estados, movimento) | mobile-dev | Em revisão (`90e67d1`) |
| V3-02 | Home, Loja, Produto, Sacola | mobile-dev | Em revisão (`0d0acbf`, `225ec94`, `4c7fd23`) |
| V3-03 | Checkout, pagamento sem destaque ao PIX, acompanhamento, pedidos, trocas, avaliação, conta | mobile-dev | A fazer |
| V3-04 | Barra inferior do produto desalinhada (pendência conhecida) | mobile-dev | A fazer |
| V3-05 | Painéis web na linguagem v3 | mobile-dev | A fazer (só se sobrar capacidade) |
| V3-06 | Apresentações e protótipo v3 (PDFs, zip de demo) | product-designer | Entregue (`908e098`, `6ddaf7d`, `docs/entrega-demo`) |

## Onda 7 — tarefas

| ID | Tarefa | Dono | Status | Pronto quando |
|---|---|---|---|---|
| T7-01 | Seed completo (backlog §4: 4 cidades, 12+ lojas, pedidos em todos os estados, divergência de conciliação, credenciais demo) | backend-dev | Em andamento | Seeds por onda e de pedidos existem; validar com `docker compose` |
| T7-02 | Teste de carga (k6) e relatório | qa-engineer | Em revisão (script pronto; execução local indicativa; staging: fundador) | Executa `qa/plano-carga.md`; relatório em `docs/qa/` |
| T7-03 | Docs técnicas sem divergência (ADRs 011/012, modelo de dados, OpenAPI, DS v3) | tech-lead | A fazer | |
| T7-04 | Adendo do TL da Onda 1 (A-08) e revisão do TL das Ondas 6 e correções | tech-lead | A fazer | |

## Onda 8 — tarefas (fechamento)

| ID | Tarefa | Dono | Status | Depende de |
|---|---|---|---|---|
| T8-00 | Integrar contrato W/Y em app e web (F3, F4, F6, W.1 no `/excluir-conta`, M.6) e congelar o HEAD de teste | mobile-dev | Aceito | `0d902ab` (DEC-069); RC `f622bc9` (DEC-077) |
| T8-01 | Reteste completo do QA no HEAD congelado: suítes, BUG-010 e 019 a 025, SEC-166/176/180 no app; atualizar `qa/bugs/` | qa-engineer | Aceito | `g4-final.md` (`0d902ab`), `g4-rc.md` (RC), `g4-final-tip.md` (`036e791`: unit 335/335, e2e 873/874 com 1 flake BUG-029, web 684, app 439, Playwright 65+9). `qa/bugs/` atualizado até BUG-031 |
| T8-02 | Revisão funcional final | qa-engineer | Aceito | `qa/relatorios/revisao-funcional.md` (PO, 104/178 aceitas antes de B1 a B5, DEC-070); não refeita depois dos bloqueadores |
| T8-03 | Heurísticas de Nielsen (10, todas as telas v3) | product-designer | Aceito | `qa/relatorios/heuristica-nielsen.md` (6,5/10; H-01 corrigido); não repetido após correções |
| T8-04 | Usabilidade simulada, 4 tarefas (comprar, cadastrar loja, aprovar loja, pedir troca): toques, telas e palavras | qa-engineer + designer | Aceito | `qa/relatorios/usabilidade-4-tarefas.md` (`[HIPÓTESE]`, sem usuários reais) |
| T8-05 | Acessibilidade (rótulos, contraste, leitor de tela, fonte grande) e 3G simulado | qa-engineer | Em andamento | Só por código e heurística; aparelho real é do fundador |
| T8-06 | Capturas em `docs/telas/` (índice, uma por tela e estado: carregando, vazio, erro) | qa-engineer | Aceito | `docs/telas/README.md` (70 telas) e `qa/relatorios/revisao-visual-final.md`; V8.1 a V8.7 corrigidos (DEC-078) |
| T8-07 | Teste de carga k6: script pronto, execução em staging | fundador (execução), qa (análise) | Bloqueado | Staging, servidor; local indicativo em `g4-final.md` §8 |
| T8-08 | Correção de achados Crítico/Alto/Média viável e reteste | backend-dev + mobile-dev + QA | Aceito (salvo SEC-186) | Feitos e retestados: B1 a B5, A-01 a A-13, SEC-181 a 185, SEC-187, SEC-188, BUG-019, 026, 027, V8.x, Z5.m1. Aberto Baixa: SEC-186 (Z4.1, antes do piloto), SEC-189, BUG-029 a 031 |
| T8-09 | Parecer final do Security (SEC-180, 176, 178, 179, 129, dependências, segredos) | security-engineer | Aceito | `seguranca/revisoes/parecer-final-rc.md` com adendo final em `036e791`: G4 APROVADO; G5 com C1 a C9 e C10 reescrita; SEC-187/188 corrigidos; SEC-189 Baixa aberto |
| T8-10 | **G4 final**: parecer do QA | qa-engineer | Aceito | `qa/relatorios/g4-final-tip.md`: APROVADO COM RESSALVAS em `036e791`, sem veto; não é aprovação de G5. Fechamento formal: CEO |
| T8-11 | README e docs finais; guia de deploy e checklist das lojas com a v3 e a Onda 6; relatório final curto | tech-lead + PM | Em andamento | README, `deploy/guia-deploy.md` e `deploy/checklist-publicacao-lojas.md` existem; **relatório final curto não feito** (ação do time) |
| T8-12 | Decisão do G5 (checklist, pareceres, itens do fundador) | CEO | Bloqueado | G4 pronto; faltam itens 5 a 13 do `status.md`, jurídico e C7 no deploy real |
| T8-13 | Merge para `main` e tag `v1.0.0` | CEO | Bloqueado | Autorização do fundador (D-08); G4 |

Estado 2026-11-20: T8-00, 01, 02, 03, 04, 06, 08, 09, 10 aceitos; T8-05 e T8-11 em andamento (relatório final); T8-07, 12, 13 dependem do fundador. Ordem: T8-00 → T8-01 → (T8-02 a T8-06; máx. 3 agentes) → T8-08 → T8-09 → T8-10 → T8-11 → T8-12/T8-13. Congelar o HEAD antes do T8-01: o QA não pode testar alvo que muda (causa do preliminar reprovado).

Critério de saída: ver `plano-execucao.md` §3.

## Ressalvas carregadas

| Ressalva | Sev. | Destino | Status |
|---|---|---|---|
| SEC-129 (proxy/BFF obrigatórios em produção) | Média | T8-09; boot de produção testado (`production-boot`); Security confirma | Aberta |
| DT-021 (retenção), DT-031 (rotação BFF), DT-023 (vetor oficial do MP) | Dívida | Antes do G4/G5 | Aberta |
| BUG-010 (teto do sharp) | Média | T8-01 / T8-07 (precisa de carga) | Aberta |
| SEC-180 a 185, 176, 178, 179 | Média/Baixa | T8-09 | Fechados pelo Security no RC (`parecer-final-rc.md`) |
| SEC-187 (Média), SEC-188 | Média/Baixa | Corrigidos, provados pelo QA e confirmados pelo Security em `036e791` | Fechados |
| SEC-189, SEC-186 | Baixa | SEC-189: antes de `LEGAL_REVIEWED=true` (C10); SEC-186 (Z4.1): antes do piloto | Abertos |
| BUG-019, 026, 027 | Média/Baixa | T8-01 | Fechados pelo QA (`g4-final-tip.md`) |
| BUG-029, 030, 031, 028b | Baixa | Backlog | Abertos (teste/UX); BUG-031 antes de publicar os textos |
| BUG-020 a 025 | Baixa/Média | T8-01 | Fechados pelo QA em `0d902ab` |
| Playwright do login em 2 passos contra API real (SEC-115) | Teste | T8-01 | Coberto: 9 passam contra API real no tip (BUG-030 na 2ª execução) |
| O-1 (`correctEmail` grava e depois 429), O-2 (`resetTicket` no corpo) | Baixa | T6-09 | Aberta |
| Adendo do TL (A-08) | Média | T7-04 | Aberta |

Paralelismo: no máximo 3 agentes. Sequência: mobile-dev em T8-00 (e V3-03); o QA só inicia o T8-01 com o HEAD congelado.

Fora da 1.0: WB-161 (Won't) e Fase 2 (WB-300 a 334).

## v1.1 (R1 a R5): execução com agentes

Plano, ondas, estimativa e DoR/DoD: `plano-v1-1.md` (re-baseline e carga do fundador em §11; estimativa da R2 em §12). Escopo: WB-340 a 399 (61 histórias, `backlog.md` §10). Tudo roda local; o que depende de parecer fica atrás de flag desligada (DEC-102). Retomada: primeira tarefa não `Aceito` abaixo. Atualizado: 2026-11-23 (após DEC-140; HEAD de docs `2ebf3a0`). Cor da v1.1: **AMARELO na construção (R2.2); VERMELHO no caminho de deploy/G5.** Motivo do vermelho: o gatilho que o PM escreveu em 2026-11-22 disparou (a R1.3 começou e foi mergeada sem máquina com Docker; a R1.0 nunca foi executada) e o disco do ambiente caiu para **72 MB livres** (eram 683 MB), com a Fase A da R2 ainda sem commit. Construção em AMARELO: sem veto, sem Crítico/Alto aberto sem correção, histórias da R2 com DoR, mas a estimativa está +54% sobre o plano (§12). Muda para VERDE na construção quando a Fase A estiver commitada e o ADR-019 'Aceita'; vira VERMELHO também na construção se houver ENOSPC que impeça commit ou deadlock (`40P01`) no e2e da R2.

**Estado (2026-11-23):** R1.1, R1.2 e R1.3 estão **na `main`** (PR 2 `b480b0c`, PR 3 `f74f258`; CI verde nos jobs `checks` e `e2e-web`; DT-095 fechada; DEC-134, DEC-136). **R1.4 adiada** (DEC-138) e leva a WB-362b. **R2.1 revisada** (DEC-139: contrato 0.5.0, ADR-019, migrações 0064/0065). **R2.2 em construção:** backend-dev na Fase A (correções) e depois na Fase B (motor); mobile-dev só começa o admin de campanhas e a sacola depois da Fase A (DEC-139 (7)). Nada foi implantado e nada foi às lojas. Medido pelo QA no PR 3: e2e da API 130 arquivos / 1.200 casos, 2 de 3 execuções com 1 falha em `refund-queue` (BUG-049).

**Bugs e achados abertos (2026-11-23; fontes: `qa/bugs/`, `seguranca/threat-model-v1-1.md` §20).** Nenhum Crítico ou Alto aberto sem correção.

| ID | Sev. | Situação | Dono | Bloqueia |
|---|---|---|---|---|
| BUG-049 | Baixa (P1) | **Aberto.** `refund-queue` instável na suíte inteira (2 de 3 execuções vermelhas, isolado 4 de 4 verdes). A R2 mexe em estorno, `closeOrder` e webhook: corrigir antes de a Fase B tocar nesses caminhos (R-54) | backend-dev / QA | Confiança no CI da R2; não barrou o merge |
| BUG-050 | Baixa (P3) | **Aberto.** Lote do lojista com 201 itens: o diálogo não diz o teto de 200 (`BULK_TOO_LARGE`); a fake API do Playwright não reproduz o 422 | mobile-dev | Não |
| BUG-033 | Média | Corrigido; **aguarda reteste do QA** (V0-10) | mobile-dev / QA | Deploy |
| BUG-048 | Média | Corrigido (`ac4bf8d`, DEC-134); QA confere no reteste da R1 | backend-dev / QA | Não |
| BUG-034, BUG-035 | Baixa | Abertos, fora da R1 (R-40) | backend-dev | Não |
| BUG-036 a 047 | Crítica a Baixa | **Fechados** pelo QA (036 a 041 no `4d25e5f`; 042 a 047 no reteste 2, `5d09e97`); monitorar o `search` (BUG-047) | QA | n/a |
| SEC-224 | Alta | Corrigida **no desenho** (DEC-139 (2)); código e teste na Fase B | backend-dev | G4 da R2.2 (Q1) |
| SEC-225, SEC-226 | Média | Abertos: primeira compra (endereço sem complemento e aparelho das sessões; e-mail normalizado) | backend-dev | **Ligar a 1ª campanha de primeira compra em produção** (C-12) |
| SEC-227, SEC-228 | Média | Abertos: id da loja da rota (IDOR); no máximo 1 reserva viva por conta e aparelho, sem limite por IP (DEC-140 (2)) | backend-dev | G4 da R2.2 |
| SEC-229 a 233 | Baixa | Abertos: invariante bidirecional, tabelas protegidas, mapa LGPD, aceite do funcionário, cupom próprio | backend-dev / PO | Entram nas condições Q do G4 da R2.2; Baixa não bloqueia sozinha |
| DT-097/098/099, DT-100 a 107 | Dívida | Abertas (R1.3 e R2). **DT-102 (papel de banco dos painéis) antes da R3** (DEC-139 (5)) | tech-lead / backend-dev | R3 (DT-102) |

**Condições de deploy e de G5 da v1.1 (R1 e R2; não bloqueiam o merge; nenhuma delas é G4/G5 concedido). Atualizado em 2026-11-23:**

| # | Condição | Dono | Status |
|---|---|---|---|
| C-01 | CI verde (lint, typecheck, testes) no HEAD que for mergeado | CEO | **Cumprida nos PRs 2 e 3** (check-runs legíveis, DEC-134/136). Segue como regra de todo merge; R-49 reduzido |
| C-02 | **Pré-checagem da migração 0061** (`SELECT ... char_length(name) NOT BETWEEN 2 AND 80`, `guia-deploy.md` §16) em staging e produção; legado fora da regra fica `NOT VALID` e dá 500 no `UPDATE` até corrigir o nome e rodar `VALIDATE` | operador / fundador | Aberta |
| C-03 | **Migração 0062**: o `down/0062.sql` **APAGA os eventos de moderação órfãos**. Nunca rodar o `down` em produção sem backup e decisão registrada; janela fora do pico para 0059 e 0060. Ensaio da 0062/0063 e do down em PG 18 (DEC-136) | backend-dev / fundador | Aberta |
| C-04 | **SEC-200** (CGNAT): corrigir ou fundador aceitar em `decisoes.md` (DEC-115, R-38). A R2 não pode piorar: sem limite por IP na reserva do cupom (DEC-140 (2)); ver R-55 | backend-dev / fundador | Aberta |
| C-05 | **SEC-205** antes da 2ª réplica da API; DT-085 junto | backend-dev | Aberta (só com 2 réplicas) |
| C-06 | **Docker R1.0 e PostgreSQL 18**: base e2e 3x (superusuário e `TEST_DB_AS_APP=1`), `db-roles.e2e-spec.ts`, migrar sem superusuário, `docker compose config`, ensaio de restauração, PG 18. **Agora inclui 0064/0065 up e down e os e2e `r2-campaigns-schema` e `migrations-down`, nunca executados** (sem Redis/Docker/.env na sessão do TL). Provado só em PG 16 sem Docker (R-41, R-47, R-53, D-16) | fundador / backend-dev | Aberta (R1.1 a R1.3 já mergeadas sem ela) |
| C-07 | **Aparelho real:** roteiro da R1.2 (`qa/relatorios/...` §12.11: admin no navegador incl. SEC-220, Android de entrada, iPhone/Safari) **mais o roteiro de celular do §9 do relatório da R1.3** | fundador (D-04, D-14) | Aberta |
| C-08 | SEC-210 (resto), SEC-211, SEC-216, **SEC-217** (retenção de `product_bulk_batches`) e J27 antes do G5 (DEC-125, DEC-127, DEC-130, DEC-136) | backend-dev / Security / fundador | Abertas |
| C-09 | Flags `false` em produção: `coleta_eventos`, `medicao_padrao_ligada`, `admin_edita_catalogo_sem_pedido` e as 3 da R2 (`campanha_frete_gratis`, `campanha_parte_da_loja`, `selo_de_por`; DEC-137); PO atualiza WB-372 C4 (DEC-131) e confirma WB-379 | PO | Aberta |
| C-10 | Playwright do lojista/admin no CI (DT-095) | tech-lead / mobile-dev | **Fechada** (job `e2e-web` rodou no GitHub, DEC-136) |
| C-11 | **`e2e-web` (e `checks`) como status obrigatório no `main`** (configuração do GitHub, ~5 min) | fundador | Aberta (pedido, DEC-135 (4)) |
| C-12 | **SEC-225 e SEC-226 corrigidos antes de ligar a primeira campanha de primeira compra em produção** (DEC-139 (3)) | backend-dev / Security | Aberta |
| C-13 | **DT-102** (papel de banco dedicado para leitura de painel) antes da R3 (DEC-139 (5)) | backend-dev / TL | Aberta |
| C-14 | **F2** (orçamento mensal de cupom da Webag; sem resposta fica R$ 0) e **F4** (cotar o custo do motoboy por faixa; sem resposta o seed é provisório e a tela avisa) para ligar qualquer custo da Webag | fundador | Aberta (defaults valem para construir) |
| C-15 | **J22** (frete grátis), **J23** (de/por e cupom próprio da loja como "desconto falso", CDC arts. 7º e 37) e **J27** (parte da loja) só para ligar cada flag (DEC-137, DEC-140); ver R-56 | fundador / advogado | Aberta |
| C-16 | Condições Q1 a Q19 do Security (`threat-model-v1-1.md` §20) viram aceite do G4 da R2.2; QA confere (backlog §10.8.1) | backend-dev / QA / Security | Aberta |
| C-17 | DT-013 (actions por SHA) e alerta de admin agindo em muitas lojas antes do G5 (DEC-136) | tech-lead / backend-dev | Aberta |

| ID | Tarefa | Dono | Status | Depende de / pronto quando |
|---|---|---|---|---|
| V0-01 | Liberar disco (I-05): **72 MB livres de 252 GB em 2026-11-23** (eram 719 MB e 683 MB em 2026-11-22: piora; gatilho de 1 GB já disparado) | CEO / fundador | Bloqueado | Sem isso commit e `pnpm` falham; bloqueia o início da R1 |
| V0-02 | Commitar o desempenho da API e BUG-029, 030, SEC-186, 189, 195 | backend-dev | Aceito | Commitado e mergeado no `main` (PR 1, `d0a25b1`, DEC-117). BUG-030 segue ABERTO como teste não repetível (Baixa) |
| V0-03 | Revisão de código do desempenho do backend | tech-lead | Aceito | APROVADO COM RESSALVAS: `arquitetura/reviews/desempenho-api-2026-11-22.md` |
| V0-04 | Revisão diferencial de segurança do mesmo conjunto | security-engineer | Aceito | Veto da DEC-105 levantado (DEC-115): `seguranca/revisoes/desempenho-api-2026-11-22.md`; SEC-199, 201, 202, 203, 204 corrigidos |
| V0-05 | BUG-031 e BUG-032 (`alerts.spec.tsx` com data fixa) | mobile-dev | Em revisão | CORRIGIDOS em 2026-11-22; faltam o reteste do QA (V0-09) |
| V0-06 | Pendências de DoR do PO (WB-344 C4, WB-060 C1, SEC-194, perguntas do designer) | product-owner | A fazer | `plano-v1-1.md` §4 |
| V0-07 | Telas R3 e R4 (rota, mapa, OK da loja, app do motoboy, rastreio) | product-designer | Em andamento | Uma onda à frente dos devs |
| V0-08 | ADR do mapa/rota (spike L5, extrato Protomaps) e ADR do app courier | tech-lead | A fazer | G2 de R3 e R4 |
| V0-09 | Base verde: e2e 3x, k6, regressão | qa-engineer | Aceito (com ressalvas) | `qa/performance/api-2026-11-22.md`: e2e 3x verde, 912 testes, 609 de 609 URLs idênticas, 1.000 usuários 0% de erro. Falta reteste de BUG-031/032 e a regressão do G4 v1.0 completa `[a confirmar com o QA]` |
| V0-10 | BUG-033: `staleTime` de até 5 s em loja, produto e vitrine da loja no app (DEC-117); busca segue 30 s | mobile-dev | Em andamento | Teste que prova a revalidação; QA retesta |
| V0-11 | Contrato OpenAPI da R1 e estimativas (`estimativas-v1-1-r1.md`, três pontos, com premissas) | backend-dev | Aceito | G2 R1 aprovado (DEC-123; TL aprovado com ressalvas R1 a R9; Security conferiu). Próximo item do caminho crítico: R1.0 |
| V0-12 | DT-085 (refresh OAuth fora da transação), DT-086, SEC-205 (antes da 2ª réplica), BUG-034, BUG-035 | backend-dev / tech-lead | A fazer | DT-085 e SEC-204 entram na onda (DEC-115); SEC-205 só com 2 ou mais réplicas; BUG-034/035 Baixa, próxima sprint |
| V0-13 | Validar em staging: PostgreSQL 18, `docker compose config`, disco real, 2 réplicas `[HIPÓTESE]` | backend-dev / QA / fundador | A fazer | Condição de deploy da DEC-117; precisa de servidor (D-03, D-10) |
| V0-14 | **DT-095**: Playwright do lojista e do admin no CI (lacuna que deixou passar BUG-041, 043 e 046). **PERT 1,1 UT** (O 0,5 / M 1,0 / P 2,0; premissas em `arquitetura/divida-tecnica.md`) | mobile-dev + tech-lead (CI) | Aceito (job `e2e-web` rodou no GitHub, DEC-136) | Antes do G4 da R1 (C-10); entra no início da R1.3; não bloqueia o merge |
| R1.0 | Sessão com Docker: base e2e verde 3x (superusuário e `TEST_DB_AS_APP=1`), `db-roles.e2e-spec.ts`, migrar sem superusuário, `db:seed` como `webag_app`, `compose config`, ensaio da restauração 8.4. **0,3 UT** | backend-dev + SEC (valida D-06) | Bloqueado | D-16 (máquina com Docker) e I-05 (disco). Nada da R1.1 é "pronto" antes. 2026-11-23: R1.1 a R1.3 foram mergeadas sem ela; inclui também 0064/0065 up/down e os e2e de schema da R2 (+0,2 UT). Atenção: o QA provou 3x em PG16 sem Docker; isso **não** fecha a R1.0 (C-06) |
| R1.1-a | Remover `editAdminStore` e `editAdminStoreSettings` (1º PR da R1.1, DEC-122) + **WB-355** permissões (4 chaves, matriz 5 perfis). **0,5 + 0,2 UT** | backend-dev | Aceito: mergeado (PR 2, `b480b0c`, DEC-134) | Construído; reteste 2 e CI verdes; falta a R1.0 com Docker (C-06). PISO |
| R1.1-b | **WB-352** "Ver como" (DEC-119/120/121; VA-01..26, SEC-209 corrigida antes do merge). **1,5 piso a 2,0 UT** (era 1,08) | backend-dev (+ mobile-dev: tipos `...ViewAs`) | Aceito: mergeado (PR 2, `b480b0c`, DEC-134) | Construído (API e BFF/web); Security sem Crítico/Alto (DEC-127, DEC-130); SEC-206 só fecha com VA no CI com Docker. PISO |
| R1.1-c | **D-06** (papéis `webag_migrator`/`webag_app`, `app-grants.ts`, boot recusa superusuário, DB-01..05). **0,8 a 1,0 UT** (~0,4 já gasta) | backend-dev + SEC | Aceito: mergeado (PR 2, `b480b0c`, DEC-134) | Construído; `REQUIRE_DB_ROLES=1` verde em PG16; **prova com Docker pendente** (C-06). PISO |
| R1.1-d | WB-350 ficha 360 (0,5), WB-351 admin edita loja (0,8), GEN (0,3), I4 5 escritas (0,25), migrações 0058 a 0060 (0,4). **~2,3 UT**; R1.1 total **~6 UT** | backend-dev + mobile-dev (web admin) | Aceito: mergeado (PR 2, `b480b0c`, DEC-134) | Construído; BUG-036 a 041 fechados; GET de configuração do admin e SEC-221 (DEC-131) |
| R1.2 | Cadastro rápido: WB-370 (+I11) 1,0, 371 0,6, 372 0,3, 374 0,2, 375 0,5, 379 0,4, migrações 0061 a 0063. **~3,4 UT**; web/app do mobile-dev **sem estimativa (R-46)** | backend-dev + mobile-dev | Aceito: mergeado (PR 2, `b480b0c`, DEC-134) | Construído (DEC-129, DEC-132); cortes da DEC-126 aplicados (planilha, "juntar" além do texto, "Outro preço", "Duplicar variação"); **meta de 60 s e acerto do leitor seguem `[HIPÓTESE]`** (D-14, R-36). PISO |
| R1.3 | D18 0,3 (abre), WB-377 1,0 (+B2), WB-353 2,0, WB-354 ~0,3, WB-376 1,1, I4 bulk 0,15, migração 0064; **entram da R1.1/R1.2:** `bulkAdminStoreProducts` e BK-08 (DEC-127), reajuste e desfazer na tabela, `adjustVariantStock` devolve a versão (DEC-132), aviso ao lojista da WB-352 C15 (DEC-121), API pública de `orders`/`catalog` (DT-088, DEC-125). **~5,5 a 6 UT + ~0,5 a 1,0 dos itens que entraram** `[HIPÓTESE]` | backend-dev + mobile-dev | **Aceito: mergeada** (PR 3, `f74f258`, DEC-136; TL e QA APROVADO COM RESSALVAS, Security sem Crítico/Alto, CI verde nos 2 jobs; UT gastas **não medidas**) | Ficaram fora (DEC-135): I2, WB-353 restante, WB-354, WB-376 xlsx. Era: começa só depois do merge da R1.1/R1.2; D18 depende de `products.version`; BK-01..08; exigência de `Idempotency-Key` liga junto com o web (R5) |
| R1.4 | Coleta em staging: 360, 361, 363, 369, nginx/log (R7), migração 0065. **~2,8 UT** | backend-dev (+ mobile-dev opt-out) | **Adiada** (DEC-138) | Fora da R2; volta antes da R5. Inclui WB-361 C11 e WB-363 C10 (`checkout_started`, `profile_only_sessions`) e a **WB-362b**. Já gastou o corte nº 5 da ordem da R1 (plano §10.3). **A migração 0065 prevista aqui já é da R2 (0064/0065): a coleta será renumerada** |
| R1.5 | Fecho da R1: revisão final TL, parecer Security (TM §15.7), QA regressão, G4 local, aceite do PO | TL, SEC, QA, PO | A fazer (sem R1.4; proposta: unir ao RC da R2.4 para o fundador testar uma vez, plano §11) | SEC-206 e SEC-208 "Corrigido" |
| R1-QA | **QA final R1.1/R1.2:** reteste 2 dos BUG-042 a 047 no HEAD final; parecer vira APROVADO COM RESSALVAS com BUG-042 corrigido (DEC-133); depois merge com API e web juntas | qa-engineer | Aceito (reteste 2 em `5d09e97`: BUG-042 a 047 fechados; merge do PR 2, DEC-134) | Pareceres TL e Security já dados (DEC-125, DEC-127, DEC-130) |
| R1-TOT | **Reestimativa R1 (2026-11-22):** backend 16,5 a 19 UT (piso 15,85), total ~40 a 44 (plano 31,7), lacuna +8 a +12. Corte: CSV/restaurar WB-354, PUT de modelo, xlsx servidor, massa do admin, R1.4 (~4,1 UT). Piso: 352, 355, D-06, R1.2. Conta em `plano-v1-1.md` §10 | PM | Decidida (DEC-133 a 135); R1.1+R1.2 gastaram ~9,9 UT (faixa 8,4 a 11,4); a R2 está em `plano-v1-1.md` §12 | Ver pedidos do CEO no status |
| R2.1 | Contrato OpenAPI 0.5.0 (37 operações), ADR-019, migrações 0064/0065, DT-100 a 107. ~3 UT gastas `[HIPÓTESE]` | backend-dev | **Revisada** (DEC-139): TL e Security APROVADO COM RESSALVAS; contrato e migrações podem ir ao `main`; ADR-019 só vira "Aceita" depois de B1 e B2 | `arquitetura/reviews/r2-1-contrato-2026-11-23.md`, TM §20 |
| R2.2-A | **Fase A:** B1 (ordem global de travas), B2 (posse de `coupons` e `coupon_redemptions` em `campaigns`), R1 a R13, SEC-224 a 233 no contrato e na migração 0066. **1,0 / 1,5 / 2,2 UT** (PERT 1,53) | backend-dev | Entregue (DEC-145); no `main` pelo PR #4 com flags desligadas (DEC-150, DEC-172) | Mobile-dev não começa admin de campanhas nem sacola antes (DEC-139 (7)) |
| R2.2-B | **Fase B (motor):** WB-340 (2,05), 341 (2,58), 342 (3,3), 349 (0,83); depois 344a (2,1), 347 (1,03), k6 do `createOrder` e testes de deadlock (0,62). **~12,5 UT** | backend-dev | Motor entregue em parte (WB-340, 342, 344, 349, parte da 341; DEC-145); restante pausado com a R2.3 | ADR-019 "Aceita"; BUG-049 corrigido antes de tocar estorno; SEC-225/226 antes de ligar 1ª compra |
| R2.2-M | Mobile: BASE e admin de campanhas (340, 349). **~3,6 UT** | mobile-dev | Pausado (DEC-147) | Contrato revisado e estável |
| R2.3 | Backend **~13,2 UT:** 343, 344b, 345, 346, 348, 356, 357, 362a, 367, 373. Mobile **~13,7 UT:** sacola e checkout do cliente (341/347), relatório 345, adesão e cupom do lojista (343/346), selo (348), Suspeitos (344b), painéis (356/357), 362a, porta falsa (367), código de barras (373) | backend-dev + mobile-dev | Pausado (DEC-147) | R2.2-B (motor) e contrato dos painéis; 5 entrevistas da porta falsa (fundador) |
| R2.4 | G4 local da R2: QA 3,6 + TL e Security 4,1; PO aceita | QA, TL, SEC, PO | Pausado (DEC-147) | Condições Q1 a Q19 (C-16); 3 execuções do e2e (BUG-049) |
| R2-EST | **Estimativa da R2 (2026-11-23):** 52,3 UT restantes (O 36,9 / M 50,8 / P 73,4; ±6,1), R2 inteira ~56,8 contra 37,0 do plano (+54%); total do projeto ~198 (era ~178); buffer 30 UT. Cortes da R2: 373, 348, 346 (6,2 UT) e 357 parcial (~2) | PM | **Decisão do CEO** | `plano-v1-1.md` §12 |
| R3.1 a R3.4 | R3: estados da entrega, OK da loja, rota, mapa, notificações, construtor | idem | Pausado (DEC-147) | V0-08, SEC-196; 24,7 UT |
| R4.0 | **SEC-193 e SEC-198** (bloqueantes da R4) | backend-dev + SEC | Pausado (DEC-147) | R3.2 (391) |
| R4.1 a R4.3 | R4: app do motoboy (`apps/courier`) e rastreio, G4 local | idem | Pausado (DEC-147) | R4.0, ADR courier; Android real para fechar sem ressalva; 41,3 UT |
| R5.1, R5.2 | R5: Análises pagas e IA `fake` | idem | Pausado (DEC-147) | **R1.4 (adiada) antes dela**, mais a R2; 12,3 UT |
| VF-01 | Onda Final: congelar HEAD, reteste total, capturas, notas, relatório visual (`plano-v1-1.md` §7) | QA, designer, PM | A fazer | G4 local da última release; 12,3 UT |

Flags desligadas em produção até parecer: `campanha_frete_gratis` (J22), `campanha_parte_da_loja` (J27), `selo_de_por` (J23) (DEC-137; antes `campanhas_cupom`), `coleta_eventos` e `modulo_analises` (J24), `app_motoboy`, `rastreio_ao_vivo`, `saida_automatica` (J8, J26), `ia_visao_real` (J25, F8), `web_push_lojista`, `ean_base_externa`.

## Métricas de fluxo e ações de melhoria (sessão de 2026-11-22 a 2026-11-23)

Fonte: `git log` (horário do commit, não do início do trabalho), `decisoes.md`, relatórios do QA. Diagnóstico do processo, não comparação entre agentes.

1. **Lead time:** R1.3 do contrato (`942c512`, 19:50) ao registro do merge (DEC-136, 23:34) = 3 h 44; o parecer do QA ocupou 2 h 23 (64%) depois das correções (20:55 a 23:18), contra 11 min para TL e Security em paralelo (20:31 a 20:43). R2.1: contrato (00:25) a pareceres de TL e Security (00:49 a 00:52) = 27 min.
2. **Retrabalho (devoluções por rodada):** R1.1/R1.2: o QA reprovou 2 vezes e aprovou na 3ª rodada (BUG-036 a 047; 1 Crítica, 041, e 1 Alta, 042, achadas só no QA); Security devolveu SEC-209 antes do merge. R1.3: 0 reprovações de QA ou TL, 1 achado do Security (SEC-223) corrigido e retestado no mesmo dia, 0 Crítica/Alta. R2.1: 0 reprovações, 2 bloqueios de desenho do TL (B1, B2) e SEC-224 (Alta) achados antes de qualquer linha do motor.
3. **UT:** R1.1+R1.2 ~9,9 UT (faixa 8,4 a 11,4, DEC-135), perto do gatilho de 9,4; R1.3 e R2.1 **indisponível** (só ~3 UT da R2.1 por estimativa do backend-dev). Sem UT medida por onda, a calibração do plano segue `[HIPÓTESE]`.
4. **Bloqueio e idade:** a R1.0 (Docker) é o item mais velho: bloqueada desde 2026-11-22 e já ultrapassada por 3 entregas; disco livre 719 MB -> 683 MB -> **72 MB** em 1 dia. BUG-033 espera reteste do QA desde 2026-11-22.
5. **Fluxo e CI:** 189 commits desde 2026-11-21 (178 em 2026-11-22) para 3 marcos (merge da R1.1/R1.2, merge da R1.3, R2.1 revisada) em ~10 h de relógio; o CI achou 1 defeito real do app que o QA não viu (chave da lista do Início) e a suíte e2e falhou em 2 de 3 execuções por BUG-049.

| Ação | Dono | Prazo | Métrica de sucesso | Como saberemos |
|---|---|---|---|---|
| **A-15** Todo briefing lista os caminhos que o agente pode tocar e `git add` só neles (nunca `-a`); um agente por diretório. Worktree separado por agente só depois de liberar disco (cada um duplica `node_modules`, 1,8 GB) | CEO | 2026-11-24 | 0 troca de branch e 0 arquivo alheio em commit nas 2 próximas rodadas | PM confere `git log --stat` e `git status` no início de cada rodada |
| **A-16** QA escreve os casos de concorrência e de oráculo da R2 (deadlock com barreira, 20 conexões, 26 métricas) enquanto o backend constrói, e o parecer cobre só o delta desde o último | QA + PM | 2026-12-01 | Parecer em até 1 h 30 por onda (R1.3: 2 h 23) | Horário dos commits de correção e do parecer |
| **A-17** Uma janela única do fundador (disco, `e2e-web` obrigatório, Docker/R1.0, aparelho + 60 s) pedida hoje, com agenda confirmada | CEO, com o fundador | Agendar até 2026-11-27; executar até 2026-12-02 | Disco com 5 GB ou mais livres e R1.0 executada | `df -h` e relatório da R1.0 |

## RAID

Escala: Probabilidade/Impacto = Alta, Média, Baixa. Datas no formato AAAA-MM-DD.

| ID | Tipo | Descrição | Prob. | Impacto | Dono | Ação | Status |
|---|---|---|---|---|---|---|---|
| R-01 | Risco | Split do Mercado Pago exige conta e KYC aprovado do lojista (OAuth); lojistas pequenos podem ser barrados ou desistir. Recebimento centralizado pode ser atividade regulada (backlog §7.2) | Alta | Alta | tech-lead (ADR) / CEO | WB-155: ADR antes de 1B fechar; implementar atrás de `PaymentProvider`; fluxo de lojista sem KYC aprovado fica "pendente de conta" e não vende; levar parecer jurídico como pendência ao fundador | Aberto (2026-11-18) |
| R-02 | Risco | 109 Must em 134 histórias; escopo grande para capacidade de agentes e limites de uso | Alta | Alta | PM / CEO | Ondas pequenas, Should/Could por último, corte só pela ordem do backlog §5, nunca LGPD, pagamento, arrependimento, auditoria, denúncia | Aberto (2026-11-18) |
| R-03 | Risco | Rede bloqueada para documentação externa (MP, Apple, Google, HIG, Material, WCAG): integrações e regras de loja baseadas em conhecimento prévio podem estar desatualizadas | Alta | Média | backend-dev / security-engineer | Marcar `[HIPÓTESE]`; isolar MP no adaptador; testes de contrato com mocks; listar itens a conferir contra a doc oficial em `docs/gestao/pendencias-v1.md` antes do G5 | Aberto (2026-11-18) |
| R-04 | Risco (materializado) | Limites de uso de 5 h dos agentes: 4 ocorrências em 2026-11-18 (06:50, 11:50, 16:50 e 18:10 UTC), novas em 2026-11-19 (checkpoints `d4145d9`, `6739d33`) e 1 reinício de container; o trabalho commitado sobreviveu, o não commitado virou `chore: checkpoint` | Alta | Alta | PM / CEO | Marcos pequenos (uma tarefa Tnn por vez, 1 a 3 histórias); commit e push por marco; `wip:` no branch; tarefa em curso termina antes de parar; board como ponto de retomada; no retorno, retomar a primeira tarefa não Aceita; checkpoints só como rede de segurança, nunca como entrega | Aberto, mitigado por processo (2026-11-18) |
| R-05 | Risco | Container reinicia a qualquer momento e perde trabalho não enviado | Alta | Média | Todos os agentes / PM | Protocolo anti-reinício do plano §1: push imediato, `wip:` no remoto, migrações e seed idempotentes, retomada pelo board | Mitigado por processo (2026-11-18) |
| R-06 | Risco | Sem aparelho real: não há como validar push (FCM/APNs), câmera/upload, teclado, haptics, desempenho em 3G e celular fraco; fontes do design marcadas [M]/[S] | Alta | Média | qa-engineer / product-designer | Validar em Expo Web, emulação e testes automatizados; classificar o que só roda em aparelho; lista de verificação manual no checklist das lojas; pendência explícita ao fundador antes do G4/G5 | Aberto (2026-11-18) |
| R-07 | Risco | Colisão de arquivos entre agentes paralelos (lockfile, `shared`, `apps/web` com dois perfis) | Média | Média | PM / tech-lead | Fronteiras do plano §2; mudança de contrato publicada antes do consumidor; commits de dependência isolados | Aberto (2026-11-18) |
| R-08 | Risco | Aprovação das lojas (Apple/Google) pode recusar o app ou demorar; exige conteúdo de usuário moderado e exclusão de conta | Média | Alta | CEO / fundador | WB-038/124 e 213/214 antes do G5; checklist das lojas na Onda 8; tempo de revisão não verificado [HIPÓTESE] | Aberto (2026-11-18) |
| R-09 | Risco | Textos legais (termos, privacidade, troca) e encarregado de dados sem revisão jurídica | Média | Alta | CEO / fundador | Minuta do PO; revisão do fundador/jurídico antes do G5; registrar como pendência no relatório final | Aberto (2026-11-18) |
| R-10 | Risco | Teste de usabilidade sem usuários reais (meta "comprar em menos de 2 min") | Alta | Média | qa-engineer / product-designer | Roteiro com contagem de toques, telas e palavras como proxy; marcar `[HIPÓTESE]`; validação real no piloto | Aberto (2026-11-18) |
| R-11 | Risco | Tempo real, estoque e pagamento têm condições de corrida (pedido duplicado, estoque negativo, PIX tardio) | Média | Alta | backend-dev / tech-lead | Idempotência, transações e testes de concorrência na Onda 4; WB-158 e 157 | Aberto (2026-11-18) |
| R-12 | Risco | Teste de carga em ambiente local não representa produção | Média | Baixa | qa-engineer | Relatório informa o ambiente e os limites; recomendação de dimensionamento como estimativa | Aberto (2026-11-18) |
| R-13 | Risco | SEC-129: sem `WEB_TRUSTED_PROXY_HOPS`/`WEB_CLIENT_IP_HEADER` e `BFF_SHARED_SECRET` em produção, todos os usuários do painel compartilham o IP do BFF; um atacante tranca o login de lojistas (espera por conta+IP) e derruba o cadastro de lojas | Média | Média | backend-dev / mobile-dev / tech-lead | Onda 8: tornar obrigatório (boot recusa) e documentar no guia de deploy; bloqueia G4 | Aberto (2026-11-18) |
| R-14 | Risco | Seed e `docker compose` nunca executados com Docker (sandbox sem Docker, DEC-026): falha só aparece no ambiente do fundador | Média | Média | qa-engineer / backend-dev | Validar em CI com serviços; registrar em `pendencias-v1.md` o que só roda fora do sandbox | Aberto (2026-11-18) |
| R-15 | Risco (materializado) | Sem fotos reais e sem ilustrador: a v3 usa 12 objetos SVG; não atinge o nível 3D do iFood (DEC-051); lojas com foto gerada parecem app vazio | Alta | Média | Fundador / product-designer | Fundador contrata ilustrador e lojistas enviam fotos reais; até lá, kit SVG; não prometer o nível iFood | Aberto (2026-11-19) |
| R-16 | Risco | Mercado Pago sandbox sem credencial: PIX, cartão, split e webhook nunca rodaram contra o MP real; só provedor simulado e testes de contrato (DT-023) | Alta | Alta | Fundador / backend-dev | Fundador entrega credenciais de sandbox; teste real antes do G4; split e KYC (R-01) só no piloto | Aberto (2026-11-19) |
| R-17 | Risco | Merge para `main` e tag `v1.0.0` exigem autorização do fundador; todo o trabalho está só no branch `claude/admiring-lamport-62tq1a` | Média | Alta | CEO / Fundador | Pedir autorização com o parecer G4; se houver perda do branch, perde-se a entrega | Aberto (2026-11-19) |
| R-18 | Risco | Entrega em até 2 h (DEC-053) obriga a operação manual de despacho: sem alguém na fila de Logística no horário, o alerta de atraso dispara em todos os pedidos e a promessa quebra | Alta | Alta | Fundador / PM | Definir quem despacha e o horário (`logistica_horario`); começar com poucas lojas e raio pequeno; teto 120 min é parâmetro | Aberto (2026-11-19) |
| R-19 | Risco (encerrado) | Verificação atrasada: correções entram sem reteste | Baixa | Baixa | PM / QA / Security | QA retestou `0d902ab`, RC e `036e791`; Security confirmou `036e791`. Código congelado (DEC-083) | Fechado (2026-11-20) |
| R-20 | Risco | Motoboys sem parecer jurídico (vínculo, Lei 12.009, seguro): operar a entrega da Webag antes é risco legal | Média | Alta | Fundador | Parecer (J8) antes de contratar ou pagar qualquer motoboy | Aberto (2026-11-19) |
| R-21 | Risco | Direção v3 só cobre Home, Loja, Produto e Sacola; checkout, pedidos e conta ficam em v2: app inconsistente se o G4 chegar antes | Média | Média | mobile-dev / PM | V3-03 antes de T8-02 e T8-06; se faltar tempo, cortar painéis v3 (V3-05) primeiro | Aberto (2026-11-19) |
| R-22 | Risco (reduzido) | CI estável: e2e foi instável (BUG-019/024); no tip o QA mediu 873/874 em 1 execução (1 flake de fixture, BUG-029); 3 execuções seguidas só no RC, auto-relato do backend; GitHub Actions nunca rodou de verdade | Baixa | Média | QA / backend-dev | Corrigir BUG-029; rodar o CI real quando o repositório tiver o Actions ligado | Aberto, reduzido (2026-11-20) |
| R-23 | Risco (encerrado) | Alvo móvel | Baixa | Baixa | PM | Congelado em `036e791` (DEC-083); só correção de bug achado por QA/Security | Fechado (2026-11-20) |
| R-24 | Risco | Login e envio de código sem WAF/CAPTCHA: SEC-180 mitigado no código, abuso distribuído segue possível | Média | Média | Fundador / Security | Decisão do fundador (status item 12); `privacy:cancel-deletion` e alerta já existem | Aberto (2026-11-19) |
| R-25 | Risco | Aparelho real, MP sandbox e carga em staging só o fundador faz; sem eles G4 fica "com ressalvas" e o G5 não é recomendável | Alta | Alta | Fundador | Pedir no parecer G4; agrupar os 3 numa única sessão do fundador | Aberto (2026-11-19) |
| I-04 | Problema | Arquivos `qa/bugs/BUG-0xx.md` podem mostrar ABERTO para itens fechados | — | Baixa | qa-engineer | QA atualizou BUG-026 a 031 no tip; conferir BUG-019 a 025 | A verificar (2026-11-20) |
| I-02 | Problema | O-1: `correctEmail` responde 429 após gravar o e-mail novo | — | Baixa | backend-dev | Checar o limite antes de gravar (Onda 3A) | Aberto (2026-11-18) |
| I-03 | Problema | Parecer escrito do tech-lead que reverifica B1 e I1-I8 não está no repositório | — | Média | tech-lead | A-08: adendo em `review-onda1-api.md` | Aberto (2026-11-18) |
| I-01 | Problema | CLAUDE.md §1/§2 desatualizado: cita Cajamar (brief e DEC-009 trazem Campo Limpo Paulista) e app para lojista (é painel web, DEC-005) | — | Baixa | CEO | Atualizar CLAUDE.md; até lá vale o brief | Aberto (2026-11-18) |
| A-01 | Ação | Publicar threat models de auth e pagamento antes de T0-06 e da Onda 1B | — | Alta | security-engineer | Concluído; veto da Onda 1 retirado | Fechada (2026-11-18) |
| A-02 | Ação | Contrato de Pedido/Carrinho | — | Alta | backend-dev | Entregue na Onda 3/4 | Fechada (2026-11-19) |
| A-03 | Ação | Fechar SEC-121 (app), 122, 123, 126 | — | Baixa | mobile-dev | Conferir na reverificação do Security (T6-14); estado não verificado | A verificar |
| A-04 | Ação | Revisão do Security e do TL das sub-ondas 2A e 2B | — | Alta | security-engineer / tech-lead | Feita (DEC-030, `review-onda2-api.md`) | Fechada (2026-11-19) |
| A-05 | Ação | Specs de tela das Ondas 3A e 3B (T2-12) | — | Alta | product-designer | Uma onda à frente do mobile-dev | A fazer |
| A-06 | Ação | Endurecimento pré-4A (DT-004, DT-015, DT-022, DT-023) | — | Média | backend-dev / tech-lead | Checkout já existe; reavaliar na T8-03 | A verificar |
| A-07 | Ação | Atualizar CLAUDE.md/Resumo: status do `docs/status.md` ainda mostra a Onda 1 com veto | — | Baixa | CEO | Refletir DEC-029 fechada | A fazer |
| A-08 | Ação | Adendo do TL: reverificação do B1 e confirmação de I1-I8 (incl. I7 parte 2) | — | Média | tech-lead | Ver I-03 | A fazer |
| D-01 | Dependência | Credenciais Mercado Pago do fundador (sandbox e produção) | — | Alta | Fundador | Pendência para o relatório final; dev usa simulado | Aberto |
| D-02 | Dependência | Contas Apple Developer e Google Play Console | — | Alta | Fundador | Necessárias só no G5 | Aberto |
| D-03 | Dependência | Domínio, servidor e e-mail transacional reais | — | Média | Fundador | Guia de deploy na Onda 8 | Aberto |
| D-04 | Dependência | Validar em aparelho real (push, desempenho) antes de publicar | — | Alta | Fundador | Lista no checklist das lojas | Aberto |
| D-05 | Dependência | Credenciais FCM/APNs e EAS | — | Média | Fundador | Push real e builds | Aberto |
| D-06 | Dependência | Textos jurídicos (`produto/legal/`, proposta DEC-080), parecer de motoboys, arrependimento, NFS-e, ECA Digital (J17), encarregado (J18) | — | Alta | Fundador / jurídico | `decisoes.md` J1 a J21 | Aberto (2026-11-20) |
| D-07 | Dependência | Ilustrador, fotos reais, WhatsApp de suporte, cotação de motoboys | — | Média | Fundador | Ver R-15 | Aberto |
| D-08 | Dependência | Autorização do merge para `main` e da tag v1.0.0 | — | Alta | Fundador | Ver R-17 | Aberto |
| D-09 | Dependência | Razão social, CNPJ, endereço, encarregado, WhatsApp de suporte, horário real da logística (HIP-E08), WAF/CAPTCHA, Sentry, geocodificador (opcional) | — | Média | Fundador | `status.md` itens 8, 9, 13 a 17 | Aberto (2026-11-19) |
| D-10 | Dependência | Execução do k6 em staging e do roteiro em aparelho real | — | Alta | Fundador | T8-07, R-25 | Aberto (2026-11-19) |
| R-26 | Risco (encerrado) | G4 do QA valia só para `0d902ab` | Baixa | Baixa | QA / CEO | `g4-rc.md` e `g4-final-tip.md` existem; G4 APROVADO COM RESSALVAS em `036e791`; falta o CEO registrar o fechamento | Fechado (2026-11-20) |
| R-27 | Risco | Textos legais são proposta (DEC-080/082): sem aprovação do jurídico (J1 a J21, ECA Digital J17) o G5 e o piloto com lojistas não têm base contratual; J17 pode exigir mudança de produto; SEC-187 (C10) exige texto com fatos escritos antes de `LEGAL_REVIEWED=true` | Média | Alta | Fundador / PO | Levar J1 a J21 ao advogado já; nenhuma mudança no app antes do parecer (DEC-081) | Aberto (2026-11-20) |
| R-28 | Risco | Relatório final curto (brief §8 item 7) não feito: DoD do brief incompleto na entrega | Média | Média | tech-lead / PM | T8-11; ver `checklist-dod.md` | Aberto (2026-11-20) |
| A-09 | Ação | Reverificar SEC-187, SEC-188 e commits pós-RC; QA: reteste do RC e do tip | — | Alta | security-engineer / qa-engineer | Feito: `parecer-final-rc.md` (adendo em `036e791`) e `g4-final-tip.md` | Fechada (2026-11-20) |
| A-10 | Ação | Fechar SEC-186 (Z4.1), SEC-189, BUG-031 e o relatório final | — | Média | backend-dev / mobile-dev / tech-lead | Z5.m1 feito. Relatório final antes da entrega; SEC-186 antes do piloto; SEC-189 antes de `LEGAL_REVIEWED=true` | A fazer (2026-11-20) |
| I-05 | Problema | **Disco do ambiente a 100%** (**72 MB livres de 252 GB em 2026-11-23**; eram 683 MB em 2026-11-22; gatilho já disparado; Docker não cabe; `node_modules` 1,8 GB, `.git` 252 MB): commit, `pnpm` e Docker podem falhar e perder trabalho não commitado | — | Alta | CEO / fundador | Ação: investigar o que ocupa (`du`), `pnpm store prune`, apagar exports e capturas fora do git | Gatilho: ENOSPC ou menos de 1 GB livre | Plano B: PMTiles, capturas e dumps nunca no git; mover para o armazenamento do projeto | Dono: CEO | Revisar em: 2026-11-25 | Aberto (2026-11-22); agravado em 2026-11-23 (R-53) |
| R-29 | Risco (encerrado) | Trabalho de desempenho do backend-dev (20 arquivos, +480/-101) **sem commit e sem revisão**, incluindo autenticação por SQL cru e `Cache-Control` global | Alta | Alta | backend-dev / tech-lead / security-engineer | Ação: commit em marcos, revisão diferencial (`plano-v1-1.md` §5) | Gatilho: arquivo ainda modificado ao iniciar a R1 | Plano B: branch `wip:` e reverter `principal.service.ts` e cabeçalhos globais se o parecer reprovar | Dono: backend-dev | Revisar em: 2026-11-23 | Fechado (2026-11-22): commit, pareceres TL/SEC/QA e merge no `main` (DEC-117); materializou-se só como veto B1/SEC-199, corrigido |
| R-30 | Risco | Limite de uso e interrupções: 168 UT (faixa 122 a 234) sem data; R-04 agravado pelo tamanho | Alta | Alta | PM / CEO | Ação: marco de 1 UT, push imediato, redispatch pelo `git log` e pelo board | Gatilho: 2 interrupções na mesma onda ou onda com mais de 1,5x o previsto | Plano B: cortes de `plano-v1-1.md` §8 | Dono: PM | Revisar em: fim da W0 | Aberto (2026-11-22) |
| R-31 | Risco | mobile-dev é gargalo único (cerca de 45% das UT: web, app e courier) | Alta | Média | CEO / PM | Ação: decisão D-A (2ª instância só em diretórios disjuntos) | Gatilho: fila do mobile-dev com mais de 2 ondas de atraso sobre o backend | Plano B: cortar na ordem DEC-100 | Dono: CEO | Revisar em: fim da R1.2 | Aberto (2026-11-22); 2026-11-23: mobile-dev espera a Fase A; R2 mobile 17,3 UT em 2 trilhas atrás do backend (plano §12) |
| R-32 | Risco | Parecer jurídico atrasado (J8, J22, J23, J24, J25, J26, J27): não impede construir, impede ligar; J22 também trava o piloto do v1.0 | Alta | Alta | Fundador | Ação: levar J22 a J27 em lote ao advogado (DEC-101) | Gatilho: release pronta sem parecer | Plano B: flag fica desligada; subir só o que não depende (cadastro rápido, admin de lojas, painéis); sem frete grátis nem coleta | Dono: fundador | Revisar em: 2026-11-29 | Aberto (2026-11-22) |
| R-33 | Risco | Mapa sem rota real: heurística erra o ETA (gatilho DEC-096: erro > 10 min); tamanho do extrato Protomaps da Grande SP desconhecido (L5) | Média | Média | tech-lead / backend-dev | Ação: spike de 1 UT antes da R3; "abrir no Maps/Waze" já é a rota real | Gatilho: erro do ETA > 10 min, 3 ou mais motoboys ou 15 entregas por hora | Plano B: reduzir a área do extrato; linha reta marcada "aproximada"; pedir autorização para OSRM | Dono: tech-lead | Revisar em: antes da R3.1 | Aberto (2026-11-22) |
| R-34 | Risco | GPS em segundo plano só se prova em **Android real**; o fundador testa em iPhone (`pnpm iphone`) e PWA foi descartado (DEC-097); build de APK exige Android SDK ou EAS na máquina `[HIPÓTESE]` | Alta | Alta | Fundador / mobile-dev | Ação: confirmar se há Android e como gerar o APK local | Gatilho: sem aparelho Android ao fim da R4.2 | Plano B: G4 da R4 "com ressalva: emulador"; concierge por WhatsApp na semana 0 do piloto; R4 desligada | Dono: fundador | Revisar em: antes da R4.1 | Aberto (2026-11-22) |
| R-35 | Risco | Escopo: 61 histórias, 17 decisões F1 a F17, fundador pediu TUDO; pesquisa e PRD já geraram 6 PRDs | Alta | Alta | PO / CEO | Ação: histórias novas só com corte indicado; cortes sugeridos em `plano-v1-1.md` §8 | Gatilho: história nova depois da planning da release | Plano B: ordem de corte DEC-100 (piso nunca) | Dono: PO | Revisar em: fim de cada release | Aberto (2026-11-22) |
| R-36 | Risco | Meta de cadastro em <= 60 s sem folga e sem usuário real (R-10 estendido): 25 a 38 s no feliz, 45 a 60 s com erro | Média | Alta | PO / fundador | Ação: teste com 5 pessoas do perfil; cronômetro do protótipo antes de codar | Gatilho: mediana > 60 s | Plano B: critério de morte do PRD (reduzir campos ou aceitar meta maior) | Dono: PO | Revisar em: fim da R1.3 | Aberto (2026-11-22) |
| R-37 | Risco | Regressão do v1.0 congelado (`036e791`): a v1.1 altera RN-07/18/19 (`MOTOBOY_NA_LOJA`), WB-060 C1 e `Cache-Control`/auth da API | Média | Alta | QA / tech-lead | Ação: regressão do G4 v1.0 em toda release; migrações reversíveis atrás de flag | Gatilho: queda no e2e de regressão | Plano B: reverter a migração e manter flag desligada | Dono: QA | Revisar em: fim da R1.4 | Aberto (2026-11-22) |
| R-38 | Risco | SEC-200 (CGNAT, Média, pré-existente): limite por IP pode bloquear usuários legítimos atrás do mesmo IP; **bloqueia qualquer deploy do desempenho (inclusive patch do v1.0) até G4 do v1.1 ou aceite do fundador** (DEC-115, DEC-117) | Média | Alta | backend-dev / Security / fundador | Ação: corrigir na R1 ou o fundador aceitar o risco em `decisoes.md` | Gatilho: pedido de deploy antes do G4 | Plano B: aceite do fundador com 429 contado por rota no piloto | Dono: backend-dev | Revisar em: fim da R1.2 | Aberto (2026-11-22) |
| R-39 | Risco | Desempenho validado só local `[HIPÓTESE]` para produção: PostgreSQL 18, `docker compose config`, disco real e 2 réplicas nunca rodaram em staging; SEC-205 e DT-085 só importam com 2 réplicas | Média | Média | QA / backend-dev / fundador | Ação: checklist de staging (V0-13) | Gatilho: servidor disponível ou 2ª réplica planejada | Plano B: 1 réplica e k6 local até haver staging | Dono: QA | Revisar em: antes do deploy | Aberto (2026-11-22) |
| R-40 | Risco | Dívidas e bugs herdados do desempenho (DT-085, DT-086, BUG-034, BUG-035) viram escopo escondido na R1 e consomem UT | Média | Baixa | PM / tech-lead | Ação: estimar em `estimativas-v1-1-r1.md` e cobrar dentro do buffer, não da R1 | Gatilho: item sem estimativa ao iniciar a R1.1 | Plano B: adiar BUG-034/035 (Baixa) | Dono: PM | Revisar em: início da R1.1 | Aberto (2026-11-22) |
| R-41 | Risco | **Ambiente sem Docker** (e disco a 99%): e2e (912), migrações 0058 a 0065, D-06, VA/AO/BK/DB e concorrência de D18 nunca rodaram; tudo escrito é "não provado". D-06 só se prova em PostgreSQL real | Alta | Alta | CEO / fundador / backend-dev | Ação: R1.0 em máquina com Docker (D-16) como 1ª tarefa; PRs sem banco ficam em rascunho | Gatilho: R1.1 sem base verde 3x | Plano B: rodar a R1.0 na máquina do fundador (Docker Desktop, plano §1) e CI com serviços | Dono: CEO | Revisar em: 2026-11-23 | Aberto (2026-11-22); R1.1/R1.2 construídas e provadas em PG16 sem Docker, mas R1.0 não executada: ver R-47; 2026-11-23: R1.1 a R1.3 mergeadas sem a R1.0, gatilho disparado; ver R-53 |
| R-42 | Risco (gate G4) | **SEC-206 (Alta)** "Ver como" no pipeline de autenticação (ramificação no `checkStore`): desenho fechado (§14), código pendente; **bloqueia o G4 da R1** até VA-01..26 verdes e revisão diferencial | Média | Alta | backend-dev / security-engineer | Ação: WB-352 pela §14; Security revisa o PR na hora | Gatilho: VA vermelho ou regressão de auth no e2e | Plano B: WB-352 volta para a §14 sem ramificação nova (perde "ver como", piso em risco: decisão do CEO) | Dono: backend-dev | Revisar em: fim da R1.1 | Aberto (2026-11-22) |
| R-43 | Risco (gate) | **SEC-207 (Média)** dado de cliente sem máscara em pedido ativo e **SEC-209 (Média)** `timeline[].reason` vaza texto do cliente: SEC-209 bloqueia o **merge** da WB-352; SEC-207 resolvido pelo desenho (DEC-120), código pendente (VA-12, VA-25) | Média | Média | backend-dev / PO | Ação: corrigir os 2 `timeline` e o "estrito" aninhado antes do PR | Gatilho: PR da WB-352 sem a correção | Plano B: não mergear | Dono: backend-dev | Revisar em: PR da WB-352 | Aberto (2026-11-22) |
| R-44 | Risco (gate) | **SEC-208 (Média, sobe a Alta)** resposta de idempotência gravada fora da transação: `price_adjust` em massa poderia aplicar 2x; D18 só existe com `products.version` (R1.2) e o 1º consumidor (R1.3). Exigir `Idempotency-Key` antes do web da WB-377 quebra o `bulk-bar.tsx` do piloto (R5 do TL) | Média | Alta | backend-dev / mobile-dev | Ação: `runInTransaction` no início da R1.3; exigência e web no mesmo release; BK-01..08 | Gatilho: massa sem D18 pronta | Plano B: sai o `price_adjust` inteiro (nunca pela metade) | Dono: backend-dev | Revisar em: início da R1.3 | Reduzido (2026-11-23): D18 mergeada na R1.3 com CI verde (DEC-136); conferir SEC-208 no G4 local da R1 |
| R-45 | Risco | **Estouro da R1**: backend 16,5 a 19 UT contra 9 a 10 do plano (+7 a +9) e R1 total ~40 a 44 contra 31,7; UT não calibrada | Alta | Alta | PM / CEO | Ação: subir a linha de base (não gastar o buffer de 25 UT) e ordem de corte DEC-123 com gatilhos (`plano-v1-1.md` §10.3); recalibrar ao fim da R1.1 | Gatilho: R1.1 acima de 7,5 UT | Plano B: cortes 1 a 3; acima de 9 UT, 4 e 5 | Dono: PM | Revisar em: fim da R1.1 | Materializado e absorvido na linha de base (2026-11-23): R1.1+R1.2 ~9,9 UT, R1.3 sem UT medida; mesmo padrão na R2 (R-45 segue como lição, ver plano §12) |
| R-46 | Risco | **Sem estimativa independente do mobile-dev** para a R1 (web admin, "ver como" com tipos `...ViewAs`, tabela de preços, massa, cadastro rápido, parser A6 +0,4); R-31 (gargalo único) ainda vale | Alta | Média | PM / mobile-dev | Ação: poker do mobile-dev antes da planning da R1.2 | Gatilho: R1.2 sem estimativa | Plano B: usar o piso de 14,7 UT e marcar `[HIPÓTESE]` | Dono: PM | Revisar em: antes da R1.2 | Parcial (2026-11-23): R1 estimada pelo mobile-dev; **R2 só com estimativa do PM** (plano §12.1), mobile-dev confirma antes do G3 da R2.3 |
| R-47 | Risco | **Ambiente de teste sem Docker e com disco no limite:** o QA validou em PostgreSQL 16 com um `docker` de QA que só redireciona o `psql`; cópias grandes ficaram em `/dev/shm` (`rm -rf` negado); PG18, imagens, `compose config` e restauração seguem não provados; a R1.1/R1.2 pode ser mergeada com "provado" só em ambiente diferente do de produção | Alta | Alta | CEO / fundador / backend-dev | Ação: R1.0 em máquina com Docker (D-16) antes de qualquer deploy e antes de contar D-06 como provada | Gatilho: pedido de staging/deploy sem R1.0 verde; ENOSPC; menos de 1 GB livre | Plano B: máquina do fundador (Docker Desktop) ou runner do CI com serviços; marcar D-06 "provado em PG16, sem Docker" no G4 | Dono: CEO | Revisar em: 2026-11-23 | Aberto (2026-11-22); 2026-11-23: ver R-53 |
| R-48 | Risco | **Flakiness do e2e (BUG-047):** 3 de 6 execuções falharam antes da correção; o `search` teve causa **não provada** (hipótese: mesma célula de mapa entre arquivos; ~2% por execução); o CI pode ficar vermelho ao acaso e levar a "rerodar até passar", que mascara regressão real | Média | Média | backend-dev / QA | Ação: `isolatedPoint` por arquivo, `leaksCode`, restauração de tabelas no `close()` (já feitos); QA roda o e2e completo 3x no reteste 2 | Gatilho: 1 falha de e2e no CI sem causa em log; 2 falhas em 10 execuções | Plano B: quarentena formal (ADR-006) com dono e prazo; nunca afrouxar asserção | Dono: backend-dev | Revisar em: reteste 2 do QA | Aberto; BUG-047 fechado no reteste 2 (monitorar `search`); sucessor BUG-049, ver R-54 (2026-11-23) |
| R-49 | Risco | **CI invisível ao CEO e aos agentes:** a rota de Actions é bloqueada pelo proxy (DEC-125); o último run conhecido (`e5c6a91`) parou no gitleaks; "CI verde" é critério de merge e de G4, mas ninguém do time consegue ler o resultado; Actions nunca rodou de verdade com tudo (R-22) | Alta | Alta | CEO / fundador | Ação: fundador (ou outra sessão com acesso) confere a aba Actions no HEAD final e cola o veredito em `decisoes.md`; sem isso o CEO não registra o merge | Gatilho: pedido de merge sem veredito do CI | Plano B: rodar `pnpm lint && typecheck && test` localmente e anexar a saída ao parecer, marcando "CI real `[HIPÓTESE]`" | Dono: CEO | Revisar em: antes do merge | Reduzido (2026-11-23): check-runs legíveis e verdes nos PRs 2 e 3 (DEC-134/136); resta C-11 (`e2e-web` obrigatório) |
| R-50 | Risco | **Playwright do lojista/admin fora do CI:** BUG-041 (Crítica), BUG-043 e BUG-046 só foram vistos por execução manual do QA; regressão visual ou de fluxo do painel passa pelo CI | Alta | Média | tech-lead / mobile-dev | Ação: DT-095 (1,1 UT) antes do G4 da R1 | Gatilho: nova regressão de painel achada só pelo QA | Plano B: job noturno em vez de por PR | Dono: tech-lead | Revisar em: início da R1.3 | Fechado (2026-11-23): DT-095 fechada, job `e2e-web` rodou no GitHub e achou 1 defeito real (DEC-136) |
| R-51 | Risco | **Serialização da campanha (DT-100):** a trava `FOR UPDATE` na linha da campanha serializa todo pedido da mesma campanha; campanha popular vira fila e o `lock_timeout` de 3 s vira 503 no pico. TL aceitou para o piloto (DEC-138, DEC-139) | Média | Média | backend-dev | Ação: passos 4 e 5 da criação depois de `inventory.reserve` e do insert (B1, encurta a posse); k6 mede o `createOrder` com 20 a 50 usuários na MESMA campanha (R5 do TL), `55P03` vira 503 + `Retry-After` | Gatilho: p95 do `createOrder` com campanha acima de 1,5x o sem campanha `[HIPÓTESE]` ou mais de 1% de 503 no k6 | Plano B: fragmentar o contador da campanha (DT-100) | Dono: backend-dev | Revisar em: fim da Fase B | Aberto (2026-11-23) |
| R-52 | Risco | **Deadlock entre criação e fechamento/pagamento (B1):** a ordem de travas do ADR-019 só vale na criação; `closeOrder` libera o estoque antes de tocar no cupom e o pagamento baixa o estoque antes de confirmar a reserva. Ciclo reproduzido pelo TL em PG 16 (modelo de 2 tabelas); é o caso normal de cupom popular | Média | Alta | backend-dev / TL | Ação: ordem global única no ADR (orders, advisory HMAC, inventory, campaigns, enrollments, dia/mês, reserva/diário); e2e de barreira com `pg_sleep` (criação x expiração, x pausa, x aceite/saída); ADR só "Aceita" depois | Gatilho: qualquer `deadlock detected` (`40P01`) no e2e ou no log | Plano B: advisory lock da campanha primeiro em TODOS os caminhos (serializa mais, sem ciclo) | Dono: backend-dev | Revisar em: fim da Fase A, antes da 1ª linha do motor | Aberto (2026-11-23) |
| R-53 | Risco | **Ambiente de prova da R2 sem Docker e sem disco:** 72 MB livres; sem Redis, Docker nem `.env` legível na sessão do TL, os e2e `r2-campaigns-schema` e `migrations-down` não rodaram; a prova dos 20 pedidos concorrentes contra R$ 40,00, do deadlock e do invariante só existirá no CI do GitHub. Com a Fase A sem commit (8 arquivos na árvore), um ENOSPC perde trabalho. Estende R-41, R-47 e I-05 | Alta | Alta | CEO / fundador / backend-dev | Ação: backend-dev commita a Fase A em marcos hoje (`wip:`); fundador libera disco (A-17); o CI (check-runs) é a fonte de prova da R2; a R1.0 passa a incluir 0064/0065 | Gatilho: ENOSPC ou menos de 1 GB livre (**já disparado em 2026-11-23**) | Plano B: fundador roda R1.0 e os e2e da R2 na máquina com Docker Desktop; sem isso o G4 da R2 sai "provado só no CI" | Dono: CEO | Revisar em: 2026-11-25 | Aberto (2026-11-23) |
| R-54 | Risco | **BUG-049 (`refund-queue` instável) esconde regressão de dinheiro:** 2 de 3 execuções da suíte inteira vermelhas, isolado verde; a R2 reserva, confirma e devolve orçamento dentro de `closeOrder`, webhook e estorno, os mesmos caminhos; um vermelho "esperado" pode ser regressão real (precedente BUG-047) | Média | Alta | backend-dev / QA | Ação: corrigir BUG-049 (P1) antes de a Fase B tocar estorno; regra: só reexecutar se a falha for em `refund-queue`; QA roda a suíte 3x no G4 | Gatilho: 2 falhas em 10 execuções ou falha em arquivo novo de pagamento, estorno ou cupom | Plano B: quarentena formal (ADR-006) com dono e prazo; nunca afrouxar asserção | Dono: backend-dev | Revisar em: início da Fase B | Aberto (2026-11-23) |
| R-55 | Risco | **SEC-200 e SEC-217 piorados pela R2:** a R2 soma limites e sinais (`COUPON_RATE_LIMITED`, consulta de painel a 30/min) e qualquer limite por IP herda o CGNAT (DEC-140 (2) já tirou o IP da reserva viva); SEC-217 (retenção de `product_bulk_batches`) ganha 11 tabelas append-only novas, `coupon_fraud_claims` e avistamentos fora do `PRIVACY_MAP` (SEC-231) e a varredura inteira do diário (DT-107) | Média | Alta | backend-dev / Security | Ação: decidir SEC-200 (corrigir ou fundador aceitar) antes do G4 da R2.2; limites por conta e aparelho, não por IP; SEC-231 e expurgo de 12 meses na Fase B, junto com SEC-217 | Gatilho: 429 de cupom em mais de 2% dos usuários distintos no piloto, ou PR da R2.2 sem expurgo e sem mapa | Plano B: aceite do fundador em `decisoes.md` com 429 contado por rota | Dono: backend-dev | Revisar em: fim da R2.2 | Aberto (2026-11-23) |
| R-56 | Risco | **Cupom próprio da loja como "desconto falso" (CDC arts. 7º e 37; J23):** a Webag responde como marketplace. DEC-140 (4) trata com validade de até 30 dias e alerta `store_coupon_share` (mais de 50% dos pedidos pagos em 30 dias, mínimo 10), que é alerta e não bloqueio; DT-103: sem histórico de preço nos primeiros 30 dias; números são `[HIPÓTESE]`. **Lacuna:** DEC-137 nomeia só `campanha_parte_da_loja` (J27) e `selo_de_por` (J23); o cupom próprio da loja não tem flag nomeada | Média | Alta | PO / fundador | Ação: PO nomeia a flag do cupom próprio (ou a amarra a J23); validar os números com 3 lojistas; parecer J23 antes de ligar; WB-346 e WB-348 são cortes da R2 | Gatilho: sem parecer J23 quando o RC da R2 fechar; alerta `store_coupon_share` disparando no piloto | Plano B: cupom próprio e selo saem do RC e ficam desligados | Dono: PO | Revisar em: 2026-11-29 (com R-32) | Aberto (2026-11-23) |
| I-06 | Problema | BUG-033 (Média): tela do app ainda pode mostrar loja/produto defasado até 60 s; a invalidação de 5 s só valia na API | — | Média | mobile-dev | Decidido na DEC-117; V0-10 | Fechado quando o QA retestar | Aberto (2026-11-22) |
| I-07 | Problema | Agentes em paralelo no mesmo worktree causaram **troca de branch** no meio da R1.3 (DEC-135); hoje a árvore tem 8 arquivos do backend-dev sem commit (Fase A) que nenhum outro agente pode versionar | — | Média | CEO / PM | Ação A-15: briefing com caminhos permitidos e `git add` por caminho; worktree só depois de liberar disco | Aberto (2026-11-23) |
| D-16 | Dependência | **Máquina com Docker e disco livre** para a R1.0 (a sandbox não tem Docker; 683 MB livres) | — | Alta | CEO / fundador | Ver R-41 e I-05 | Aberto (2026-11-22) |
| D-15 | Dependência | Repositório público: tornar **privado**; tag `v1.0.0` (estende D-08/R-17) | — | Alta | Fundador | Ação irreversível/exposição: só o fundador; o merge de 2026-11-22 ao `main` já aconteceu para o desempenho | Aberto (2026-11-22) |
| D-11 | Dependência | Aparelho **Android** real e forma de gerar o APK (SDK local ou EAS) para a R4 | — | Alta | Fundador | Ver R-34 | Aberto (2026-11-22) |
| D-12 | Dependência | Pareceres J8, J22 a J27 (estende D-06): só para ligar flags | — | Alta | Fundador / advogado | Ver R-32 | Aberto (2026-11-22) |
| D-13 | Dependência | Decisões F2 (orçamento de cupom), F4, F8, F10/F16 e cotação de motoboys (custo previsto), F5 (preço do módulo) | — | Média | Fundador | R2 usa orçamento R$ 0 por padrão (DEC-102) | Aberto (2026-11-22) |
| D-14 | Dependência | 1 sessão do fundador por release (`pnpm iphone`, Docker Desktop) e 5 pessoas do perfil para o teste de 60 s; 5 lojistas para a porta falsa | — | Alta | Fundador | Agrupar numa janela por RC local | Aberto (2026-11-22) |
| A-11 | Ação | Liberar disco (V0-01): ainda 99% em 2026-11-22, agora bloqueia a R1 | — | Alta | CEO / fundador | Ver I-05 | A fazer (2026-11-22) |
| A-14 | Ação | Decisões do CEO sobre a reestimativa da R1 (nova linha de base, gatilhos, estimativa do mobile-dev, Docker): `docs/status.md` v1.1 | — | Alta | CEO | Retorno do PM de 2026-11-22 | A fazer (2026-11-22) |
| A-12 | Ação | Registrar BUG-032 em `qa/bugs/` | — | Baixa | qa-engineer | Registrado e corrigido; reteste pendente | Fechada (2026-11-22) |
| A-13 | Ação | Decisões D-A a D-E de `plano-v1-1.md` §9 | — | Alta | CEO | Retorno do PM | A fazer (2026-11-22) |
| A-15 a A-17 | Ação | Ações de melhoria da sessão: caminhos no briefing e `git add` por caminho; QA com casos da R2 antes do código; janela única do fundador | — | Alta | CEO / QA / PM | Ver a seção "Métricas de fluxo e ações de melhoria" (donos e prazos lá) | A fazer (2026-11-23) |
| R-57 | Risco (score 9) | **P1 a P4 dos termos sem resposta:** sem eles não há texto publicável, o Security mantém o veto de go-live e um build feito antes de P1 pode ter de ser refeito. DEC-147 (paga à loja) e DEC-148 (ninguém recebe dinheiro) se contradizem | Alta | Alta | Fundador (CEO leva) | Ação: responder em uma conversa só | Gatilho: sem resposta em 2026-12-29 | Plano B: não gerar builds; time segue só com o que não depende do texto; G5 desliza dia a dia | Revisar em: 2026-12-29 | Aberto (2026-12-26) |
| R-58 | Risco (score 6) | **Apple:** conta demora a liberar ou a revisão beta do TestFlight recusa (revisor fora da região, pedido sem pagamento, conta de revisão). Fim de ano tende a atrasar `[HIPÓTESE]` | Média | Alta | Fundador / mobile-dev | Ação: pedir a conta primeiro; convidado de revisão, nota e vídeo (guia §5.6) | Gatilho: conta não liberada 3 dias após o pedido ou 1ª recusa | Plano B: corrigir e reenviar; o fundador decide se abre primeiro só no Android (muda a DEC-155) | Revisar em: 2027-01-04 | Aberto (2026-12-26) |
| R-59 | Risco (score 9) | **Push e aparelho não provados:** AV-10 e TX-03 sem execução; FCM, APNs, localização, carrossel e app fechado nunca rodaram em aparelho | Alta | Alta | Fundador / QA | Ação: roteiro §7.2 antes de qualquer convite | Gatilho: qualquer passo falhar | Plano B: corrigir e gerar build novo; não convidar com falha no fluxo de pedido; push falho só abre com aceite registrado e loja acompanhando o painel | Revisar em: no 1º APK | Aberto (2026-12-26) |
| R-60 | Risco (score 9) | **Servidor real nunca executado:** guia, TLS, e-mail e restauração só provados em sandbox; o fundador opera no Windows, sem ensaio `[HIPÓTESE]` | Alta | Alta | Fundador / backend-dev | Ação: seguir o guia em sessão única com o time de plantão; ensaio TLS `--staging` antes | Gatilho: passo do guia falhar ou mais de 4 h sem subir | Plano B: parar, mandar o log sem `.env`, time corrige guia ou script | Revisar em: dia da subida | Aberto (2026-12-26) |
| R-61 | Risco (score 4) | **SEC-200 (CGNAT):** convidados na mesma rede móvel podem levar 429 no teste | Média | Média | Fundador / Security | Ação: aceite dentro da autorização (G5-03) | Gatilho: 429 relatado por convidado | Plano B: tentar pelo Wi-Fi e priorizar a correção | Revisar em: 1ª semana do teste | Aberto (2026-12-26) |
| D-17 | Dependência | P1 a P4, autorização, contas, servidor e domínio para o G5 (atualiza D-02, D-03, D-05, D-08; D-01 não se aplica ao teste) | — | Alta | Fundador | G5-01, 03, 04, 05 | Aberto (2026-12-26) |
| A-18 | Ação | Guia de go-live §0 ainda diz que a v1.2 não está no `main` e sem G4: corrigir antes de o fundador usar | — | Alta | backend-dev | Até 2026-12-29 | A fazer (2026-12-26) |
| A-19 | Ação | Conferir que os logs não guardam `lat`/`lng` junto da conta (aditivo §7 item 5) | — | Média | security-engineer | Antes do G5-09 | A fazer (2026-12-26) |
| A-20 | Ação | Consolidar os 4 documentos na versão do teste após P1 a P3 | — | Alta | product-owner | 1 dia após G5-01 | A fazer (2026-12-26) |
| A-21 | Ação | Registrar o aceite do PO das histórias WB-400 a 421 (DoD) | — | Média | product-owner | DEC-173, PRD §14 | Fechada (2026-12-26) |
| A-22 | Ação | Condição 9.8-3 diz "só 80/443" e o guia abre também a 22: Security confirma SSH por chave como exceção | — | Média | security-engineer | Antes do G5-08 | A fazer (2026-12-26) |
| A-23 | Ação | Entregar BUG-067 e SEC-246/DT-128 no `main` antes de gerar builds e subir o servidor, sem atrasar o G5 | — | Média | backend-dev | PR #7, `a286d76`, DEC-176 | Fechada (2026-12-26) |
| A-24 | Ação | Decidir sobre tornar o repositório privado | — | Média | Fundador | Sem prazo definido | A fazer (2026-12-26) |
| I-08 | Problema (encerrado) | I-05, D-16, R-41, R-47, R-53 (disco e Docker): v1.2 provada com Docker e PostgreSQL 18 (DEC-168, DEC-169), 7,5 GB livres em 2026-12-26. R-17/D-08: merge no `main` feito; tag segue sem criar | — | — | PM | Encerrados com esta evidência | Fechado (2026-12-26) |
