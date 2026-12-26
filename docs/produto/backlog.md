# Backlog Priorizado — Webag 1.0 e Fase 2

Status: v3 | Dono: product-owner | Data: 2026-11-18 | Atualizado: 2026-11-19 (DEC-053; DEC-060 a DEC-065: decisões do PO sobre a fila técnica, HIP-P01 a P10; revisão funcional final: §9, DEC-070 a DEC-072)
Fonte de escopo: `docs/00-visao/brief.md` §3, §4 e §9. Regras: `regras-de-negocio.md`. Hipóteses: `docs/decisoes.md` (HIP-001 a HIP-043, HIP-D, HIP-C01, HIP-L01 a L14, HIP-T01 a T12, HIP-E01 a E10).

## Alterações 2026-11-19 (revisão funcional final do v1.0; detalhe em `docs/qa/relatorios/revisao-funcional.md`)
- **Status por história:** §9 deste arquivo (104 aceitas, 37 com pendência, 14 não entregues, 19 não verificadas, 4 fase 2). O v1.0 **não está aceito**: 5 bloqueadores (B1 a B5, §9.2).
- **Passam para a FASE 2** (decisão do PO, DEC-071; o CEO valida): WB-112 (no split o repasse é do Mercado Pago, DEC-060b); WB-070, WB-073, WB-079, WB-195 (Should não construídos); WB-199 e WB-010 (Could); WB-121 deixa de ser exigência da tag, mas recomendo antes do piloto. Critérios cortados: WB-242 C4, WB-255 C5, WB-257 C6, WB-113 C2/C4, WB-192 C2 (Web Push), WB-102 C4, WB-108 C3 a C5.
- **Contagem (§2):** sem mudança até o CEO aprovar o corte; com ele, Must 142 (sai WB-112), Should 27, Could 0, Won't/fase 2 9.

## Alterações 2026-11-19 (DEC-060 a DEC-065: decisões do PO sobre DT-059 a DT-064, dúvidas do backend e F3 a F8 do app)
Origem: `docs/arquitetura/divida-tecnica.md`, `docs/gestao/fila-backend-dev.md` (V.5, V.6, W.8, WB-241 C7), `docs/gestao/fila-mobile.md` (F3 a F8), `docs/qa/relatorios/onda-7-reverificacao.md`. Critério de corte: **o v1.0 é o que testa a hipótese** (lojista local vende pelo app, cliente recebe no prazo da faixa e recompra); o resto espera um gatilho medido.

**Histórias novas (4, todas Must e pequenas) e o que cortei para pagar por elas:**

| ID | História | PRD | Paga com o corte de |
|---|---|---|---|
| WB-259 | Estorno: valor, meio e prazo por meio na tela do pedido (F3) | `cliente.md` | Estorno parcial da taxa de troca com ledger (DT-062, fase 2) |
| WB-260 | Motivo real da entrega indisponível (F4) | `cliente.md` | Lista de espera por região (F8, fase 2) |
| WB-261 | "O horário mudou" antes de pagar: 409 `ETA_CHANGED` só se piorou (F6a) | `cliente.md` | Campo `earlier` e eventos em tempo real de atraso/decisão (F6b, F7, fase 2) |
| WB-262 | Admin informa a hora real da entrega (`deliveredAt`) | `logistica.md` | Exportação assíncrona de relatório e 5 dos 7 CSV financeiros (DT-060) |

**Decisões por item (detalhe em `decisoes.md`):**

| Item | Decisão | Onde |
|---|---|---|
| DT-059 cupom da plataforma | 1.0: vale em todas as lojas, **teto de usos obrigatório**; alvo por cidade/categoria/loja e alerta de autoconsumo = **fase 2**; relatório do cupom ganha "usos por loja" | DEC-060, WB-116 C1/C5/C7, RN-09 |
| DT-060 exportação e financeiro | 1.0: **2 CSV** (Receita por pedido; Estornos); acima de 10.000 linhas = 422 com mensagem; e-mail assíncrono e demais CSV = fase 2 | DEC-060, WB-114 |
| DT-061 push e lista de espera | Rótulo "enviados (aceitos pelo provedor)", sem "entregues"; recibos Expo e **lista de espera = fase 2**; entra o evento `region_not_served_shown` | DEC-061, WB-197 C1/C4, WB-004 |
| DT-062 taxa de troca paga | 1.0: 409 e o cliente cancela e pede de novo ("Levar à loja"); estorno parcial = fase 2 | DEC-062, RN-11 |
| DT-063 IP em aceites/consentimentos | IP truncado, retenção 5 anos e expurgo `[HIPÓTESE]`; backups 30 dias na política; **jurídico em J15** | DEC-063, RN-14, WB-215 C9 |
| DT-064 exclusão: login social e encerrar loja | Login social desligado = variante só ao ligar WB-010; encerrar loja = pedido ao suporte (SUSPENSA com motivo), botão = fase 2 | DEC-063, RN-16, WB-213 C8 |
| Coleta atrasada, novo prazo (WB-241 C7) | Novo parâmetro `coleta_atrasada_dias_uteis` = 1; relógio de entrega do item pausa por culpa da Webag | DEC-062, RN-02, RN-11, WB-241 C7 a C9 |
| RN-19 4c (SEC-177) e hora do entregue | Sem compensação em ausência/recusa do cliente e `address_not_found` sem correção; **cria-se `deliveredAt`** | DEC-064, RN-19, WB-262 |
| Cupom pessoal, `push_campaign_recipients`, tokens MP (V.6) | Cupom não usado e linhas de destinatário apagados; tokens MP 120 dias, sem parâmetro novo | DEC-063, RN-14, WB-215 C6 a C8 |
| W.8 `readyByAt`; evento `late_cancel_answered` | `pagamento aprovado + preparo da loja`; evento definido | DEC-064, WB-257 C5, WB-255 C8 |
| BUG-020/021/022 | CEO já decidiu; PO precisa a regra: horário inclusivo e na criação do pedido; **alcance mínimo de 3 km** | DEC-064, RN-02, RN-19 §2 |
| F3 a F8 do app | F3, F4, F6a = MVP (WB-259, 260, 261); F5, F6b, F7, F8 = fase 2 | DEC-065, WB-253 C10 |
| Copy sem "2 h" no app | Confirmados D1, D3, D5, D7 e D8 do designer; mensagem geral vira "Entrega pelo Webag" | DEC-064, `cliente.md` Copy, RN-19 §2 |

As perguntas 22 a 26 da seção 7 foram respondidas (DEC-054; HIP-E03, E04, E05, E08, E09): o teto vale para o **fim da faixa**, compensação = entrega grátis no próximo pedido, 15 min de tolerância, bloquear perto do fechamento, e nada de "2 h" externo até 95% medidos.
**Crítica:** o piloto vai medir "95% em até 2 h" com a hora em que **uma pessoa** clica ENTREGUE por WhatsApp; sem WB-262 a medida seria ruído (e a compensação também). Se o prazo apertar, corte **WB-261 primeiro** (o pedido grava a faixa real e a tela mostra; o dano é de transparência, não de dinheiro), nunca WB-262.

## Alterações 2026-11-19 (DEC-053: entrega em até 2 h por distância, estilo iFood)
Origem: DEC-053; regra em RN-19; PRDs `logistica.md` (WB-249, 255, 256, 258), `cliente.md` (WB-250 a 254), `lojista.md` (WB-257).

| Item | O que mudou | Onde |
|---|---|---|
| Promessa de entrega | Os "30 a 45 min" dos protótipos e da copy saem; entra a **faixa de chegada** por loja e endereço (preparo + despacho + deslocamento, folga de 15 min) com **teto de 2 h**; "Chega em até 2 h" é só a mensagem geral | RN-19, RN-02, RN-03, RN-04 |
| Histórias novas (10) | **WB-249** motor de ETA; **WB-250** faixa na descoberta, loja, produto e sacola; **WB-251** loja fora do alcance; **WB-252** faixa do pedido atualizada por status; **WB-253** atraso: aviso e cancelamento sem custo; **WB-254** compensação por atraso (Should, `[HIPÓTESE]`); **WB-255** atraso e "Em risco" na fila; **WB-256** lote de corridas por área (Should); **WB-257** preparo da loja; **WB-258** parâmetros, prévia e relatório de prazo (Should) | `prd/logistica.md`, `cliente.md`, `lojista.md` |
| Histórias alteradas | WB-004 (C5, vazio por falta de alcance), WB-012 C1, WB-016 C1 e C4, WB-017 C7, WB-020 C7, WB-023 C3, WB-027 C5, WB-028 C3 (exceção do atraso), WB-057 C3 e C4 (preparo único), WB-119 C7, WB-230 C9 (substituído por WB-255), WB-235 C4 (faixa de RN-19), WB-237 C4 | PRDs |
| Substituído | HIP-L11 (tempo = preparo + deslocamento da tabela + 10 min) pelo ETA da RN-19; `logistica_alerta_entrega_min` fixo de 60 min só vale sem ETA; o "tempo de preparo mínimo-máximo" da loja só vale na retirada | `decisoes.md` |
| Parâmetros | 11 chaves `entrega_*` em RN-02 (7 já existem no backend; novas: `entrega_atraso_tolerancia_min`, `entrega_compensacao_tipo`, `entrega_compensacao_cents`, `entrega_cancel_resposta_min`) | RN-02 |

**Histórias novas: 10 (7 Must e 3 Should). Total da 1.0: 164 para 174.**
**Ordem e dependências (E.1 e E.2 do backend):** (1) **WB-249** e **WB-257** primeiro (a conta e o campo de preparo; E.1, já em andamento no backend: ajustar o teto para o fim da faixa se o CEO/fundador aceitar RN-19 item 2); (2) em paralelo **WB-250, WB-251, WB-252** (telas do cliente; dependem de 249); (3) **WB-255** e **WB-253** (atraso; dependem de 252 e da logística 233); (4) depois **WB-256**, **WB-254** e **WB-258** (Should; entram se a operação do piloto pedir). Nada disto bloqueia M1 além de 249 a 253, 255 e 257 (as 7 Must), porque a copy "até 2 h" **não pode ir ao ar sem o teto e a válvula de saída** (HIP-E09).
**Crítica ao escopo:** a DEC-053 não é só texto: promete um número por loja e por pedido, o que cria dois novos riscos (prazo que a operação não cumpre e compensação sem orçamento). O custo de oportunidade é adiar as histórias Should de trocas (245 a 248) e os relatórios (240) para o piloto. Se o prazo apertar, **corte a WB-254 e a WB-256, nunca a WB-253** (sem a saída sem custo, a promessa é uma oferta que a Webag não sabe honrar; CDC art. 30). Personas: `personas.md`. Pesquisa: `pesquisa-mercado.md`.

## Alterações 2026-11-19 (DEC-035 comissão, DEC-036 logística da Webag, DEC-037 trocas)
Origem: brief §9 e `docs/decisoes.md`. **DEC-007 (entrega pelo lojista; frota da Webag fora da 1.0) está SUBSTITUÍDA pela DEC-036.** O que era "fase 2" (frota Webag, taxa de entrega Webag, coleta de trocas por entregador) entra na 1.0 **sem app do motoboy**: o admin despacha por WhatsApp. App do motoboy, rastreio e despacho automático continuam fase 2 (§6.1).

| Item | O que mudou | Onde |
|---|---|---|
| DEC-007 | Substituída por DEC-036; HIP-005 (frete do lojista) e HIP-013 (raio por loja) substituídas | `decisoes.md`, RN-04 |
| Comissão (DEC-035) | O lojista cadastra o preço já com a comissão e vê "Você recebe R$ X"; aviso de preço; explicação no onboarding; aviso quando a comissão muda. Seed 15% `[HIPÓTESE]` (era 10%). **WB-242** nova | `prd/logistica.md`, WB-060 C8, WB-051 C7, RN-10 |
| Logística (DEC-036) | Novo PRD: lojista marca "pronto para coleta"; admin despacha; fila em tempo real; motoboys; mensagem de WhatsApp; estados da entrega; falha de entrega; custo por entrega; tabela de taxa por região e faixa (receita da Webag); relatórios. **WB-229 a WB-241** novas (13); WB-057 e WB-069 reescritas | `prd/logistica.md`, RN-04, RN-07, RN-18 |
| Pagamentos | `application_fee` = comissão + taxa de entrega + taxa de serviço − cupom da plataforma; custo do motoboy fora do app; taxa de troca em cobrança separada; exemplo do ledger muda (R$ 75,53 e R$ 21,50) | `prd/pagamentos.md` (WB-151, 154, 156), RN-10 |
| Lojista | Sem taxa, raio, mínimo nem grátis próprios (WB-057); política de troca só com prazo (sem taxa, WB-059); "Pronto para coleta" (WB-069); tabela de medidas e "sem troca voluntária" no produto (WB-060 C9) | `prd/lojista.md` |
| Cliente | Taxa de entrega da tabela, motivo da indisponibilidade escrito, linha do tempo com estados da entrega, tabela de medidas, "Como vestiu?" | `prd/cliente.md` (WB-016, 017, 023, 027, 028, 031) |
| Admin | Área Logística, tabela de taxa, flag `entrega_webag`, card de entregas, permissões | `prd/admin.md` |
| Trocas (DEC-037) | PRD reescrito: 3 tipos com base legal, prazos "Você tem até DD/MM", taxa de troca da tabela do admin e só após a aprovação, troca na loja grátis, 1 troca voluntária por pedido, SLA de 24 h com aprovação automática, diferença de preço, reserva do tamanho novo, peça nova só depois da antiga conferida (DEC-038f), 4 toques (DEC-038b). **WB-243 a WB-248** novas (6); WB-170 a 178 reescritas | `prd/trocas.md`, RN-11 |
| Parâmetros | Novas chaves em RN-02 (tabela de taxa, mínimo e grátis globais, horário da logística, SLAs, limites de troca, medidas) | `regras-de-negocio.md` |

**Histórias novas (IDs seguintes ao último em uso, WB-228):** WB-229 a WB-248 (20): **15 Must** (229 a 239 e 241 a 244) e **5 Should** (240, 245, 246, 247, 248). Total da 1.0: 144 para **164**.
**Crítica ao escopo:** a DEC-036 transforma a Webag em operadora de logística; o custo é maior que as 20 histórias: é uma operação diária (despacho, motoboys, pagamentos). O software cabe, a **operação de 1 pessoa não cabe em 24 h**: por isso `logistica_horario`, pausa e o marco M1 com 5 lojas e poucos pedidos por hora. Recomendo a ordem: logística (229 a 239) **antes** de trocas completas (243 a 248), porque sem entrega não há pedido; e a troca na loja (WB-243) sem corrida pode sair antes da coleta (WB-241).

## Alterações 2026-11 (alinhamento ao parecer do Security e a DEC-014 a DEC-018)
Origem: `docs/seguranca/revisao-adrs.md` (SEC-101 a SEC-112), `requisitos-seguranca.md` e `docs/decisoes.md`. Só foi alterado o que o parecer pede.

| Item | O que mudou | Onde |
|---|---|---|
| HIP-023 (SEC-102) | Saiu "bloqueio da conta após 5 falhas". Entrou espera de 15 min só para o dispositivo/IP que errou e step-up por e-mail acima de 20 falhas/h; a conta nunca trava. Parâmetro `login_bloqueio_min` virou `login_espera_min` | `decisoes.md`, `regras-de-negocio.md`, WB-008 C3, WB-100 C2, WB-221 |
| WB-006/007/008/009, WB-023, WB-022 (DEC-014/015, SEC-008) | 1 pedido pago antes de confirmar o e-mail; 2º pedido, cupom da plataforma/1ª compra, exportação, troca de e-mail, papel de lojista e convite exigem confirmação; e-mail não confirmado recebe só o código; "Corrigir e-mail" e sugestão de domínio. WB-009: código de **10 min** (era 15; SEC-112 a) e reset confirma o e-mail | `prd/cliente.md`, WB-224 |
| WB-213/214 (DEC-015) | Exclusão de conta só com a **senha** (sem código), inclusive com e-mail não confirmado; WB-213 C8 e C9 ajustados; WB-214 C6 (web, e-mail não confirmado) com pendência para o Security | `prd/lgpd.md` |
| SEC-105 / DEC-016 | Removido "reter/ajustar/descontar repasse" no modo split: WB-154 C6, WB-109 C4, WB-110 C4, WB-112 C2-C4, WB-076 C4-C5, WB-159 C1-C2, WB-037 C2, WB-104 C4, WB-213 C8, WB-155 C2, RN-10 e parâmetros. Repasse do split é informativo; recurso = estorno pelo admin a partir da conta do lojista, suspensão e Termos do Lojista | `prd/pagamentos.md`, `prd/admin.md`, `prd/lojista.md`, `prd/cliente.md`, `regras-de-negocio.md` |
| Cupom da plataforma (SEC-060/061, DEC-016) | WB-116 C6-C8: desconto e frete grátis da plataforma <= comissão do pedido no split; autoconsumo recusado; 1ª compra exige e-mail confirmado. WB-022 C6-C7 | `prd/admin.md`, `prd/cliente.md`, RN-09/RN-10 |
| Loja nova (SEC-062) | Nova WB-225 (limite de R$ 500 por pedido por 30 dias/20 pedidos `[HIPÓTESE]` + alerta de risco); WB-023 C8; WB-104 C5 | `prd/seguranca-acesso.md` |
| Admin (SEC-015, SEC-016, SEC-017, SEC-106; DEC-018) | TOTP obrigatório (WB-222) e painel em endereço próprio (WB-223); WB-100 C2 e C6; convite de admin de **48 h** (WB-101 C1, era 7 dias); estorno pede TOTP (WB-109 C8); fechada a pergunta "2FA de admin" | `prd/admin.md`, `prd/seguranca-acesso.md` |
| WB-079 (SEC-015, SEC-112 e) | Subiu de Could para **Should** (2FA opcional do dono). O C3 (trocar conta de recebimento exige senha, aviso e auditoria) virou **Must** dentro de WB-053 C4; WB-053 ganhou C1 (só dono), C6 (`state` do OAuth) e C7 (titular da conta MP) para SEC-109/047/048 | `prd/lojista.md` |
| SEC-101, SEC-103 | Novas WB-219 (revogação derruba acesso e socket em 5 s) e WB-220 (janela de 30 s na renovação). WB-075 C3 ajustado | `prd/seguranca-acesso.md`, `prd/lojista.md` |
| SEC-104 (webhook) | WB-153 C7-C10: anti-replay (300 s, `x-request-id` 24 h), loja resolvida pela tentativa gravada, aprovação só se valor/referência/recebedor/comissão baterem, segredo por ambiente | `prd/pagamentos.md` |
| SEC-107 (WebView do cartão) | WB-152 C7 e WB-025 C4: link de 10 min e uso único, sem token na URL, sem scripts de terceiros, navegação limitada, plano B no navegador do sistema | `prd/pagamentos.md`, `prd/cliente.md` |
| SEC-108 (PDF sem antivírus, DEC-017) | WB-052 C5: risco aceito registrado, link de 5 min pela origem do storage | `prd/lojista.md` |
| SEC-111 (SSRF) | WB-065 C6 condicionada ao ADR-005 (fetch de mídia externa seguro); se não estiver pronto, a coluna "URL da foto" sai | `prd/lojista.md` |
| SEC-112 (inconsistências) | (a) código 10 min; (c) provedor chama-se **`fake`** (WB-150, WB-160); (d) 2FA decidido; (e) WB-079 C3 virou Must em WB-053 C4. (b) PIX 15 min já alinhado no ADR-002 | vários |
| SEC-110 (HMAC do código) | Sem mudança de PRD: é implementação coberta por SEC-002 (backend-dev) | n/a |
| WB-226 (SEC-067) | Nova, **Should**, com flag: código de entrega de 4 dígitos para o lojista concluir a entrega | `prd/seguranca-acesso.md` |

**Histórias novas (IDs seguintes ao último em uso, WB-218):** WB-219 a WB-226, em `prd/seguranca-acesso.md`: 7 Must (219 a 225) e 1 Should (226). Total da 1.0: 134 para **142**.

**Riscos e pendências que este ajuste deixa abertos** (detalhe em §7): (1) sem retenção no split, o risco "lojista recebe e some" é residual e já aceito em DEC-016; a mitigação é parcial; (2) valores de loja nova são `[HIPÓTESE]`; (3) captcha de terceiro e cobertura do estorno com dinheiro da Webag dependem do fundador; (4) ~~WB-214 C6 e WB-053 C7 aguardam o Security~~: resolvidos por DEC-020 (d, e) e DEC-023 (WB-214 C6: senha; WB-053 C7: bloqueia).

## Alterações 2026-11-18 (revisão de testabilidade do QA, DEC-023)
Origem: `docs/qa/revisao-testabilidade.md` (R-01 a R-40; status por item no fim daquele arquivo). Sem história nova; só critérios reescritos. Exceção: R-06 e R-07 (TOTP) seguem com o Security.

| Item | O que mudou | Onde |
|---|---|---|
| Conflitos (DEC-023 a, b, c) | WB-053 C7 **bloqueia** e ganha liberação pelo admin (WB-103 C6-C7); piso legal de troca **não editável por ninguém** (HIP-017, WB-119 C5, WB-059 C2, RN-02 corrigidos); e-mail de pedido para conta não confirmada só com texto genérico (WB-194 C1) | `prd/lojista.md`, `prd/admin.md`, `prd/notificacoes.md`, `decisoes.md` |
| Máquina de estados da loja | Nova **RN-16** (Rascunho, Em análise, Correção pedida, Recusada, Aprovada, Suspensa; SLA pausado); WB-103 C3 com 3 desfechos; WB-054 C3, C5, C6 | `regras-de-negocio.md`, `prd/admin.md`, `prd/lojista.md` |
| Moderação | Duas listas: categorias proibidas bloqueiam (WB-060 C6), palavras suspeitas sinalizam (WB-107 C3); palavra inteira, sem acento nem caixa; lojista não reativa o que o admin removeu (WB-060 C7, WB-107 C5) | `prd/lojista.md`, `prd/admin.md` |
| Abuso e contas | WB-050 C2 (login antes de ganhar papel), WB-075 (convite nasce confirmado, mensagem genérica, dono não se remove), WB-053 C8-C9 (1 conta MP = 1 loja; 1 `state`), WB-101 C1 (admin só com e-mail exclusivo), WB-224 C10 (limite atômico na criação do pedido), WB-225 C1 e C5 (loja nova = 30 dias **e** 20 pedidos; total cobrado) | `prd/lojista.md`, `prd/admin.md`, `prd/seguranca-acesso.md` |
| Critérios numéricos e de borda | Cadastro (WB-006 C2: zxcvbn), sessão 30/90 dias (WB-008 C1), reset (WB-009 C5-C6), promoção em data e hora (WB-062 C1), faixas de frete `[de, até)` (WB-057), horários (WB-056), estoque e SKU (WB-061), rearme do estoque baixo (WB-064 C2), flags e parâmetros (WB-119 C6, WB-120 C1), webhooks (WB-153 C3), `fake` (WB-150 C3), termos (WB-210 C3, WB-117 C2), documentos (WB-052 C3/C6/C7, WB-218) | vários PRDs |

## Alterações 2026-11-18 (respostas ao Designer, DEC-024)
Origem: tabelas Z de `docs/design/telas/onda-1b-contas.md`, `onda-5-posvenda.md` e `onda-6-conformidade.md`. Hipóteses novas: `decisoes.md` (HIP-D11 a HIP-D24). TOTP, "esqueci a senha" do admin e exclusão web ficam com o Security (não alterados).

| Item | O que mudou | Onde |
|---|---|---|
| Banner 2:1 (DEC-024a) | WB-115 C1: proporção 2:1 (era 16:9) | `prd/admin.md` |
| Troca inerte (024b) | WB-170 C2, C5: tamanho/cor aparecem inertes com o motivo; novo C9 (devolução: levar à loja ou coleta em casa) | `prd/trocas.md`, RN-11 |
| Valores de venda (024c) | Nova permissão `vendas_valores`, padrão desligada: WB-075 C7, WB-078 C5, RN-13; WB-075 C8 (atividade da equipe) | `prd/lojista.md`, RN-13 |
| Botão ativo (024d) | Nova **RN-17**; WB-006 C2 e C4; carrinho C5 (mínimo) | `prd/cliente.md`, RN-04, RN-17 |
| Taxa de coleta (024e) | WB-175 C1 a C8 reescritos: paga **após a aprovação**; novo prazo `troca_taxa_pagamento_h`; subestado "taxa pendente" | `prd/trocas.md`, RN-11, RN-02 |
| Marketing (024f) | WB-006 C7 (não pedido no cadastro); WB-196 C6 (pós-1º pedido e em Notificações) | `prd/cliente.md`, `prd/notificacoes.md` |
| Perguntas Z restantes | Selo de pagamentos e bloqueio de PIX+cartão desligados juntos (WB-120 C5, C6); cobertura de estorno (WB-109 C9); prazo do comprovante; configuração de contatos (WB-034 C1); formulário do titular (WB-217 C5, C6); lista de espera (WB-004 C2); parâmetros novos em RN-02 | vários |
| **Histórias novas** | **WB-227** (Ajuda do lojista e diagnóstico dos alertas, Should) e **WB-228** (Admin: meu perfil e segurança, Must): telas AJ2 e AC6 não tinham história. Total da 1.0: 142 para **144** | `prd/lojista.md`, `prd/seguranca-acesso.md` |

**Onde estão as histórias.** Cada história (WB-###) com "Como..., quero..., para..." e critérios Dado/Quando/Então está no PRD do épico (fonte única, sem duplicar aqui). Este arquivo é o índice: prioridade, ordem de construção, dependências e fase 2.

| Épico | PRD | IDs |
|---|---|---|
| Cliente | `prd/cliente.md` | WB-001 a 038, 250 a 254 (DEC-053) |
| Lojista | `prd/lojista.md` | WB-050 a 079, 227, 257 (+ WB-242 em `prd/logistica.md`) |
| Admin | `prd/admin.md` | WB-100 a 125 |
| Pagamentos | `prd/pagamentos.md` | WB-150 a 161 |
| **Logística da Webag** (DEC-036, DEC-053) | `prd/logistica.md` | WB-229 a 242, 249, 255, 256, 258 |
| Trocas ("Retira Troca") | `prd/trocas.md` | WB-170 a 178, 243 a 248 |
| Notificações | `prd/notificacoes.md` | WB-190 a 199 |
| LGPD | `prd/lgpd.md` | WB-210 a 218 |
| Segurança de acesso e risco de loja | `prd/seguranca-acesso.md` | WB-219 a 226, 228 |
| Fase 2 (sem Gherkin até entrar no roadmap) | este arquivo §6 | WB-300 a 334 |

## 1. Como priorizei
- **MoSCoW** dentro da 1.0: **Must** = sem isso o fluxo "explorar, comprar, acompanhar, receber, repassar" ou a publicação nas lojas quebra; **Should** = importante, tem contorno manual ou pode entrar logo após o piloto; **Could** = desejável, só com folga; **Won't** = decidido fora desta versão.
- **RICE não foi calculado** de propósito: sem nenhum dado de uso, Alcance e Impacto seriam chutes com cara de número. A priorização usou (1) o brief, (2) dependência técnica, (3) risco (dinheiro, lei, loja de apps). RICE passa a valer com os dados do piloto (HIP-043).
- Cada história foi escrita para caber em uma sprint; estimativa é dos devs (DoR). "TM" = threat model necessário antes da DoR (login, dados pessoais, pagamento, upload, permissões).

## 2. Contagem

| MoSCoW | Qtde |
|---|---|
| Must | 143 (117 + 15 de DEC-036/037: WB-229 a 239 e 241 a 244; + 7 da DEC-053: WB-249 a 253, 255, 257; + 4 de DEC-064/065: WB-259 a 262) |
| Should | 32 (24 + WB-240, 245, 246, 247, 248; + 3 da DEC-053: WB-254, 256, 258) |
| Could | 2 (WB-010, 199) |
| Won't (1.0) | 1 (WB-161) |
| **Total 1.0** | **178** (144 + 20 novas da DEC-035/036/037 + 10 da DEC-053 + 4 de DEC-064/065; 144 = 142 + WB-227 e WB-228 da DEC-024) |

Crítica ao escopo: 139 Must é muito para uma "1.0 de piloto" (eram 116 antes da DEC-036/037). Entrego tudo o que o brief pede, mas recomendo ao PM/CEO o **marco M1 (piloto fechado com 5 lojas)** após as ondas 0 a 3 mais WB-076, 108, 109, 112 e 031, e o restante (trocas completas, banners, relatórios, push segmentado) como M2, sem mudar a definição de pronto da missão. O prazo é decisão do PM e do CEO.

## 3. Ordem sugerida de construção

Legenda: **P** = prioridade; **TM** = threat model.

### Onda 0: fundações (auth, configuração, base de dinheiro)
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 1 | WB-100 | Login admin e perfis | Must | auth base | S |
| 2 | WB-123 | Log de auditoria | Must | 100 | S |
| 3 | WB-101 | Gerenciar admins | Must | 100 | S |
| 4 | WB-119 | Parâmetros do negócio | Must | 100 | S |
| 5 | WB-120 | Feature flags | Must | 119 | |
| 6 | WB-118 | Regiões (cidades e bairros) | Must | 100 | |
| 7 | WB-106 | Categorias e subcategorias | Must | 100 | |
| 8 | WB-194 | E-mails transacionais | Must | SMTP/Mailpit | |
| 9 | WB-117 | Termos e privacidade editáveis | Must | 100 | |
| 10 | WB-210 | Termos: aceite versionado | Must | 117 | S |
| 11 | WB-211 | Consentimentos granulares | Must | 210 | S |
| 12 | WB-006 | Cadastro de conta (cliente) | Must | 210 | S |
| 13 | WB-007 | Confirmar conta por código | Must | 006, 194 | S |
| 14 | WB-008 | Entrar com e-mail e senha | Must | 006 | S |
| 15 | WB-009 | Esqueci a senha | Must | 008, 194 | S |
| 16 | WB-050 | Criar conta de lojista | Must | auth base | S |
| 17 | WB-150 | PaymentProvider e provedor simulado | Must | | S |
| 18 | WB-155 | Recebimento do lojista: ADR split vs. centralizado | Must | pesquisa | S |
| 19 | WB-153 | Webhooks seguros e reprocessamento | Must | 150 | S |
| 19a | WB-221 | Proteção contra senha adivinhada sem travar o dono | Must | 008 | S |
| 19b | WB-219 | Encerrar acesso na hora (revogação de sessão e socket) | Must | 008, 075 | S |
| 19c | WB-220 | Renovação de sessão tolerante a rede instável | Must | 008 | S |
| 19d | WB-222 | TOTP obrigatório para admin | Must | 100 | S |
| 19e | WB-223 | Painel admin em endereço próprio | Must | 100 | S |
| 19f | WB-224 | E-mail não confirmado: 1 pedido, limites e correção | Must | 006, 007, 023 | S |

### Onda 1: oferta (lojista, aprovação, catálogo)
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 20 | WB-051 | Onboarding: dados da loja e CPF/CNPJ | Must | 050, 118 | S |
| 21 | WB-052 | Onboarding: documentos | Must | 051 | S |
| 22 | WB-218 | Proteção e registro de acesso a documentos | Must | 052 | S |
| 23 | WB-053 | Onboarding: conta de recebimento | Must | 051, 155 | S |
| 24 | WB-103 | Fila de aprovação de lojas | Must | 052 | S |
| 25 | WB-054 | Acompanhar aprovação | Must | 052, 103 | |
| 26 | WB-104 | Suspender, reativar e editar loja | Must | 103 | |
| 27 | WB-055 | Perfil da loja | Must | 054 | S |
| 28 | WB-056 | Horários, feriados e pausa | Must | 055 | |
| 29 | WB-057 | Entrega pela Webag e tempo de preparo (**reescrita, DEC-036**; sem taxa/raio da loja) | Must | 055 | |
| 30 | WB-058 | Retirada na loja | Must | 055 | |
| 31 | WB-059 | Política de trocas | Must | 055 | |
| 32 | WB-060 | Criar e editar produto com fotos | Must | 054, 106 | S |
| 32a | WB-244 | Produto sem troca voluntária (DEC-037) | Must | 060, 106 | |
| 33 | WB-061 | Variações e estoque por variação | Must | 060 | |
| 34 | WB-062 | Preço e promoção com período | Must | 060 | |
| 35 | WB-064 | Pausar produto e estoque baixo | Must | 061 | |
| 36 | WB-063 | Seções da vitrine | Should | 060 | |
| 37 | WB-075 | Equipe e permissões | Must | 050 | S |
| 38 | WB-107 | Moderação de produtos | Must | 060 | |
| 38a | WB-225 | Limite de exposição da loja nova e alertas de risco | Must | 057, 067 (alerta: 198) | S |

### Onda 2: descoberta do cliente
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 39 | WB-035 | Sem conexão e erros (transversal) | Must | | |
| 40 | WB-001 | Definir onde estou | Must | 118 | S |
| 41 | WB-002 | Endereço por CEP com autocompletar | Must | 001 | S |
| 42 | WB-005 | Navegar sem login | Must | 001 | |
| 43 | WB-003 | Gerenciar endereços salvos | Must | 002, 006 | S |
| 44 | WB-115 | Banners e destaques | Must | 118 | |
| 45 | WB-011 | Home: banners e categorias | Must | 115, 106 | |
| 46 | WB-016 | Página da loja | Must | 055, 056, 057 | |
| 47 | WB-017 | Página do produto | Must | 060, 061, 062 | |
| 48 | WB-012 | Home: seções de lojas e produtos | Must | 011, 016 | |
| 49 | WB-013 | Buscar produtos e lojas | Must | 016, 017 | |
| 50 | WB-014 | Filtros e ordenação | Must | 013 | |
| 51 | WB-018 | Avaliações de loja e produto (exibição) | Must | 031 (dados) | |
| 52 | WB-020 | Carrinho | Must | 017 | |
| 53 | WB-021 | Aviso ao trocar de loja | Must | 020 | |
| 54 | WB-015 | Histórico de buscas | Should | 013 | |
| 55 | WB-004 | Região não atendida e lista de espera | Should | 118, 211 | S |
| 56 | WB-019 | Favoritos | Should | 008 | |
| 57 | WB-036 | Modo Retirada na home | Should | 012, 058 | |
| 58 | WB-032 | Perfil e dados pessoais | Must | 008 | S |

### Onda 3: transação (checkout, pagamento, pedido em tempo real)
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 59 | WB-111 | Comissões padrão e taxa de serviço | Must | 119 | |
| 60 | WB-105 | Comissão por loja e por categoria | Must | 111 | |
| 60a | WB-242 | Comissão transparente: "Você recebe R$ X", aviso de preço, onboarding (DEC-035) | Must | 060, 105 | |
| 60b | WB-236 | Tabela de taxa de entrega por região e faixa, mínimo e frete grátis globais (DEC-036) | Must | 118, 119 | S (dinheiro) |
| 61 | WB-151 | Mercado Pago: PIX | Must | 150, 155 | S |
| 62 | WB-152 | Mercado Pago: cartão tokenizado | Must | 150, 155 | S |
| 63 | WB-154 | Estorno total e parcial | Must | 151, 152 | S |
| 64 | WB-156 | Ledger: comissão, taxa e extrato | Must | 154, 105 | S |
| 64a | WB-238 | Ledger: taxa de entrega como receita da Webag e custo de logística (`application_fee`, L.2) | Must | 156, 236 | S |
| 65 | WB-158 | PIX tardio ou duplicado | Must | 151, 154 | S |
| 66 | WB-157 | Conciliação diária | Must | 153 | S |
| 67 | WB-160 | Alternar simulado/real por .env + documentação | Must | 151-153 | S |
| 68 | WB-023 | Checkout: entrega ou retirada | Must | 020, 003, 005 | S |
| 68a | WB-237 | Checkout: taxa de entrega pela tabela (horário e pausa da logística) | Must | 023, 236 | |
| 68b | WB-249 | **Motor de ETA: faixa por loja e endereço, teto de 2 h e recálculo no pedido (DEC-053; E.1)** | Must | 236, 119, 057 | |
| 68c | WB-257 | Lojista informa o preparo (entra na faixa; DEC-053) | Must | 249, 057 | |
| 68d | WB-250 | Cliente: faixa de chegada na descoberta, loja, produto e sacola | Must | 249, 012, 016, 017, 020 | |
| 68e | WB-251 | Loja fora do alcance de 2 h (some da lista, aviso, bloqueio) | Must | 249, 004, 016 | |
| 69 | WB-024 | Pagar com PIX | Must | 023, 151 | S |
| 70 | WB-025 | Pagar com cartão de crédito | Must | 023, 152 | S |
| 71 | WB-026 | Retirada: código e instruções | Must | 023, 058 | |
| 72 | WB-190 | Registro de dispositivo e permissão de push | Must | 008 | S |
| 73 | WB-067 | Painel de pedidos em tempo real | Must | 050, 024, 025 | |
| 74 | WB-216 | Minimização de dados do cliente perante a loja | Must | 067 | S |
| 75 | WB-068 | Aceitar ou recusar pedido | Must | 067, 154 | |
| 76 | WB-069 | Atualizar status do pedido (**até "Pronto para coleta"**, DEC-036) | Must | 068 | |
| 76a | WB-229 | Lojista marca "Pronto para coleta" | Must | 068, 069 | |
| 76b | WB-231 | Admin: cadastro de motoboys | Must | 100 | S (dado pessoal) |
| 76c | WB-230 | Admin: área Logística, fila em tempo real e alerta | Must | 229, 100 | |
| 76d | WB-232 | Admin: atribuir motoboy e mensagem de WhatsApp | Must | 230, 231 | S (dado do cliente fora do sistema) |
| 76e | WB-233 | Admin: atualizar estados da entrega | Must | 232 | |
| 76f | WB-234 | Entrega não realizada: reentrega ou devolução à loja | Must | 233 | |
| 76g | WB-239 | Admin: custo por entrega e histórico | Must | 233 | |
| 76h | WB-255 | Admin: atraso na fila, "Em risco" e causa do atraso (DEC-053; substitui WB-230 C9; E.2) | Must | 249, 230, 233 | |
| 76i | WB-256 | Admin: lote de corridas por área (DEC-053; E.2) | Should | 232, 249 | |
| 77 | WB-027 | Acompanhar o pedido | Must | 024, 025, 069 | |
| 77a | WB-235 | Cliente: acompanhar a entrega e receber avisos | Must | 233, 027, 191 | |
| 77b | WB-252 | Pedido: faixa gravada e atualizada conforme o status (DEC-053) | Must | 249, 027, 235 | |
| 77c | WB-253 | Atraso: aviso ao cliente e cancelamento sem custo (a válvula de saída da promessa) | Must | 252, 255, 028, 154 | S (dinheiro: estorno) |
| 78 | WB-191 | Notificações de pedido ao cliente | Must | 190, 027 | |
| 79 | WB-192 | Alertas de pedido ao lojista | Must | 067 | |
| 80 | WB-028 | Cancelar pedido | Must | 027, 154 | |
| 81 | WB-029 | Falar com a loja pelo WhatsApp | Must | 055 | |
| 82 | WB-030 | Meus pedidos e pedir de novo | Must (pedir de novo: Should) | 027 | |
| 83 | WB-070 | Item indisponível: estorno parcial | Should | 068, 154 | |
| 84 | WB-071 | Imprimir comanda | Should | 067 | |
| 85 | WB-072 | Histórico de pedidos (lojista) | Must | 067 | |
| 85a | WB-226 | Código de entrega do cliente (flag; **recomendo subir para Must e ligar por padrão**, o risco agora é o motoboy, `prd/logistica.md`) | Should | 233, 027 | S |
| 85b | WB-240 | Admin: relatórios de logística (margem, falhas, a pagar por motoboy) | Should | 239 | |
| 85c | WB-254 | Compensação por atraso (padrão: entrega grátis no próximo pedido) `[HIPÓTESE]` | Should | 253, 116 | S (cupom e dinheiro) |
| 85d | WB-258 | Admin: parâmetros do ETA, prévia e relatório de prazo | Should | 249, 119, 240 | |

### Onda 4: pós-venda, dinheiro e gestão
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 86 | WB-031 | Avaliar loja e produto | Must | 027 | |
| 86a | WB-246 | Tabela de medidas no produto | Should | 060, 017 | |
| 86b | WB-247 | "Como vestiu?" na avaliação | Should | 031 | |
| 87 | WB-074 | Responder avaliações | Should | 031 | |
| 88 | WB-073 | Cupons próprios | Should | 020 | |
| 89 | WB-116 | Cupons da plataforma | Must | 022 | |
| 90 | WB-022 | Cupom no carrinho | Must | 020, 073, 116 | |
| 91 | WB-170 | Pedir troca no app | Must | 027, 059 | S |
| 92 | WB-171 | Acompanhar a troca | Must | 170 | |
| 93 | WB-172 | Loja: fila de trocas e decisão | Must | 170, 075 | |
| 93a | WB-243 | Troca na loja (grátis, código da troca) | Must | 170, 172 | |
| 94 | WB-173 | Recebimento e inspeção do item (coleta é da logística) | Must | 172, 241 | |
| 94a | WB-241 | Coleta e reentrega de troca na fila de Logística | Must | 230, 233, 172 | |
| 95 | WB-174 | Resolução: reposição ou reembolso | Must | 173, 154 | |
| 95a | WB-245 | Diferença de preço na troca | Should | 174, 154 | S |
| 96 | WB-175 | Taxa de troca (coleta e reentrega; tabela do admin) | Must | 170, 154, 236 | S |
| 97 | WB-178 | Arrependimento (CDC art. 49) | Must | 170 | |
| 98 | WB-177 | Prazos automáticos das trocas (SLA de 24 h e aprovação automática) | Must | 172 | |
| 98a | WB-248 | Relatório de trocas por loja e categoria | Should | 177, 239 | |
| 99 | WB-193 | Notificações de troca | Must | 170 | |
| 100 | WB-037 | "Não recebi meu pedido" | Must | 027 | |
| 101 | WB-108 | Pedidos: visão geral e filtros (admin) | Must | 067 | |
| 102 | WB-109 | Intervir no pedido: cancelar e estornar | Must | 108, 154 | S |
| 103 | WB-110 | Mediar trocas e disputas | Must | 172, 037 | |
| 104 | WB-176 | Contestar recusa e mediação (cliente) | Must | 171, 110 | |
| 105 | WB-076 | Financeiro do lojista: resumo, a receber, repasses | Must | 156 | S |
| 106 | WB-077 | Extrato exportável | Should | 076 | |
| 107 | WB-078 | Painel inicial do lojista | Must | 067 | |
| 108 | WB-112 | Repasses (admin) | Must | 156 | S |
| 109 | WB-113 | Conciliação com o provedor (admin) | Must | 157 | |
| 110 | WB-102 | Usuários: busca, bloqueio e senha | Must | 100 | S |
| 111 | WB-159 | Chargeback | Should | 153 | S |
| 112 | WB-033 | Meus cupons | Should | 022 | |
| 113 | WB-034 | Ajuda e suporte | Should | 119 | |

### Onda 5: conformidade, gestão e acabamento
| # | ID | História | P | Depende de | TM |
|---|---|---|---|---|---|
| 114 | WB-212 | Exportar meus dados | Must | 032 | S |
| 115 | WB-213 | Excluir conta no app | Must | 032 | S |
| 116 | WB-214 | Excluir conta pela web | Must | 213 | S |
| 117 | WB-215 | Retenção e anonimização | Must | 213 | S |
| 118 | WB-217 | Canal do titular e encarregado | Must | 117 | |
| 119 | WB-196 | Preferências e consentimento de marketing | Must | 211 | S |
| 120 | WB-038 | Denunciar avaliação, produto ou loja | Must | 124 | |
| 121 | WB-124 | Moderação de avaliações e denúncias | Must | 038 | |
| 122 | WB-122 | Relatórios operacionais | Must | 108 | |
| 123 | WB-114 | Relatórios financeiros exportáveis | Should | 156 | |
| 124 | WB-125 | Painel inicial do admin | Should | 122 | |
| 125 | WB-065 | Importar produtos por planilha | Should | 060, 061 | S |
| 126 | WB-066 | Ação em massa | Should | 064 | |
| 127 | WB-121 | Modo manutenção | Should | 120 | |
| 128 | WB-195 | Central de notificações no app | Should | 191 | |
| 129 | WB-197 | Push segmentado pelo admin | Should | 196, 118 | S |
| 130 | WB-198 | Alertas ao admin | Should | 123 | |
| 131 | WB-199 | Carrinho esquecido | Could | 196 | |
| 132 | WB-010 | Login Google e Apple (preparado, flag desligada) | Could | 008, 120 | S |
| 133 | WB-079 | Segurança de acesso do lojista (2FA opcional) | Should (era Could; SEC-015) | 050 | S |
| 133a | WB-227 | Ajuda do lojista e diagnóstico dos alertas (tela AJ2) | Should | 067, 192, 034 | |
| 133b | WB-228 | Admin: meu perfil e segurança (tela AC6) | Must | 100, 222, 219 | S |
| 134 | WB-161 | Segundo adaptador de pagamento | Won't (1.0) | 150 | |

Observações de dependência (DEC-035/036/037): WB-236 (tabela de taxa) precisa estar pronta antes de WB-237, WB-238 e WB-175; WB-229 a WB-234 e WB-239 formam um bloco que entrega a ponta a ponta "pronto, atribuir, coletar, entregar, custo"; WB-241 depende desse bloco e de WB-172; WB-243 (troca na loja) **não** depende da logística e pode sair antes; WB-246 e WB-247 só fazem sentido com WB-017 e WB-031; WB-245 tem contorno manual (reembolso e novo pedido). Observações anteriores: WB-219 a 224 não bloqueiam o início de outras histórias, mas WB-219/220/221/222/223 precisam estar prontas antes de G4 (requisitos G4 do Security: SEC-004, 010, 011, 015, 082). WB-225 depende de WB-198 apenas para o alerta (o limite funciona sem ele). WB-038 e WB-124 são um par (cliente denuncia, admin trata) e devem ir na mesma sprint, antes de G5 (exigência de lojas de apps para conteúdo de usuário). WB-213 e WB-214 também bloqueiam G5. WB-155 (ADR) precisa estar decidido **antes** de WB-053, WB-151 e WB-152. WB-018 mostra avaliações vazias até WB-031 existir.

## 4. Cobertura do brief (rastreabilidade)

| Brief | Funcionalidade | Histórias |
|---|---|---|
| §3.1 | Entrada sem fricção, cadastro completo, confirmação por código, esqueci a senha, login Google/Apple preparado | 005, 006, 007, 008, 009, 010, 219 a 221, 224 |
| §6 (segurança) | Admin com 2FA e origem própria; limite de loja nova; código de entrega | 222, 223, 225, 226 |
| §3.1 | Endereço: localização, CEP, vários endereços, só lojas que entregam | 001, 002, 003, 004, RN-03 |
| §3.1 | Início: banners, categorias, perto, ofertas, mais vendidos, lojas novas | 011, 012, 115 |
| §3.1 | Busca, filtros (categoria, preço, distância, grátis, avaliação, aceita troca), histórico | 013, 014, 015 |
| §3.1 | Loja e Produto (galeria, variações, estoque, promoção, avaliações) | 016, 017, 018 |
| §3.1 | Carrinho (1 loja, aviso, cupom, resumo) | 020, 021, 022 |
| §3.1 | Checkout (entrega/retirada, PIX com QR/copia e cola/contagem, cartão) | 023, 024, 025, 026 |
| §3.1 | Pedido em tempo real, push, WhatsApp | 027, 028, 029, 037, 190, 191 |
| §3.1, §9 | Trocas "Retira Troca" (3 tipos, taxa só após aprovação, troca na loja grátis, SLA 24 h, medidas e "como vestiu") | 170 a 178, 243 a 248, 059, 172 a 174 |
| §9 | Logística da Webag (pronto para coleta, fila, motoboys, WhatsApp, estados, taxa de entrega, custo, relatórios, coleta de troca) | 229 a 241, 057, 069 |
| §9 | Comissão visível ao lojista ("Você recebe R$ X") | 242, 060 C8, 105, 111 |
| §3.1 | Conta: pedidos, favoritos, endereços, cupons, notificações, dados, ajuda, exportar, excluir | 030, 019, 003, 033, 195, 032, 034, 212, 213 |
| §3.1 | Avaliação | 031 |
| §3.2 | Cadastro e onboarding com aprovação | 050 a 054 |
| §3.2 | Configuração (perfil, horários, pausa, raio, taxa, mínimo, grátis, retirada, WhatsApp, trocas) | 055 a 059 |
| §3.2 | Catálogo (fotos, variações, estoque, promoção, seções, planilha, massa) | 060 a 066 |
| §3.2 | Pedidos (alerta, aceitar/recusar, status, comanda, histórico) | 067 a 072 |
| §3.2 | Trocas, cupons, avaliações, equipe | 172 a 174, 073, 074, 075 |
| §3.2 | Financeiro e painel inicial | 076, 077, 078 |
| §3.3 | Usuários e perfis | 100, 101, 102 |
| §3.3 | Lojas (aprovação, suspensão, edição, comissão por loja) | 103, 104, 105 |
| §3.3 | Catálogo da plataforma e moderação | 106, 107, 124 |
| §3.3 | Pedidos e trocas (intervir, estornar, mediar) | 108, 109, 110 |
| §3.3 | Financeiro (comissões, taxa de serviço, repasses, conciliação, relatórios) | 111, 112, 113, 114, 105 |
| §3.3 | Marketing e conteúdo (banners, destaques, cupons, push segmentado, termos) | 115, 116, 197, 117 |
| §3.3 | Regiões | 118 |
| §3.3 | Configurações (parâmetros, flags, manutenção) | 119, 120, 121 |
| §3.3 | Relatórios e auditoria | 122, 123 |
| §4 | Pagamentos (provedor, MP completo, split, simulado, .env/README) | 150 a 160 (161 Won't) |
| §6 | LGPD (consentimento, exportação, exclusão) | 210 a 218 |
| §5 | Estados (skeleton, vazio, erro, sem conexão) | 035 + estados em cada história (DoD) |

Itens do brief §7/§8 que **não** são histórias de usuário (devs/PM): seed, docker compose, CI, Dockerfiles, guia de deploy, README, testes de carga, capturas de tela. Requisitos do PO para o **seed de demonstração**: 4 cidades do DEC-009 com bairros reais de Francisco Morato e Franco da Rocha; 12 ou mais lojas fictícias de 6+ categorias (algumas fechadas, 1 pausada, 1 em análise, 1 suspensa, 1 sem troca); produtos com variações e estoque (alguns esgotados e em promoção vigente/vencida); pedidos em **cada** estado de RN-07; trocas em cada estado de RN-11; avaliações (inclusive loja "Nova" com menos de 3); cupons válidos, vencidos e esgotados; 1 divergência de conciliação; credenciais demo de cliente, lojista dono, lojista funcionário (só pedidos) e admin (um por perfil).

## 5. Cortes se o prazo apertar (ordem sugerida)
1. Could: WB-199, WB-010. Depois WB-079 e WB-226 (Should; WB-226 é a primeira a cair, e o risco de "entregue falso" passa a depender só de WB-225 e do estorno pelo admin).
2. Should de menor impacto: WB-195, WB-198, WB-066, WB-065, WB-071, WB-036, WB-019, WB-015, WB-033.
3. Should de gestão: WB-125, WB-121, WB-114, WB-077, WB-063.
4. Nunca cortar sem decisão do fundador: segurança de acesso (219-225, exigência de G4 do Security), tudo em LGPD (210-218), exclusão de conta, denúncia (038/124), pagamentos (150-158, 160), arrependimento (178), auditoria (123), minimização (216). São requisitos de lei, de loja de apps ou de dinheiro.

## 6. Fase 2 (fora da 1.0; modelo de dados preparado)

Sem Gherkin até entrarem no roadmap. Cada épico só entra com o **gatilho** de evidência.

### 6.1 Entregador (WB-300 a 309): app do motoboy, despacho automático e rastreio
- **Atualização 2026-11-19 (DEC-036):** o que era "frota Webag" **entrou na 1.0 sem app**: a Webag já despacha (admin, WhatsApp), cobra a taxa de entrega e coleta as trocas (WB-229 a WB-241). **Ficam na fase 2:** app ou link do motoboy, despacho automático, rastreio e pagamento ao motoboy dentro do sistema.
- **Hipótese:** o despacho manual por WhatsApp não aguenta o volume e o cliente quer rastreio. **Gatilho:** > 15 entregas por hora no pico, tempo de atribuição p90 > 10 min por 2 semanas, ou > 20% de reclamação "cadê meu pedido".
- Histórias previstas: WB-300 cadastro e aprovação do entregador (com documentos, CNH, curso de motofrete); WB-301 app ou página do motoboy com link e token (disponibilidade, receber corrida); WB-302 despacho por proximidade (PostGIS); WB-303 rastreio em tempo real para o cliente; WB-304 prova de entrega (código/foto); WB-305 pagamento ao motoboy e conciliação no sistema (**a taxa de entrega Webag e o custo já existem na 1.0**); WB-306 aceite da corrida de troca pelo motoboy; WB-307 regras de recusa/timeout; WB-308 painel de despacho com mapa; WB-309 seguro/incidentes.
- **Modelo de dados (1.0, DEC-036 já usa):** `entrega` separada do `pedido` (tipo: entrega, coleta de troca, reentrega de troca; status de RN-18; motoboy; custo; pago_em); `entregador` como papel de usuário; `posicao_entregador` (série temporal); `despacho` (oferta, aceite, recusa); `ator` nos eventos de pedido já aceita "entregador". O estado SAIU_PARA_ENTREGA e a prova de entrega permanecem compatíveis.
- Riscos: custo operacional, regime trabalhista do entregador (e Lei 12.009/2009), disputa de entregadores com iFood/aiqfome (Saipos), seguro. **Esses riscos já valem na 1.0** (a Webag contrata motoboys), ver `prd/logistica.md`.

### 6.2 Programa de pontos (WB-310 a 314)
- **Hipótese:** pontos aumentam recompra em 30 dias. Gatilho: recompra < 25% após 90 dias do piloto (HIP-043) e dados de densidade suficientes.
- Previstas: WB-310 acúmulo por pedido ENTREGUE; WB-311 saldo e extrato de pontos; WB-312 resgate como desconto; WB-313 expiração e regras no admin; WB-314 estorno de pontos em cancelamento/troca.
- **Modelo preparado:** `carteira_pontos` com livro-razão append-only (cliente, pedido, tipo, pontos, expira_em); `regra_pontos` parametrizável; ligação opcional com `cupom`.
- Riscos: custo do benefício (quem paga: loja ou Webag), passivo contábil, fraude.

### 6.3 Assinatura (WB-320 a 324)
- **Hipótese:** assinatura de frete grátis (estilo clube) fideliza. Gatilho: frete é o maior motivo de abandono no checkout.
- Previstas: WB-320 planos no admin; WB-321 assinar e pagar recorrente; WB-322 benefício de frete grátis/cupom mensal; WB-323 cancelar assinatura (sem fricção, regra do CDC); WB-324 repasse do custo do frete grátis (quem arca).
- **Modelo preparado:** `plano`, `assinatura` (cliente, plano, status, próximo_ciclo), `beneficio` aplicável no cálculo de frete/cupom (RN-04, RN-09).
- Riscos: cobrança recorrente exige provedor com suporte e regras de cancelamento; **o frete agora é receita da Webag (DEC-036)**, então o custo do benefício é da Webag (uma assinatura de frete grátis vira subsídio direto; a margem de logística da WB-240 mostra quanto custa).

### 6.4 Chat interno (WB-330 a 334)
- **Hipótese:** chat reduz o desvio para WhatsApp e dá prova nas disputas. Gatilho: > 30% das disputas sem evidência de conversa.
- Previstas: WB-330 conversa cliente-loja por pedido; WB-331 anexos de imagem; WB-332 suporte Webag na conversa; WB-333 moderação e denúncia; WB-334 notificações de mensagem.
- **Modelo preparado:** `conversa` (vinculada a pedido ou troca), `mensagem` (autor, tipo, anexo, lida_em), `participante`.
- Riscos: LGPD (conteúdo livre), moderação, custo de mídia; na 1.0 o canal é o WhatsApp da loja (WB-029).

### 6.5 Depois (sem evidência ou fora do brief; não são fase 2 comprometida)
| Item | Por que não agora | Sinal para reavaliar |
|---|---|---|
| Pagamento na entrega (dinheiro/maquininha) | Fora do brief (§4); some a comissão e abre desvio. **2026-12-25: entra só como modo de teste na v1.2 (§11, WB-400), por pedido do fundador; maquininha segue fora** | > 20% de lojas citam como barreira (V6) |
| Cartão salvo | Escopo de segurança maior; PIX domina | Recompra por cartão relevante |
| Agendamento de entrega | Amplia estados e horários | Pedido fora do horário é frequente |
| Segundo provedor (Pagar.me/Asaas) | Sem vantagem comprovada | Taxa de aprovação MP baixa ou KYC bloqueando lojas |
| NFS-e da comissão / nota do produto no app | Fiscal do fundador/lojista | Exigência do contador ou da prefeitura |
| SMS/WhatsApp para código e alertas | Custo por envio (DEC-003) | Lojistas perdendo pedido por falta de alerta |
| Mais de uma loja por dono | HIP-031 | Dono com filiais |
| Indicação, avaliações com foto, lojas favoritas por bairro | Sem evidência | Dados de retenção |
| Registro de incidentes de segurança no admin | Processo é do security | Após threat model |
| Exigir CNPJ acima de um faturamento | Fiscal | Parecer do contador |
| **Cortados em 2026-11-19 (DEC-060 a DEC-065), com gatilho de volta:** | | |
| Lista de espera por região (WB-004 C2 a C4, segmento no WB-197; F8) | O piloto não depende dela; o evento `region_not_served_shown` mede a demanda sem dado pessoal | Mais de 50 aberturas por semana em região fora da área, ou decisão de abrir a região |
| Cupom da plataforma com alvo por cidade, categoria ou loja; alerta de autoconsumo (DT-059) | Teto de usos limita o custo; o relatório mostra usos por loja | 2 ou mais cidades ativas com campanhas diferentes; loja pede campanha |
| Exportação assíncrona por e-mail e 5 dos 7 CSV financeiros (DT-060) | 2 CSV cobrem o fechamento do piloto; 10 mil linhas é muito acima do piloto | Contador pede (J11) ou 1º 422 de volume em produção |
| Recibos de entrega do push (Expo receipts; DT-061) | O rótulo honesto resolve a métrica otimista | 1ª campanha acima de 1.000 destinatários |
| Estorno parcial da taxa de troca já paga (DT-062) | Caso raro; contorno = cancelar e pedir de novo | 3 casos por mês ou o suporte pedir |
| Botão "Encerrar loja" do lojista; exclusão de conta só com login social (DT-064) | Contorno pelo suporte; login social desligado | 3 pedidos de encerramento em um trimestre; ligar WB-010 |
| `Order.refund.expectedBy`, `CancelRequest.arrivesBy`, `cancelamento_resposta_min` no contrato, `earlier`, eventos em tempo real de atraso e de decisão (F3b, F5, F6b, F7) | Texto fixo por meio, nota da operação e polling (15 s / 60 s) bastam | Reclamação "cadê meu estorno" acima de 10% dos tickets de suporte; ou piloto mostrar atraso percebido tarde |

## 7. Decisões e pendências para CEO/fundador
| # | Assunto | Recomendação do PO | Onde |
|---|---|---|---|
| 1 | Brief: "a loja define se aceita troca" x CDC (arrependimento e defeito são direitos) | Loja define só a troca voluntária; piso legal fixo | HIP-017, RN-11 |
| 2 | Split do MP exige conta e KYC do lojista; centralizado pode ser atividade regulada | Preferir split; centralizado só com parecer jurídico | WB-155, `pesquisa-mercado.md` §6 |
| 3 | Pagamento só online (sem dinheiro/maquininha na entrega) | Manter na 1.0; medir no piloto | `pesquisa-mercado.md` §7 |
| 4 | Vendedor pessoa física (CPF) com habitualidade; NFS-e da comissão da Webag | Permitir (brief), termos transferem responsabilidade, consultar contador | HIP-031 |
| 5 | ~~Comissão padrão de 10%~~ → **15%** (exemplo do fundador, DEC-035) como seed `[HIPÓTESE]` | Confirmar o padrão com o fundador; validar em V1/V4 antes de fixar; comissão reduzida com vigência para as primeiras lojas (HIP-002). A comissão agora fica no teto do mercado (iFood 12% + 3,2%; ML 10 a 19%) sem a Webag ter tráfego | HIP-C01 |
| 6 | Textos de termos, privacidade, política de trocas; encarregado de dados | Minuta técnica do PO; revisão do fundador/jurídico antes de G5 | PRD LGPD |
| 7 | Lojista é painel web (não app): CLAUDE.md §2 ainda cita app para lojista | Seguir o brief; CEO atualizar CLAUDE.md | DEC-005 |
| 8 | CLAUDE.md §1 lista Cajamar; o brief e DEC-009 listam Campo Limpo Paulista | Seguir o brief | DEC-009 |
| 9 | Sem retenção no split (DEC-016), quem cobre o estorno quando o lojista não tem saldo? Teto de exposição da Webag | Decisão do fundador caso a caso, com teto; começar com loja nova limitada (WB-225) | `prd/pagamentos.md` WB-154 C8 |
| 10 | Valores de loja nova (R$ 500, 30 dias, 20 pedidos) `[HIPÓTESE]` | Validar com 5 lojas do piloto (V1/V4); parâmetros editáveis | WB-225 |
| 11 | Captcha de terceiro na 1.0 | Não; começar com atraso progressivo e step-up por e-mail | WB-221 |
| 12 | Termos do Lojista com cláusula de ressarcimento por pedido pago e não entregue | Jurídico/fundador antes de G5 | DEC-016 |
| 13 | **Economia da entrega:** taxa que cobre o motoboy (R$ 8 a R$ 18) x R$ 3 a R$ 8 que o cliente supostamente aceita (V2) | Cotar motoboys antes do piloto; revalidar V2; relatório de margem (WB-240); frete grátis desligado | HIP-L01, HIP-L02, `prd/logistica.md` |
| 14 | **Operação de logística de 1 pessoa**: horário, pausa e quem despacha | Definir `logistica_horario`; delegar a perfil de operação | HIP-L10, WB-230 C6 |
| 15 | **Motoboys: vínculo, Lei 12.009/2009, seguro, responsabilidade solidária (CDC art. 7º pu, 25 §1º, 34)** | **Parecer jurídico antes de contratar ou pagar qualquer motoboy** (DEC-003) | `prd/logistica.md` §Riscos |
| 16 | **Arrependimento domina a troca por tamanho** (grátis ao cliente, 5 vezes mais caro à Webag) | Manter honesto e visível; tornar a troca mais atraente; medir | `prd/trocas.md` §Economia |
| 17 | **Revisão jurídica dos textos e regras de troca** (frete de devolução, reembolso "de imediato", 90 dias, itens sem arrependimento, taxa de coleta, aprovação automática, solidariedade do marketplace) | Fundador/advogado antes do G5; lista em `prd/trocas.md` §Perguntas | DEC-037 |
| 18 | Quem arca com o custo da coleta em defeito e arrependimento | Webag absorve na 1.0 (DEC-016: sem desconto da loja); cobrança da loja só por cláusula | `prd/trocas.md` |
| 19 | NFS-e e tributos sobre taxa de entrega, taxa de troca e comissão | Contador do fundador | `prd/pagamentos.md` |
| 20 | Falha de entrega por culpa do cliente: cobrar a taxa? | Hoje estorno total; mudar só com parecer jurídico | WB-234 C3 |
| 21 | `application_fee` com taxa de entrega e taxa de troca em conta da Webag viáveis no split do MP? | backend-dev (sandbox, ADR) | L.2, T.2 |
| 22 | **DEC-053: o teto de 2 h vale para a estimativa (como está no texto e no código) ou para o fim da faixa?** Com folga de 15 min, a primeira deixa a faixa chegar a 135 min e "até 2 h" fica falso | **Fim da faixa**: alcance cai de ~10,9 para ~9,0 km com os padrões; backend ajusta E.1 | RN-19 item 2 |
| 23 | **DEC-053: compensação em atraso:** tipo (entrega grátis no próximo pedido, cupom de R$ 10 ou nenhuma), valor, tolerância (15 min) e quem arca | Entrega grátis no próximo pedido, tolerância de 15 min, custo da Webag; ver limite do cupom em reais (WB-022 C7) | HIP-E04, HIP-E05, WB-254 |
| 24 | **DEC-053: horário de operação da logística:** a promessa de 2 h só existe com a operação aberta; o que fazer com pedido perto do fechamento (bloquear ou agendar)? | Bloquear a entrega quando o fim da faixa passa do fechamento; agendar fica fora da 1.0 | HIP-E08, RN-19 item 2 |
| 25 | **DEC-053: cobrar mais por distância?** A tabela de taxa já escala por faixa (R$ 8 a R$ 18); com a promessa de 2 h, entregas longas ficam mais caras e mais lentas | Manter a tabela; cotar motoboys por faixa antes do piloto (item 13); sem taxa por minuto de espera | HIP-L01, HIP-E03 |
| 26 | **DEC-053: copy "Chega em até 2 h" em lojas de apps, landing e deck antes de medir** | Só usar depois de 95% das entregas do piloto em até 2 h; revisão jurídica (J14) | HIP-E09, `decisoes.md` J14 |

## 8. Aceite do PO (como vou validar)
Uma história só é aceita se: (1) todos os critérios Dado/Quando/Então do PRD passam, incluindo erro, vazio e limites, verificados pelo QA; (2) DoD da skill `definicao-de-pronto` cumprida; (3) valores numéricos batem com `regras-de-negocio.md`; (4) eventos de analytics do PRD instrumentados. Recuso com motivo objetivo apontando o critério (ex.: "WB-068 C4: timeout de 10 min não cancelou o pedido").

### 8.1 Aceite do PO, rodada 2026-11-19 (base: `docs/qa/relatorios/onda-7-reverificacao.md`)
Aceite **funcional, pela API real**. Não cobre: aparelho real e Mercado Pago real (G4-5, G4-6, fundador), code review (tech-lead) nem parecer do Security, que seguem com os donos. "Aceita" = critérios testados passam; a pendência listada não bloqueia a história, mas bloqueia o G4 se for Must.

| História | Veredito | Evidência e pendência |
|---|---|---|
| WB-028 Cancelar pedido (BUG-011, 012, 013) | **Aceita** | Estorno total, estoque, idempotência. Pendência: prazo do estorno por meio na tela = WB-259 |
| WB-026 C3 Retirada não feita em 48 h (BUG-014) | **Aceita (C3)** | Aviso 24 h antes uma vez e cancelamento com estorno e estoque; C1, C2, C4 não foram reverificados nesta rodada |
| WB-253 Atraso e cancelamento sem custo (C2, C3, C5) | **Aceita (API)** | Tolerância 14/16 min, antes e depois de SAIU, aceite automático, estorno com taxa. C4 foi reescrito (D5) e C10/C11 são novos: reaceitar no app |
| WB-254 Compensação (C1, C3, C4, C5) | **Aceita com pendência** | Cupom único, não vale em retirada, não nasce em cancelamento ou dentro da tolerância. Pendências: C7 (apagar o cupom não usado) e C8 (sem compensação por falha do cliente, SEC-177 já implementado; falta o teste de aceite do QA) |
| WB-249 e WB-251 (teto no fim da faixa 119/120/121; servidor recusa 422) | **Aceita com pendência** | C2 e C5 passam. WB-249 C7 (horário de fechamento): **recusada até o BUG-021**; validação de parâmetros: BUG-022 |
| WB-037 "Não recebi" (BUG-015, rotas) | **Recusada em C3** | A conclusão automática de 24 h não foi suspensa (BUG-020, decisão do CEO: corrigir) |
| WB-170 a 177 e WB-241 (troca: arrependimento, voluntária, aprovação automática, coleta, mediação) | **Aceita com pendência** | 11/11 na API. Pendências: WB-241 C7 a C9 (novo prazo e relógio pausado, DEC-062) e revisão jurídica J1 a J5 |
| WB-116 C8 e SEC-170 (primeira compra) | **Aceita com pendência** | Complemento do endereço e simultâneos barrados; teto obrigatório. Pendência: BUG-023 (cupom BEMVINDO10 do seed sem teto) |
| WB-230 C6 e pausa/horário da logística (BUG-016) | **Aceita com pendência** | Pausa, `LOGISTICS_CLOSED`, retirada segue. Domingo NÃO TESTADO; borda do fechamento = BUG-021 |
| WB-119 Parâmetros (BUG-017) | **Aceita com pendência** | 4 chaves alteram o comportamento; 2 só por teste automatizado; validação cruzada = BUG-022 |
| WB-213 e WB-214 Excluir conta (app/web) | **Aceita com pendência** | Fluxo A/B, arrependimento 72 h e SEC-168 testados. Pendências: app M.2 (código de 6 dígitos), Security repete B1/B2, SEC-166 para a Play, lacunas de DEC-063 (WB-215 C6 a C8) |
| WB-012 Home: seção "Mais vendidos" (BUG-018; HIP-032) | **Aceita** | Seis produtos de seis lojas pelo seed; vazio fora da região |

## 9. Status por história (revisão funcional final, 2026-11-19)
Base: leitura de código, OpenAPI e relatórios (sem executar). A matriz completa, com evidência por história, está em `docs/qa/relatorios/revisao-funcional.md` §2. **Toda história que não aparece abaixo está ACEITA** (104 de 178); as listadas estão ACEITA COM PENDÊNCIA (AP), NÃO ENTREGUE (NE), NÃO VERIFICADO (NV) ou FASE 2 (F2). Transversais: T1 aparelho real, T2 Mercado Pago real, T3 jurídico J1 a J16, T4 reteste do QA (BUG-019 a 025, SEC-175 a 180, seções W, X e Y).

### 9.1 Status das histórias que não estão aceitas
| Status | Histórias (motivo curto) |
|---|---|
| **NE, bloqueia o v1.0** | WB-023, 024, 025, 026, 261 (B1: a Sacola do app não abre o checkout); WB-102 (B4); WB-108 (B5); WB-113 (B3: sem tela) |
| **NE, Should** | WB-070, 073, 079, 121, 195, 198 (198 entra reduzida em B3; as demais propostas à fase 2) |
| **F2** | WB-004 C2 a C4, WB-010, WB-112, WB-161, WB-199 |
| **AP** | Cliente: 002, 004 (C1), 020, 022, 035, 037, 251, 253, 254, 259, 260. Lojista: 052, 053, 077, 078, 257. Admin: 109, 110, 111, 114, 116, 119. Logística: 230, 241, 242, 249, 255, 258, 262. Trocas: 170 (app só troca o 1º item), 246 (app sem tabela de medidas). Notificações: 190, 192 (B2). LGPD: 213, 214, 215. Segurança: 223 |
| **NV (sem caso de QA)** | Cliente: 034, 036, 038. Lojista: 071, 074, 227. Admin: 122, 124, 125. Pagamentos: 159. Logística: 256. Trocas: 245, 247, 248. Notificações: 196, 197. LGPD: 212, 217. Segurança: 228 |

### 9.2 Bloqueadores do v1.0 e o que paga por eles
| # | Bloqueador | Escopo mínimo (o resto é corte) | Dono |
|---|---|---|---|
| B1 | Compra no app inalcançável (`cart.tsx:174-181`) | `router.push('/checkout')` e teste da Sacola até o checkout | mobile-dev |
| B2 | Lojista sem aviso com o painel fechado (WB-192 C2/C3) | e-mail de pedido novo e de lembrete de aceite, sem dado do cliente; Web Push = fase 2 | backend-dev |
| B3 | Alertas de operação sem tela (WB-198, WB-113) | lista somente leitura de alertas abertos e contador no Início do admin | web (admin) |
| B4 | Sem Usuários no admin (WB-102) | busca, detalhe mascarado, bloquear e desbloquear com motivo; sem redefinir senha | backend-dev e web |
| B5 | Sem Pedidos no admin (WB-108, 109) | lista com filtros, detalhe com linha do tempo, cancelar e estornar; sem CSV, "Atenção" nem "Revelar" | backend-dev e web |
Ordem se o prazo apertar: B1, B2, B3, B4, B5 (o último a entrar). Correções pequenas junto: padrão de comissão 15%, tarifa do provedor no "Você recebe" (WB-242 C1), alcance mínimo de 3 km (HIP-P08), `troca_resposta_h` 6-72, parcelas lidas dos parâmetros, escolha do item na troca (WB-170), tabela de medidas no app (WB-246). Divergências e decisões: `revisao-funcional.md` §5 e DEC-070 a DEC-072.

## 10. v1.1 (proposta do PO, 2026-11-22; pedido do fundador)

Fontes: PRDs `docs/produto/prd/v1-1-cupons.md`, `v1-1-admin-e-paineis.md`, `v1-1-analises-lojista.md`, `v1-1-cadastro-rapido.md`, `v1-1-despacho-e-app-motoboy.md`, `v1-1-rastreio-e-notificacoes.md`. Pesquisa e decisões do fundador: `docs/produto/v1-1-pesquisa.md` (§11). Propostas de decisão: `decisoes.md` DEC-088 a DEC-101. **Os critérios de aceite em Gherkin estão em cada PRD, na história de mesmo ID** (o backlog indexa; não duplica). **Status vigente: ver §10.7 (W0.1) e §10.8 (DoR da R2, 2026-11-22).** A coluna "Status" das tabelas da §10.4 guarda o valor de origem ("Proposta") e **não** é mais atualizada; a §10.7 é a fonte. Em 2026-11-22 as specs de tela e o threat model existem (`design/telas/v1-1-*.md`, `seguranca/threat-model-v1-1.md`); faltam a estimativa dos devs e o contrato OpenAPI (a definir pelo backend-dev na onda x.1).

### 10.1 IDs e o que muda no que já existia
- **Faixa usada: WB-340 a WB-399.** WB-300 a WB-334 seguem **reservados à fase 2** (§6.1 a §6.4); o pedido citava "WB-3xx" e esses números já estavam ocupados. Faixas: cupons 340-349; admin e painéis 350-359; análises 360-369; cadastro 370-379; despacho e app do motoboy 380-389; rastreio e notificações 390-399.
- **Absorvidas:** WB-073 (cupons próprios) -> WB-346; WB-301 (app/página do motoboy) -> WB-383 a 387; WB-303 (rastreio) -> WB-392 a 395; WB-308 (painel de despacho com mapa) -> WB-380, 381, 388; WB-192 C2 (Web Push do lojista, cortado na DEC-071) -> WB-397; DT-059 (alerta de autoconsumo, DEC-060) -> WB-344 C7.
- **Continuam na fase 2:** WB-300 (cadastro com documentos), WB-302 (despacho automático), WB-304 (prova por foto), WB-305, 306, 307, 309; WB-310 a 334. Cada um com o gatilho dos PRDs (seção "Fora do escopo").
- **Muda em regra existente (aplicar ao aprovar a decisão indicada):** WB-060 C1 descrição opcional (DEC-094; **já reescrita em `prd/lojista.md` em 2026-11-22, com a flag `descricao_obrigatoria` por categoria, DEC-106**); RN-07, RN-18, RN-19 (a loja confirma a saída; MOTOBOY_NA_LOJA; `deliveredAt` pelo app; ETA ao vivo informativo; DEC-099); RN-09 (fontes de custo, DEC-088 e DEC-089); RN-13 (matriz do admin, DEC-090).

### 10.2 Priorização (RICE por módulo)
Alcance em pessoas por mês no piloto `[HIPÓTESE; sem dado]`; esforço em pessoa-semana `[estimativa do PO; devs confirmam]` mais horas do fundador; confiança 50% sem fonte, 80% com respaldo no brief. Notas individuais dos devs e do CEO ainda não existem; este quadro é a minha, para discussão.

| Módulo | Alcance | Impacto | Conf. | Esforço | RICE | Premissa e leitura |
|---|---|---|---|---|---|---|
| Cupons por fonte (WB-340 a 349) | 1.500 clientes | 1 | 50% | 4 | 188 | Alavanca de crescimento; depende de F2 e F4 |
| Rastreio, OK da loja e notificações (390 a 399) | 1.000 | 2 | 50% | 8 | 125 | O "cadê meu pedido" ainda não foi medido |
| Despacho com rota e link (380 a 382, 388) | 600 entregas | 1 | 50% | 3 | 100 | Custo zero; antecede o app |
| App do motoboy (383 a 387, 389) | 600 entregas | 1 | 50% | 6 | 50 | Gatilho do §6.1 não medido; jurídico bloqueia |
| Admin: gestão de lojas (350 a 355) | 33 | 2 | 80% | 3 | 18 | Brief §3.3; ativa lojas por concierge |
| IA de cadastro (378, só interface e fake) | 30 lojas | 0,25 | 30% | 1 | 2 | Real fica fora (F8) |
| Cadastro rápido (370 a 377, 379) | 30 lojas | 2 | 50% | 5 | 6 | **Liga a hipótese principal** (lojas vendem aqui) |
| Módulo Análises do lojista (364 a 368) | 10 lojas | 1 | 30% | 3 | 1,0 | Sem evidência de disposição a pagar (HIP-A1) |
| Coleta e análise de acessos do admin (360 a 363, 369) | 3 admins | 1 | 50% | 4 | 0,4 | Piso de LGPD; alimenta o resto |
| Painel de gráficos (356 a 359) | 3 admins | 1 | 50% | 5 | 0,3 | Presets antes do construtor |

**Como ler.** O RICE favorece o que atinge muitos clientes e pune o que atinge 3 admins ou 30 lojas, mesmo quando o item **destrava** a hipótese principal. Por isso **cadastro rápido e admin de lojas sobem na ordem pela dependência** (sem loja com produto não há pedido, e o cupom e o rastreio não têm o que acelerar), não pela nota. O que o RICE mostra de útil: **o app do motoboy e o módulo pago são os itens de pior retorno e maior risco**; ficam depois, com gatilho.

**Piso (não competem por nota nem são cortados; marcados "piso" na §10.4, 13 histórias):** WB-343 (adesão da loja), 344 (antifraude), 347 (composição do preço, Portaria Senacon 61/2026), 352 e 355 (permissão e auditoria), 360, 361, 363 e 369 (LGPD da medição), 379 (a meta de 60 s precisa ser medida), 389, 395 e 399 (privacidade do motoboy e do rastreio), mais a revisão jurídica J22 a J27.

### 10.3 Releases (ordem sugerida, o que depende do quê)
Esforço total `[HIPÓTESE]`: ~39 pessoa-semana + horas do fundador (aparelho real, 5 entrevistas, 3 pareceres, cotação de motoboys). O fundador é o gargalo (RICE: esforço inclui as horas dele).

| Release | Conteúdo | Valor | Depende de | Pronto quando |
|---|---|---|---|---|
| **R0 (em paralelo, sem código)** | Pareceres J22 a J27; cotação de 3 a 5 motoboys; 5 entrevistas (disposição a pagar pelas Análises, EAN, como usam cupom nos apps); decisões F1 a F17 (`pesquisa` §11); spikes L5, L6, L9 | Evita construir o que o jurídico ou o mercado barram; **J22 vale também para o v1.0 (G5)** | Fundador, advogado | Tabela de decisões respondida |
| **R1 Oferta e controle** | Cadastro rápido: 370, 371, 372, 379, depois 374, 375, 376, 377. Admin: 350, 351, 352, 353, 355 (e 354). Coleta anônima de acessos **em staging**: 360, 361, 363, 369 (liga em produção só após J24) | Ativa lojas (a oferta é o gargalo); o admin cadastra pelo lojista; os dados começam a acumular | R0 (J24 para ligar a coleta); DoR dos itens | Teste de usabilidade com mediana <= 60 s; lojas com 1º produto em 24 h >= 80% |
| **R2 Crescimento** | Cupons: 340, 341, 342, 343, 344, 345, 347, 349 (depois 346, 348). Admin: 356, 357 (painéis prontos), 362a (acessos; o funil 362b sai da R2 e volta com a R1.4, DEC-138), 373 (EAN base própria). 367 (porta falsa) | Alavanca de aquisição com custo limitado; o fundador enxerga o negócio | F1 a F4 e J22, J23; R1 (coleta e permissões) | Nenhuma campanha estoura orçamento; 0 desconto sem adesão; relatório confere com o ledger |
| **R3 Entrega assistida** | 381, 382 (rota e link), 380 (mapa), 390 e 391 (OK da loja e estados, com a operação marcando pelo motoboy via WhatsApp), 396 (parte loja e admin), 397 (Web Push do lojista), 358 e 359 (construtor) | Mais entregas por hora, loja sabe o que fazer, **a custo zero** (heurística, link, Protomaps) | Spike L5 (mapa próprio); F11, F12 | Operação monta lote em <= 90 s; OK da loja com mediana <= 2 min |
| **R4 App do motoboy e rastreio** | 383, 384, 385, 386, 387, 389 e 388; 392, 393, 394, 395, 399, 398, 396 (parte cliente) | Rastreio ao vivo, `deliveredAt` exato, menos trabalho manual | **J8 e J26 (bloqueiam)**, F10, F16; R3; aparelho real | >= 90% das corridas fechadas pelo app; bateria <= 12% por hora |
| **R5 Análises pagas e IA** | 364, 365, 366, 368; 378 (interface e fake) | Receita nova e valor ao lojista | RN-A8 (8 semanas de dado, 5 lojas com 100 visitas), F5, F6; porta falsa com interesse | >= 3 lojas aceitam pagar após o teste |

**Por que não a ordem do pedido (cupons primeiro).** Cupom sem loja com catálogo é custo sem retorno; o gatilho do app do motoboy (> 15 entregas por hora) não foi medido; e as Análises dependem de dado que só começa a existir com a coleta. Mantive a **coleta cedo** (R1, em staging) porque cada semana sem coletar é dado perdido para o R5. **Custo de oportunidade:** antecipar o app do motoboy (R4) para antes do R2 tira ~6 pessoa-semana dos cupons e do admin e adia a ativação de lojas; só faz sentido se o piloto mostrar o gatilho do §6.1 ou se o fundador o exigir (decisão dele, com o risco jurídico J8 à vista).

**Se o prazo apertar (ordem de corte):** 1. R5 inteira; 2. construtor (358, 359); 3. R4 (ficar com localização pelo WhatsApp e a operação marcando etapas); 4. 346, 348, 354, 365; 5. 380 (mapa). **Nunca cortar** o piso do §10.2.

### 10.4 Histórias do v1.1
Formato: `WB-### | história | persona | método e nota | MoSCoW | release | dependências | status | fonte`. "RICE-x" remete ao módulo da §10.2; "piso" não tem nota.

**Cupons (`prd/v1-1-cupons.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-340 | Admin cria campanha com fonte de custo (Webag, Loja, Dividido, Autofinanciado) | Admin | RICE-cupons 188 | Must | R2 | WB-116, WB-119; F1 | Proposta | Fundador 2026-11-22 |
| WB-341 | Motor divide o desconto e aplica os tetos (margem, `application_fee`, "faltam R$ X") | Admin, cliente | RICE-cupons | Must | R2 | WB-340, WB-238; F2, F4 | Proposta | RN-09, RN-10 |
| WB-342 | Orçamento total e diário e usos, com reserva atômica | Admin | RICE-cupons | Must | R2 | WB-341 | Proposta | SEC-155 |
| WB-343 | Adesão da loja à campanha (aceite, teto, saída; sem adesão tácita) | Lojista | piso (confiança) | Must | R2 | WB-340, WB-192; J27 | Proposta | `pesquisa` §1 |
| WB-344 | Antifraude (CPF, aparelho, endereço, velocidade) e "Suspeitos" | Admin | piso | Must | R2 | WB-341; Security | Proposta | SEC-170, DT-059 |
| WB-345 | Relatório de custo real por campanha | Fundador | RICE-cupons | Must | R2 | WB-341, WB-114 | Proposta | Fundador |
| WB-346 | Lojista cria cupom próprio (absorve WB-073) | Lojista | RICE-cupons | Should | R2 | WB-341, WB-343 | Proposta | WB-073 |
| WB-347 | Cliente vê origem e composição do desconto | Cliente | piso (Portaria 61/2026) | Must | R2 | WB-341, WB-023; J22 | Proposta | `pesquisa` §2.2 |
| WB-348 | Selo "de/por" só com preço de referência de 30 dias | Cliente, lojista | risco legal (CDC art. 37); se cortada, a loja não exibe percentual sem validação | Should | R2 | WB-062; J23 | Proposta | `pesquisa` §2.3 |
| WB-349 | Pausar, encerrar e alertas de campanha | Admin | RICE-cupons | Must | R2 | WB-340 | Proposta | Fundador |

**Admin e painéis (`prd/v1-1-admin-e-paineis.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-350 | Ficha 360 da loja no admin | Admin | RICE-admin 18 | Must | R1 | WB-104, WB-105 | Proposta | Brief §3.3 |
| WB-351 | Admin edita dados, horário, pausa e status (motivo, aviso, auditoria) | Admin | RICE-admin | Must | R1 | WB-350, WB-056 | Proposta | Fundador |
| WB-352 | "Ver como o lojista vê" (somente leitura; nível visualizador: nunca dado pessoal de cliente, CPF/CNPJ, comissão nem "Você recebe", nem em pedido ativo; C2 e C8 reescritos, C10 a C15 novos; DEC-119, DEC-120) | Suporte | piso | Must | R1 | WB-350; Security (SEC-206 bloqueia o G4; SEC-207 fechado no PRD); WB-108 (C14) | Proposta | Fundador; F15 |
| WB-353 | Admin edita catálogo e preços da loja | Operação | RICE-admin | Must | R1 | WB-350, WB-060, WB-061; J27 | Proposta | Fundador |
| WB-354 | Auditoria por loja e restaurar valor | Fundador | RICE-admin | Should | R1 | WB-353 | Proposta | WB-123 |
| WB-355 | Permissões por perfil nas ações novas | Admin | piso | Must | R1 | WB-100 | Proposta | RN-13 |
| WB-356 | Catálogo de métricas e dimensões | Fundador | RICE-painéis 0,3 | Must | R2 | WB-122 | Proposta | RN-15 |
| WB-357 | Painéis prontos com filtros globais | Fundador | RICE-painéis | Should | R2 | WB-356 | Proposta | Fundador |
| WB-358 | Construtor de widgets, salvar e duplicar painéis | Fundador | RICE-painéis | Should | R3 | WB-356 | Proposta | Fundador |
| WB-359 | Exportar widget, desempenho e proteção | Fundador | RICE-painéis | Should | R3 | WB-358 | Proposta | SEC-156 |

**Análises (`prd/v1-1-analises-lojista.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-360 | Aviso, controle e opt-out de medição no app | Cliente | piso (LGPD) | Must | R1 | WB-211; J24 | Proposta | `pesquisa` §3 |
| WB-361 | Coleta de eventos de navegação sem identificar o cliente | Webag | piso | Must | R1 | WB-360; J24; F7 | Proposta | DEC-073 |
| WB-362a | Admin: análise de acessos (10 lojas e 10 produtos, origem, cidade; PRD C1, C4 a C7) | Fundador | RICE-acessos 0,4 | Should | R2 (com seed; real só com `coleta_eventos`) | WB-361, WB-363, WB-356 | Proposta | Fundador |
| WB-362b | Admin: "só perfil" e funil (PRD C2, C3) | Fundador | RICE-acessos 0,4 | Should | **R1.4** (sai da R2, DEC-138) | WB-361 C11 (`checkout_started`), WB-363 C10 (`profile_only_sessions`) | Proposta | Fundador; review R2.1 S2 |
| WB-363 | Agregação, mínimo de 5 e retenção de 90 dias | Webag | piso | Must | R1 | WB-361 | Proposta | LGPD |
| WB-364 | Lojista: painel Análises (visitas, funil, origem) | Lojista | RICE-módulo 1,0 | Should | R5 | WB-363, WB-366 | Proposta | Fundador |
| WB-365 | Lojista: produto visto x vendido e horário de pico | Lojista | RICE-módulo | Should | R5 | WB-364 | Proposta | Fundador |
| WB-366 | Admin: ativar, testar e suspender o módulo por loja | Fundador | RICE-módulo | Should | R5 | WB-350; F5, F6 | Proposta | Fundador |
| WB-367 | Lojista: porta falsa do módulo | Fundador | HIP-A1 | Should | R2 | WB-078 | Proposta | `pesquisa` L3 |
| WB-368 | Origem por canal do link da loja | Lojista | RICE-módulo | Could | R5 | WB-361 | Proposta | Fundador |
| WB-369 | Direitos do titular e medição (exportar, excluir, opor) | Cliente | piso | Must | R1 | WB-217, WB-215 | Proposta | LGPD |

**Cadastro rápido (`prd/v1-1-cadastro-rapido.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-370 | Foto primeiro: cadastrar com 2 campos | Lojista | dependência da hipótese principal (RICE-cadastro 6) | Must | R1 | WB-060 | Proposta | Fundador; persona P2 |
| WB-371 | Rascunho automático e retomada | Lojista | idem | Must | R1 | WB-370 | Proposta | Fundador |
| WB-372 | Duplicar produto e variação | Lojista | idem | Must | R1 | WB-370 | Proposta | Fundador |
| WB-373 | Código de barras com a câmera (EAN, base própria) | Lojista | idem | Should | R2 | WB-370; F9 | Proposta | Fundador |
| WB-374 | Grade tamanho x cor | Lojista | idem | Should | R1 | WB-061, WB-375 | Proposta | Fundador |
| WB-375 | Modelos por categoria | Lojista | idem | Should | R1 | WB-106 | Proposta | Fundador |
| WB-376 | Colar texto do WhatsApp e importar planilha melhorada | Lojista | idem | Should | R1 | WB-370, WB-065 | Proposta | Fundador |
| WB-377 | Edição em massa tipo planilha | Lojista, funcionário | idem | Should | R1 | WB-066 | Proposta | Fundador |
| WB-378 | Adaptador de IA de visão (fake por padrão) | Lojista | RICE 2 | Could | R5 | WB-370; F8, J25 | Proposta | Fundador |
| WB-379 | Medição do tempo de cadastro e roteiro do teste | PO | piso (meta) | Must | R1 | WB-370 | Proposta | Fundador |

**Despacho e app do motoboy (`prd/v1-1-despacho-e-app-motoboy.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-380 | Admin: mapa da fila e atribuição visual | Operação | RICE-despacho 100 | Should | R3 | WB-230, WB-232; F11; L5 | Proposta | WB-308 |
| WB-381 | Admin: agrupar e gerar rota (heurística própria) | Operação | RICE-despacho | Must | R3 | WB-256, WB-249 | Proposta | Fundador |
| WB-382 | Rota por link: abrir no Maps ou Waze | Motoboy | RICE-despacho | Must | R3 | WB-381, WB-232 | Proposta | Fundador |
| WB-383 | Cadastro e convite do motoboy | Operação | RICE-app 50 | Must | R4 | WB-231; J8, J26 | Proposta | WB-301 |
| WB-384 | App: ver, aceitar e recusar corridas | Motoboy | RICE-app | Must | R4 | WB-383, WB-381 | Proposta | WB-301 |
| WB-385 | Instalar e atualizar o app (APK Android) | Operação | RICE-app | Must | R4 | J8, J26; F10 | Proposta | Fundador |
| WB-386 | App: etapas e botões de coleta e entrega | Motoboy | RICE-app | Must | R4 | WB-384, WB-391 | Proposta | Fundador |
| WB-387 | App: GPS só na corrida, em segundo plano e sem sinal | Motoboy | RICE-app | Must | R4 | WB-384 | Proposta | Fundador |
| WB-388 | Admin: motoboys ao vivo, sem sinal e reatribuir | Operação | RICE-app | Should | R4 | WB-380, WB-387 | Proposta | WB-308 |
| WB-389 | Privacidade do motoboy (histórico, retenção, aviso) | Motoboy | piso (LGPD) | Must | R4 | WB-383, WB-387; J26 | Proposta | LGPD |

**Rastreio e notificações (`prd/v1-1-rastreio-e-notificacoes.md`)**
| ID | História | Persona | Nota | MoSCoW | Rel. | Dependências | Status | Fonte |
|---|---|---|---|---|---|---|---|---|
| WB-390 | Loja confirma a saída do pedido (OK de saída) | Loja | RICE-rastreio 125 | Must | R3 | WB-229, WB-386 ou operação, WB-391; F12 | Proposta | Fundador |
| WB-391 | Estados, timeouts e divergências da entrega (reconcilia WB-262) | Operação | RICE-rastreio | Must | R3 | WB-233, WB-235 | Proposta | RN-07, RN-18, DEC-064 |
| WB-392 | Cliente acompanha o motoboy no mapa | Cliente | RICE-rastreio | Must | R4 | WB-387, WB-390, WB-395; F13 | Proposta | WB-303 |
| WB-393 | ETA ao vivo sem mudar a promessa | Cliente | RICE-rastreio | Should | R4 | WB-392 | Proposta | DEC-076 |
| WB-394 | Sem sinal do motoboy ou do cliente | Cliente | RICE-rastreio | Must | R4 | WB-392 | Proposta | Fundador |
| WB-395 | Privacidade e retenção do rastreio | Cliente, motoboy | piso | Must | R4 | WB-387; J26 | Proposta | LGPD |
| WB-396 | Notificações do fluxo de saída e entrega | Loja, cliente, admin | RICE-rastreio | Must | R3 (loja e admin), R4 (cliente) | WB-390, WB-191, WB-192 | Proposta | Fundador |
| WB-397 | Web Push do painel do lojista (reabre WB-192 C2) | Lojista | RICE-rastreio | Should | R3 | WB-396 | Proposta | DEC-071 |
| WB-398 | Métricas do fluxo de saída e do rastreio | Fundador | RICE-rastreio | Should | R4 | WB-391 | Proposta | Skill métricas |
| WB-399 | Encerrar o rastreio e fechar a entrega | Cliente | piso (privacidade) | Must | R4 | WB-386, WB-392 | Proposta | Fundador |

**Contagem v1.1:** 60 histórias; Must 37, Should 21, Could 2, Won't 0 (o que ficou de fora está nas tabelas "Fora do escopo" de cada PRD, com gatilho). 37 Must em 60 passa de 60%: parte deles é **piso** (§10.2) e os demais são cortados por release, não por MoSCoW (ordem de corte em §10.3).

### 10.5 Pareceres e perguntas que travam o DoR
| Quem | Pergunta | Onde |
|---|---|---|
| Advogado do fundador (novos J22 a J27, em `decisoes.md`) | Portaria Senacon 61/2026 e a rubrica "taxa de entrega" (**vale para o v1.0**); cupom, regulamento e pedido mínimo; base legal da medição; IA de terceiros; GPS e vínculo do motoboy; edição de catálogo pelo admin e cobrança do módulo | `pesquisa` §11 F16 e F17; PRDs |
| Designer | Fluxo da câmera e das 6 telas novas do cadastro; campanha e adesão; mapa e estados do rastreio (inclusive "Você é o 2º"); app do motoboy (alvo >= 56 pt, ao sol); painéis acessíveis | PRDs, "Perguntas em aberto" |
| Security | Threat model: antifraude de cupom (identificadores), edição pelo admin e "ver como", consultas dos painéis, ingestão de eventos e anonimato real, convite e sessão do motoboy, posição falsificada, tickets de rastreio, IA e foto a terceiro | PRDs |
| backend-dev e tech-lead | Ledger do custo de campanha; tabela de resumo dos painéis; esquema e partições de eventos e pontos; ADR de mapa (Protomaps), de app separado do motoboy e de `ProductVisionProvider` | PRDs |
| mobile-dev | MapLibre nativo x Expo Go; leitor de código no Safari; rascunho local; Web Push no iPhone; limite de paradas do link do Maps | PRDs |
| QA | Plano com aparelho real (bateria, GPS em segundo plano, câmera), carga dos painéis, varredura de log de `session_id`, testes de concorrência de orçamento | PRDs |

### 10.6 Métricas e North Star
A North Star candidata (pedidos entregues na faixa por semana, por cidade; `metricas-de-produto`) **não muda**; o v1.1 mexe em entradas: lojas ativas (cadastro rápido, admin), conversão sessão para pedido pago e recompra (cupons, rastreio), % entregue na faixa (rota, OK da loja, app) e aceite (notificações). **Guardrails novos:** custo de campanha por cliente novo, % de usos suspeitos, tempo do OK da loja, % de saída automática, bateria do motoboy, cobertura da medição. Eventos de cada módulo estão no fim de cada PRD; nenhum carrega dado pessoal.

### 10.7 Status de DoR e pendências (PO, W0.1, 2026-11-22)
**O que "Pronta para sprint (PO)" quer dizer:** formato e INVEST conferidos, Gherkin com erro, vazio e limite, regras de negócio escritas, spec de tela do designer, threat model do Security com os controles C-* **como critérios de aceite** (cada controle ligado a uma história, no PRD), dependências externas listadas e perguntas do designer, do Security e do backend respondidas (`v1-1-respostas-ao-time.md`). **Falta, para todas:** (a) a estimativa dos devs (poker coletado pelo PM) e (b) o contrato OpenAPI, que fica **"a definir pelo backend-dev nesta história"** (aceito pela DoR). Ordem de releases pela DEC-104: W0, R1, R2, R3, **R5, R4**, Onda Final.

| Status | Histórias | O que ainda depende (dono) |
|---|---|---|
| **Pronta para sprint (PO), R1** | WB-350, 351, 352, 354, 355, 370, 371, 372, 374, 375, 376, 377, 379 | Poker (PM); contrato (backend). WB-354 inclui a D-06 (papel de banco sem posse do `audit_log`; backend) |
| **Front do cadastro rápido: PRONTO (DoR fechada pelo PO, 2026-11-22, DEC-128)** | R1.2: WB-370, 371, 372, 374, 375, 379. R1.3: WB-376 (parser 376a já existe) e 377. Fora da R1: WB-373 (R2), WB-378 (R5) | Estimado (16,0 UT front, DEC-126); contrato no OpenAPI (a rota só é usada depois que o backend tira o `x-planned`, e `quickPublish` só depois dos SEC-213/214/215/218). **Não bloqueiam o início:** o designer corrige teto 100 e estado sem rede (lista em `prd/v1-1-cadastro-rapido.md`, "Respostas ao parser") antes da revisão da tela; os critérios novos já valem. Aceite da meta de 60 s depende do teste em aparelho real (fundador, T1) |
| **Pronta, R1, produção só com condição** | WB-353 (produção só com motivo "solicitado pelo lojista" até o **J27**) | J27 (jurídico) |
| **Pronta, R1 em staging; liga em produção só com o J24** | WB-360, 361, 363, 369 | **J24** (jurídico e Security); política de privacidade, Data Safety e App Privacy antes de ligar (C-GEN-03) |
| **Pronta para sprint (PO), R2** (**fechamento em §10.8, 2026-11-22; revisão pós-pareceres em §10.8.1, 2026-11-23**) | WB-340, 341, 342, 344, 345, 346, 349, 356, 357, 362a, 367, 373 (WB-362b fora da R2: volta com a R1.4) | Flag `campanhas_cupom` desligada. Custo Webag só com orçamento mensal > R$ 0 (**F2, fundador**); custo previsto do motoboy como parâmetro (seed provisório até o **F4**, fundador cotar); leitor de código no Safari (mobile-dev, spike) |
| **Pronta, R2, liga só com parecer** | WB-343 (**J27**: cláusula de adesão); WB-347 (frete grátis só com o **J22**); WB-348 (**J23**: "de/por" de 30 dias) | Jurídico |
| **Pronta para sprint (PO), R3** (**fechamento em §10.9, 2026-11-23**) | WB-358, 381, 382, 390, **391a e 391b** (391c é R4), 396 (parte R3), 397 | **SEC-196** corrigido antes do G4 da R3 (Security, backend e fundador no painel do Expo); **DT-102** antes do 358; teste de Web Push em aparelho real (WB-397, só para ligar); flag `loja_confirma_saida` nasce desligada |
| **Pronta (PO), falta ADR** | WB-380 (mapa; na R3 sem pino de motoboy) | ADR do mapa e spike L5 (tech-lead) |
| **Pronta (PO), R5; lançamento condicionado** | WB-364, 365, 366, 378 | RN-A8 (8 semanas de dado e 5 lojas com 100 visitas), **F5** (preço) e HIP-A1 para lançar; WB-378 real só com **F8** e **J25**; construir e testar com seed é livre |
| **Pronta (PO), R4; bloqueada** | WB-383, 384, 385, 386 (dividir em 386a e 386b, abaixo), 387, 388 (sem o C2, que passou à 391b na R3), 389, **391c**, 392, 393, 394, 395, 398, 399 | **SEC-193 e SEC-198** (corrigir antes do G4; Security/backend); ADR do app separado e do ADR de mapa (tech-lead); **J8 e J26** para ligar (jurídico); aparelho Android real e plano de dados (fundador); teste em campo com 3 motoboys (fundador) |
| **Cortada (DEC-104)** | WB-359 (só o export de widget; a **proteção das consultas passou para a WB-356 C9 a C11**, não é cortada), WB-368 | Gatilhos de volta nos PRDs |

**Cadastro rápido, critérios revistos em 2026-11-22 (DEC-128):** teto de 100 rascunhos (WB-371 C2); sem fila offline na R1 (WB-370 C8, WB-371 C8, WB-376 C15, WB-377 C1); `quickPublish` de uma chamada, com idempotência, foto em processamento e resposta perdida (WB-370 C3, C6, C14 a C17; WB-374 C7); medição e histórico sem `session_id` (WB-379 C1, DEC-122); leitor do texto colado (WB-376 C10 a C15). Detalhe nos critérios do PRD, não repetido aqui.

**Divisões e alertas de tamanho (INVEST "Pequena"):** WB-386 vira **386a** (coleta: C1 a C4, C8, C9, C11 a C13) e **386b** (entrega: C5 a C7, C10, C14, C15). WB-391 (agora 23 critérios) **foi dividida em 391a, 391b (R3) e 391c (R4)** em 2026-11-23 (§10.9); WB-353 (11) é grande: o PM confirma no poker. WB-344 (13) e WB-356 (11) idem.

**Dependências fora do time que travam produção (não a construção):** jurídico **J8, J22, J23, J24, J25, J26, J27**; fundador **F2** (orçamento de cupons), **F5** (preço do módulo), **F8** (IA real), **F10/F16** (APK e parecer do motoboy), aparelho do motoboy, abrir o protótipo no celular (CEO/fundador), entrevistas de HIP-A1 e teste de HIP-Q1.

**Critérios transversais (DoD de toda história da v1.1; vêm do Security, sem história própria):** C-GEN-01 flags novas nascem **desligadas** (`campanhas_cupom`, `painel_construtor`, `coleta_eventos`, `modulo_analises`, `app_motoboy`, `rastreio_ao_vivo`, `saida_automatica`, `web_push_lojista`, `ia_visao_real`, `ean_base_externa`; banco novo de produção: todas desligadas; ligar exige super admin com 2º fator e motivo citando a DEC ou o parecer); C-GEN-02 `openapi.yaml` com todas as rotas novas e teste de contrato de papel errado cobrindo motoboy, "ver como" e módulo pago; C-GEN-03 inventário LGPD e Data Safety atualizados **antes** de ligar cada flag que muda o app.

**Mudanças de escopo e de regra desta rodada:** WB-344 C4 reescrito sem celular (DEC-103 D-01); WB-060 C1 com descrição opcional e `descricao_obrigatoria` (DEC-106); WB-359 cortada só no export, com a proteção movida para a WB-356 (**atenção: o corte literal da DEC-104 removeria o controle do risco nº 3 do threat model, pontuação 9**); WB-361 C4 e WB-369 C1 conforme SEC-194 (bruto pseudonimizado, "até 90 dias"); WB-346 com teto de 30% (D-03); WB-353 com D-04; WB-383 com D-05; WB-354 com D-06 e C6 (filtro "Acesso"); **WB-352 C2 e C8 reescritos (SEC-207, DEC-120) e C10 a C15 acrescentados: sem dado de cliente na visão, caminho de suporte pela ficha do pedido (WB-108 C2) com abertura auditada; C15 (aviso ao lojista) é Should e pode ser cortado sem tocar o piso**; novos RN-A9 (períodos) e RN-A10 (cobertura), RN-C10, RN-C11, RN-D6a, RN-D11, RN-D12, RN-R10. Decisões em `decisoes.md` DEC-106 a DEC-113 (propostas).

### 10.8 DoR da R2: fechamento (PO, 2026-11-22, após R1.1 a R1.3 na main)

**Pendências do `plano-v1-1.md` §4 que eram do PO: todas fechadas.** WB-344 C4 sem celular (C4 e C14 novo); WB-060 C1 (`prd/lojista.md`, `descricao_obrigatoria`); frase SEC-194 em WB-360 C1 e C3, WB-361, WB-363, WB-369 C1 e RN-A3; WB-372 C4 com a exceção da moderação (DEC-131) e C8 (BUG-042); perguntas do designer (`v1-1-respostas-ao-time.md` seções D e G). **Falta para toda história R2** (DoR do `definicao-de-pronto`): (a) estimativa dos devs (poker; o PM coleta), (b) contrato OpenAPI da R2 (backend-dev, em curso; "a definir nesta história" é aceito), (c) 4 correções de spec do designer (`respostas` §G; o PRD prevalece até lá). Nenhuma pendência é do PO.

| WB | Status DoR (PO) | Liga em produção só com | Observação |
|---|---|---|---|
| 340 | **Pronta** (C12 novo: pior caso) | F2 > R$ 0 para custo Webag | Piso do motor; 12 critérios |
| 341 | **Pronta** (C2 e C3 com parâmetros) | F4 (seed provisório até lá) | 11 critérios; alerta de tamanho: dividir só se o poker estourar |
| 342 | **Pronta** | F2 | Teste de concorrência é o aceite (C2, C7) |
| 343 | **Pronta**; produção **J27** | J27 | Sem adesão tácita |
| 344 | **Pronta** (C4 e C14: tetos no lugar do OTP) | Nada | 14 critérios: candidata a dividir (identificadores x painel "Suspeitos") |
| 345 | **Pronta** | F2 | Relatório confere com o ledger |
| 346 | **Pronta** (Should; corte nº 4 da DEC-100) | J27 se parte da loja | Teto de 30% (D-03) |
| 347 | **Pronta** (C6 e C10 novos); frete grátis só com **J22** | J22 | Piso; tabela "Mensagens ao cliente" no PRD |
| 348 | **Pronta** (Should; corte nº 4); produção **J23** | J23 | Selo desligado sem parecer |
| 349 | **Pronta** | Nada | Pausa com reconferência sob trava |
| 356 | **Pronta** (C3 com 3 classes de sensibilidade) | Nada | Inclui a proteção de consulta que era da WB-359 |
| 357 | **Pronta** (C7 a C9 novos: conteúdo dos 5 painéis) | Nada | Should; depende da 356 |
| 362 | **Dividida (2026-11-23, DEC-138):** 362a pronta na R2; 362b fora da R2 | `coleta_eventos` (J24) | Ver §10.8.1 |
| 367 | **Pronta** (C5 a C7: texto, dono, critério de matar HIP-A1) | Nada (não coleta dado pessoal) | 5 entrevistas do fundador alimentam a mesma hipótese |
| 373 | **Pronta**; leitor no Safari é spike do mobile-dev | `ean_base_externa` só com F9 | Should; base própria nasce vazia (L4); primeiro da fila de corte da R2 (plano §8) |

**Para o fundador (resumo):** F2 e F4 (recomendação em `respostas` §F), e J22, J23 e J27 só para ligar. **Para o CEO:** (1) aceitar a divisão da flag `campanhas_cupom` em 3 parâmetros (`campanha_frete_gratis`, `campanha_parte_da_loja`, `selo_de_por`); (2) validar a classificação de sensibilidade das métricas (PRD admin); (3) aceitar a tabela "Mensagens ao cliente" como fonte única; (4) pedir ao designer as 4 correções de spec.

### 10.8.1 DoR da R2 após os pareceres do tech-lead e do security (PO, 2026-11-23)
Fonte: `docs/arquitetura/reviews/r2-1-contrato-2026-11-23.md` e `docs/seguranca/threat-model-v1-1.md` §20. As correções de produto estão no PRD `v1-1-cupons.md` (cabeçalho lista o que mudou). **Estimativa dos devs:** o tech-lead deu 18,5 a 22 UT, recomendando planejar 22 a 27 UT (M ~ 25) `[HIPÓTESE]`; WB-340 e WB-347 não tinham linha própria na conta. **Contrato OpenAPI da R2: entregue (0.5.0), aprovado com ressalvas.** Falta, portanto, só o poker do PM e as 4 correções do designer.

| WB | DoR (PO) após 2026-11-23 | O que mudou | Pendência de quem |
|---|---|---|---|
| 340 | **Pronta** (14 critérios) | C8: 2º fator = 403 `REAUTH_REQUIRED`; C13 e C14 novos: campanha agendada editada volta a rascunho e a virada reconfere (SEC-224, Alta) | backend-dev: SEC-224 no contrato e no ADR D3 antes do motor |
| 341 | **Pronta** | C11: custo previsto vem de `DeliveryFeeTier.expectedCostCents` (S8) | nada |
| 342 | **Pronta** | C6 e C8: cupom próprio usa o teto mensal como limite; "esgotado no momento" quando o orçamento está só reservado (SEC-228) | designer: texto novo na tela do cliente |
| 343 | **Pronta**; produção J27 | C9 e C10: id da loja da rota (SEC-227); aceite do funcionário limitado, dono avisado (SEC-232, RN-C13) | nada |
| 344 | **Pronta** (19 critérios) | C3 sem complemento (SEC-225); C15 a C19 novos (aparelho das sessões e pedido pré-R2, e-mail normalizado, CPF informado, Q17, pedido não pago) | **Dividir no poker (PM):** 344a identificadores e travas (C1 a C5, C10, C11, C14 a C19); 344b painel "Suspeitos" e alertas (C6 a C9, C12, C13) |
| 346 | **Pronta** (Should) | C1: `maxUses` opcional, teto mensal obrigatório; C9 e C10: alerta de cupom como fuga e validade máxima de 30 dias (SEC-233) | jurídico J23 sobre "desconto falso" |
| 349 | **Pronta** | C5: 409 e o cliente confirma o total novo; nunca "pedido sem cupom" automático | designer: tela de confirmação do novo total |
| 362a | **Pronta** (Should) | Só C1, C4 a C7 na R2 (seed) | `coleta_eventos` (J24) |
| 362b | **Fora da R2; volta com a R1.4** | C2 e C3 | R1.4 inclui WB-361 C11 e WB-363 C10 (o tech-lead pediu: barato agora, caro depois) |

**Ajuste de DoR da R2 (decisão do PO):** a WB-362 vira 362a (R2) e 362b (R1.4), e o esforço do funil (~0,5 UT segundo o tech-lead) sai da conta da R2. Se a R1.4 não for construída antes da R2, a WB-362a também só roda com seed: aceitável, mas diga ao fundador que o painel "Acessos" fica sem dado real até a R1.4 e o J24.

**Condições de G4 da R2.2 que viram aceite do PO (Q1 a Q19 do security):** Q1 (SEC-224), Q2 (SEC-225), Q3 (SEC-226), Q5 (SEC-228), Q17 (estorno total) estão agora nos critérios acima; QA confere no G4.

### 10.9 DoR da R3: fechamento (PO, 2026-11-23)
Escopo: WB-358, 380, 381, 382, 390, 391, 396, 397 (WB-359 segue **cortada**, DEC-104). Regras nos PRDs `v1-1-despacho-e-app-motoboy.md` (RN-D13 a RN-D15) e `v1-1-rastreio-e-notificacoes.md` (escopo R3 x R4, matriz de canais, RN-R11, RN-R12); decisões e lista do fundador em `v1-1-respostas-ao-time.md` seção I. Tudo é **proposta do PO; o CEO valida e o fundador decide o que é dele** (custo e preço nunca são do PO).

**O que a R3 entrega x o que o fundador pediu.** A R3 **não tem app nem GPS** (eles são da R4, atrás de J8 e J26). O fluxo do fundador fecha assim:
| Passo do pedido do fundador | R3 | R4 |
|---|---|---|
| Cliente pede, loja aceita, loja marca pronto | existente (v1.0) | idem |
| Operação despacha 1 lote para 1 motoboy (2 motoboys = 2 lotes) | sim, WB-381, com envio por WhatsApp manual | push |
| Motoboy aceita ou recusa | a operação registra a resposta dele (WB-391b) | o motoboy, no app |
| **Loja confirma "saiu"** | **sim** (WB-390; botão desde "a caminho"; desfazer 2 min) | automática opcional (F12) |
| **Cliente recebe aviso de saída** | **sim**, push "saiu para entrega", sem promessa de mapa | idem, com mapa |
| **Cliente acompanha a rota no mapa** | **não** (só "Saiu às 15:42" e "Chegada prevista até 16:10") | sim (WB-392) |
| **Motoboy confirma "entregue"** | **não**: a operação marca, com o código do cliente | sim, no app, com código |
| **Rastreio para ao entregar** | não há rastreio a parar | sim (WB-399, 410 em 10 s) |
Recomendação ao CEO: dizer isso ao fundador antes de ele esperar mapa na R3. O mapa e o "motoboy confirma" dependem de aparelho Android real, de J8 e J26 e da SEC-193/198.

**Checagem de DoR por história** (formato e INVEST; Gherkin com erro, vazio, limite, permissão e concorrência; regra explícita; spec de tela; contrato; threat model; dependência externa; estimativa):
| WB | Status DoR (PO) | O que mudou no PRD | Falta (dono) |
|---|---|---|---|
| **381** Gerar rota | **Pronta** (Must; 14 critérios) | C12 a C14: botões "aceitou/recusou", 2º lote, perfil sem botão | Contrato (backend, R3.1); spec: designer troca "Enviar rota" por WhatsApp na R3 |
| **382** Rota por link | **Pronta** (Must; 8 critérios) | C7 (texto "Sugestão de ordem", sem horário nem valor, J8) e C8 (limite do `wa.me`, texto de cancelamento) | L6 (mobile-dev: limite de paradas e iPhone) não bloqueia: C8 tem "Copiar mensagem" |
| **380** Mapa da fila | **Pronta com condição** (Should; 7 critérios) | C1 dividido: R3 sem pino de motoboy; C6 e C7 novos | **ADR do mapa e spike L5** (tech-lead); sem eles não entra na onda |
| **390** Loja confirma "saiu" | **Pronta** (Must; 16 critérios, C8 é R4) | C4 sem GPS na R3; C7, C10 e C11 ajustados; C13 a C16 novos (concorrência, sem rede, estado errado, permissão) | Contrato; flag `loja_confirma_saida` (CEO inclui na C-GEN-01); spec: "Ainda estou separando" = 3 min |
| **391** Estados e prazos | **Dividida:** **391a** (estados, matriz, chegada e saída) e **391b** (oferta, recusa, reatribuir) **prontas, R3**; **391c** (hora do aparelho, automática) R4 | C4 reescrito; C15 a C23 novos; 3 parâmetros novos | **Matriz de transições** (Security, R3.2); poker (PM). 391 era 14 critérios, agora 23: a divisão cumpre o INVEST |
| **396** Notificações | **Pronta** (Must; R3 = C1, C2, C5 a C16; C3 e C4 são R4) | Matriz N1 a N20 com texto e canal; C2 sem promessa de mapa; C8 corrigido (nome do motoboy só à loja); C13 a C16 novos | **SEC-196** corrigido antes do G4 da R3 (Security, backend e **fundador**: painel do Expo) |
| **397** Web Push do lojista | **Pronta** (Should; 12 critérios) | C9 a C12: consentimento (SEC-194), limpeza, limites, permissão | Teste em **aparelho real** (fundador) só para **ligar**; C-NOT-05 no CI; inventário LGPD (C-GEN-03) |
| **358** Construtor | **Pronta** (Should; 13 critérios) | C11 a C13 novos (vazio, consulta lenta, permissão); fatia mínima marcada | **DT-102** (papel de banco) e WB-356 (R2); flag `painel_construtor` |
| 359 Exportar widget | **Cortada** (DEC-104), sem mudança | n/a | gatilho: fundador pedir CSV para o contador |
**Falta para toda história R3:** (a) poker dos devs (PM coleta; o plano tem 24,7 UT PERT para a R3 com o 359 e sem estes critérios novos: **a conta sobe** e o PM reestima), (b) contrato OpenAPI, "a definir pelo backend-dev na onda R3.1" (aceito pela DoR), (c) 3 correções do designer (seção I.3 de `respostas`). Nenhuma pendência de produto restante.

**Ponto de corte da R3 (se estourar; o PM sinaliza, o CEO decide).**
| Ordem | Sai | O que continua | Custo da saída | Gatilho de volta |
|---|---|---|---|---|
| 0 | WB-359 (já cortada, DEC-104) | painéis prontos | nenhum novo | fundador pedir CSV |
| 1 | WB-358 C4, C5 e C10 (agrupar em "Outros", "Enviar cópia") | construtor mínimo | pequeno | fundador sentir falta |
| 2 | **WB-358 inteira** (RICE 0,3, o menor) | os 5 painéis prontos da R2 | o fundador pediu "modelar visuais" e a DEC-104 a manteve: **decisão dele**, com este custo à vista | fundador pedir |
| 3 | **WB-380** (mapa) | lista, rota por heurística e links (C2, C3); é a regra "o mapa não é obrigatório" | na R3 o mapa não mostra motoboy; perde só a conferência visual do lote; **depende do ADR e do L5, ainda abertos** (risco de prazo) | operação passar de 90 s por lote ou errar a ordem em > 1 de 10 lotes `[HIPÓTESE]` |
| 4 | **WB-397** (Web Push) | painel com som e vibração, e-mail de pedido novo (até 60 s) e fallback da operação | lojista com o painel fechado só vê "motoboy chegou" quando a operação liga; piora o "OK da loja" | motoboy esperar > 5 min na loja 2 vezes ou 2 pedidos novos perdidos |
| nunca | 381, 382, 390, 391a, 391b, 396 e SEC-196 | | quebram o pedido do fundador (loja confirma, cliente avisado) | |
Observação: a DEC-100 põe o 380 **por último** na ordem de corte do projeto (depois da R4); aqui a pergunta é outra (dentro da R3) e o 380 sai antes do 397 porque o 397 sustenta o aviso que o fundador pediu e a DEC-104 o manteve de propósito. O CEO pode inverter.

## 11. v1.2 Teste real do app do cliente (PO, 2026-12-25; pedido do fundador)

PRD com critérios de aceite, regras RN-T01 a T19, riscos, DoR e dependências: `prd/v1-2-teste-real-app-cliente.md`. Status: **escopo fechado (DEC-147, DEC-148), pronto para estimativa**. As levas A e B fazem parte da entrega (leva = ordem de construção). RICE não calculado: escopo definido pelo fundador, sem dado de uso. R2.3, R3, R4 e R5 pausadas.

Todas Must. Nada é cortado sem estourar a linha de base **e** ter aprovação do fundador (PRD §10.2; 1 sai primeiro).

| ID | História | Persona | Leva | Dependências | Corte |
|---|---|---|---|---|---|
| WB-400 | Concluir pedido sem pagar no app | Cliente | A | WB-023 | nunca |
| WB-401 | Operar sem Mercado Pago | Admin, lojista | A | WB-400 | nunca |
| WB-402 | Loja atende e entrega | Lojista | A | WB-400 | nunca |
| WB-403 | Cancelar, desistir e trocar sem dinheiro | Cliente | A | WB-400, 028, 170 | nunca |
| WB-404 | Limites contra abuso | Lojista | A | WB-400 | nunca |
| WB-417 | Comissão simulada | Fundador, lojista | A | WB-400 | nunca |
| WB-421 | Cadastrar loja sem serviço externo de localização | Lojista, admin | A | nenhuma | nunca |
| WB-406 | Ambiente do teste | Todos | A | WB-420 | nunca |
| WB-407 | Categorias todas na tela | Cliente | A | WB-011 | fora da lista |
| WB-408 | Atalhos e filtros | Cliente | A | WB-014 | 4 (reduz) |
| WB-409 | Loja favorita à mão | Cliente | A | WB-019 | fora da lista |
| WB-410 | Carrossel de banners | Cliente | A | WB-115 | fora da lista |
| WB-411 | Publicar banner sem ajuda | Admin | A | WB-115 | 2 (reduz) |
| WB-412 | Página de promoção | Admin, cliente | B | WB-411 | 3 (regra), 7 (inteira) |
| WB-413 | Ativar novidades de uma loja | Cliente | B | WB-190, 211 | fora da lista |
| WB-418 | Ver quem ativou os avisos | Lojista | B | WB-413 | fora da lista |
| WB-419 | Limites de avisos por loja | Admin | B | WB-413 | fora da lista |
| WB-414 | Loja publica e envia um aviso | Lojista | B | WB-413, 419 | 1 (imagem) |
| WB-415 | Receber o aviso | Cliente | B | WB-414; Firebase [go-live] | 6 (push) |
| WB-416 | Moderar e denunciar avisos | Admin | B | WB-038, 124 | fora da lista |
| WB-405 | Acompanhar o teste | Fundador | B | WB-108, 417 | 5 |
| WB-420 | Guia de go-live | Fundador | B | R1.0 com Docker | nunca |

### 11.1 Aceite e pendências (PO, 2026-12-26)

Aceite por história em `prd/v1-2-teste-real-app-cliente.md` §14: 7 aceitas, 14 com ressalva, 1 não aceita (WB-406). Sem RICE: são correções de entrega já feita.

| Item | História | O que é | Quando | Dono |
|---|---|---|---|---|
| Textos de privacidade e termos do teste (WB-406 C2) | 406 | Sem o aviso do teste e com "a definir" | **Bloqueia o G5** (depende de P1 a P4) | fundador, mobile-dev (web) |
| Site público promete "PIX ou cartão" (WB-406 C3); sem ID de bug, QA abrir | 406 | CDC art. 30 `[validar com jurídico]` | **Antes do G5** | mobile-dev (web) |
| Página sem itens diz "Esta promoção terminou." (WB-412 C4); sem ID de bug, QA abrir | 412 | Mensagem errada | Não bloqueia; próxima leva de correções | backend-dev, mobile-dev |
| [BUG-062](../qa/bugs/BUG-062.md) | 065 | Modelo de importação sem BOM | Não bloqueia | backend-dev |
| [BUG-064](../qa/bugs/BUG-064.md) | 411, 412 | Trocar imagem durante o envio pode publicar a descartada | Não bloqueia; até corrigir, o admin espera o envio terminar antes de escolher outra | mobile-dev (web) |
| [BUG-059](../qa/bugs/BUG-059.md) residual | — | F5 repetido ou simultâneo ainda pode dar 429 em chamadas do painel ("Tentar de novo") | Não bloqueia; olhar 429 no log do nginx no 1º dia | backend-dev |
| Eventos da §9 do PRD v1.2 não instrumentados | 400, 404, 408, 412 a 415 | DoD não atendida; métricas do teste saem do banco | Recomendação: junto da coleta de eventos (R1.4); CEO decide | devs |
| Testes que faltam: WB-414 C9, WB-401 C5 (painel), WB-417 C8 com Mercado Pago sandbox | 401, 414, 417 | Sem evidência automatizada ou real | 417 antes de plugar o pagamento; demais sem prazo | devs, QA |
