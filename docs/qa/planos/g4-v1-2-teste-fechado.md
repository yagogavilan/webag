# Plano de testes G4: v1.2 teste fechado sem pagamento no app

Dono: qa-engineer | Data: 2026-12-25 | Base: PRD `../../produto/prd/v1-2-teste-real-app-cliente.md` (WB-400 a 421, RN-T01 a T20; texto de `c453cdc`), specs `../../design/telas/v1-2-*.md`, Security `../../seguranca/threat-model-v1-1.md` §21 (Q1 a Q11), DEC-147 a 167, contrato 0.10.1.

Estado: plano pronto. **Execução funcional completa fica para a 2ª rodada**, depois do parecer do tech-lead. A prova de banco R1.0 já rodou: `../relatorios/r1-0-prova-banco-v1-2-2026-12-25.md`.

## 1. Como ler

**Cobertura**
- **A** automatizado (arquivo na coluna; `api/` = `apps/api/test/`, `m/` = `apps/mobile/__tests__/`, `w/` = `apps/web/src/features/`, `pw/` = `apps/web/e2e/`).
- **S** smoke de API contra as imagens de produção (R1.0), com o ID `S##` do relatório.
- **MW** manual no navegador (QA, 2ª rodada; não precisa do fundador).
- **MA** manual em aparelho (fundador; roteiro na §5). `-i` = iPhone, `-a` = Android.

**Prioridade:** P1 = falha bloqueia o G4; P2 = corrigir antes do teste abrir ou aceitar por escrito; P3 = pode ir para depois.

**Passa/falha:** o caso passa quando o resultado da coluna "Passa quando" é observado, sem erro 5xx, sem texto de "pago/estorno" no modo direto e sem dado pessoal além do descrito. Qualquer diferença é falha e vira `BUG-###`.

## 2. Entrada e saída do G4

| Entrada (antes da 2ª rodada) | Saída (para APROVADO) |
|---|---|
| Parecer do tech-lead sem bloqueante | 100% dos P1 passam (A, S, MW e MA) |
| BUG-051, 052, 053 e 056 corrigidos e retestados | Zero bug Crítico ou Alto aberto |
| CI verde no HEAD (lint, typecheck, unit, e2e, Playwright) | P2 falhos com dono e aceite escrito |
| APK de teste e build TestFlight instaláveis (dependem de contas do fundador) | Roteiro da §5 feito em 1 Android e 1 iPhone, **em rede móvel** |

Sem os itens **[go-live]** (servidor, contas, aparelho) o máximo possível é **APROVADO COM RESSALVAS** do G4 local; o go-live continua fechado.

## 3. Casos

### 3.1 Convite, cadastro e conta (WB-400 C6, 406, SEC-234/241/245)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-CV-01 | P1 | Cadastro com e-mail fora da lista | 403 `NOT_INVITED`, texto do convite, nada criado, o digitado permanece | SEC-234 | A `api/v12-security`, `api/sec-241-guest-claim`, `m/signup`; S21; MA |
| G4-CV-02 | P1 | Convidado cadastra, recebe o código e confirma | Código chega (também checar spam), conta confirmada, pode pedir | WB-400 C6 | S22, S23; A `m/verify-email`; MA (Gmail e outro provedor) |
| G4-CV-03 | P1 | Pedido sem e-mail confirmado | 422 `EMAIL_UNVERIFIED`; confirma e a sacola continua | WB-400 C6 | A `m/direct-mode`, `api/v12-direct-mode`; S51; MA |
| G4-CV-04 | P1 | Apelido `+x`, maiúsculas e pontos do Gmail | 1 convite = 1 conta | SEC-241 | A `api/sec-241-guest-claim` |
| G4-CV-05 | P2 | Corrigir e-mail para fora da lista | 403 `NOT_INVITED`, e-mail anterior vale | SEC-245 | A `api/sec-241-guest-claim`, `m/verify-email`, `pw/v12-teste-fechado` |
| G4-CV-06 | P2 | Admin remove o convidado com conta ativa | Próximo pedido 403; navegar continua | SEC-234 | A `api/v12-security` |
| G4-CV-07 | P2 | Termos e privacidade dizem que é teste, o que a loja vê, bloqueio e revisão | Texto publicado, sem "a definir" nem "exemplo" | WB-406 C2, §21.6-4 | MW. **Hoje falha** (guia §0 item 2; R1.0 gravou "a definir") |
| G4-CV-08 | P2 | Excluir conta e exportar dados de participante | Seguidas apagadas, convite solto, exportação só do próprio | WB-413 C7, LGPD | A `api/privacy-deletion`, `api/sec-241-guest-claim`; MA |

### 3.2 Início, busca, filtros, categorias, carrossel (WB-407, 408, 410)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-DS-01 | P2 | Grade de categorias em 360 pt e fonte ampliada | Todas as categorias na grade, sem rolagem lateral e sem célula "Todas"; nada cortado; toque >= 44 pt | WB-407 C1 a C3 | A `m/home`; MA-a (tela pequena, fonte máxima) |
| G4-DS-02 | P3 | Categorias vazias ou com erro | Some sem buraco; "Tentar de novo" só no bloco | WB-407 C4, C5 | A `m/home` |
| G4-DS-03 | P2 | Atalhos Filtros, Maiores descontos, Melhor avaliação (some sem loja com 3+ avaliações), Menor preço, Favoritas | Cada um abre o resultado certo, filtros visíveis e removíveis | WB-408 C1 a C4 | A `m/home`, `m/search`, `api/search`; S116, S117; MA |
| G4-DS-04 | P2 | Mínimo > máximo; sem resultado; sem rede | Erro no campo; "Limpar filtros"; filtros continuam marcados | WB-408 C5, C6 | A `m/search`; S118 |
| G4-DS-05 | P2 | Carrossel com 0, 1 e 3 banners, em Entrega e Retirada | 0 some; 1 sem pontos; 3 com pontos e vizinho à vista | WB-410 C1, C2 | A `m/banner-carousel`, `m/home`; MA |
| G4-DS-06 | P2 | Troca automática (DEC-151) | 5 s, pausa no toque e volta 8 s depois, "Pausar", parado com movimento reduzido, leitor de tela e 2º plano | DEC-151 | A `m/banner-carousel`; MA (rolagem vertical começando no banner, Android) |
| G4-DS-07 | P3 | Imagem do banner falha; destino encerrado | Substituto com título; banner sai | WB-410 C3, C4 | A `m/banner-carousel`, `api/v12-promo-pages` |

### 3.3 Favoritos (WB-409)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-FV-01 | P2 | Coração no card e na loja; lista a 1 toque da Início | Entra/sai na hora; lista com aberta, nota, entrega | C1, C5 | A `m/favorites`, `m/store`, `api/favorites`; S55; MA |
| G4-FV-02 | P3 | Visitante; falha ao salvar; lista vazia | Volta favoritada; coração volta com aviso; vazio com "Ver lojas" | C2 a C4 | A `m/favorites` |
| G4-FV-03 | P1 | Favoritar não ativa novidades | `following` continua falso | C6, RN-T14 | A `api/v12-notices`; S56 |

### 3.4 Seguir loja e avisos (WB-413 a 416, 418, 419)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-AV-01 | P1 | Ativar: texto de consentimento, versão gravada, permissão do sistema | Chave desligada por padrão; texto antes de ligar | WB-413 C1, C2 | A `api/v12-notices`, `m/notices`; S57; MA-i, MA-a |
| G4-AV-02 | P1 | Quem ativou: só primeiro nome, bairro e total | Sem sobrenome, contato, endereço ou id na resposta; só o dono | WB-418, RN-T16 | A `api/v12-notices`, `w/store-notices`; S58 |
| G4-AV-03 | P1 | Desativar (loja, Favoritas, Conta), inclusive com envio agendado | Sai da lista e não recebe | WB-413 C4 | A `api/v12-notices`, `m/notices`; S107 |
| G4-AV-04 | P1 | Loja nova com envio desligado; admin liga e define dia/semana/mês | Só super admin; dia <= semana <= mês; auditado; 0 ou desligado permite só publicar na página; agendado de loja desligada não sai nem conta | WB-419, DEC-156 | A `api/v12-notices`, `w/store-notices`, `pw/v12-leva-b`; S100 a S102 |
| G4-AV-05 | P1 | Cotas: esgotar cada janela; limite reduzido abaixo do usado | Botão bloqueado com qual e quando libera; rascunho mantido | WB-414 C2, C3; 419 C5; RN-T17, T18 | A `api/v12-notices`, `notices.spec.ts`; MW |
| G4-AV-06 | P1 | 1 vaga, 2 envios simultâneos; toque duplo | Só 1 aceito | WB-414 C4 | A `api/v12-notices`; S105 |
| G4-AV-07 | P2 | Texto > 120, link, telefone, imagem inválida | Recusa com motivo, sem consumir | WB-414 C5, RN-T15 | A `api/v12-notices`; S103, S104 |
| G4-AV-08 | P1 | Janela 9h a 20h (São Paulo): 08:59, 09:00, 19:59, 20:00 | Dentro envia; fora agenda 9h; cancelar devolve | RN-T15, WB-414 C6 | A `api/v12-notices`, `notices.spec.ts`; MW (um envio após 20h) |
| G4-AV-09 | P2 | Teto do cliente somando lojas (3/dia, 10/semana) | Excedente fica só na página, sem consumir | RN-T19, WB-415 C2 | A `api/v12-notices` |
| G4-AV-10 | P1 [go-live] | Push com app fechado; toque abre o aviso; só quem ativou | 1 push por aparelho; favoritante não recebe | WB-415 C1, C3, C5, C6 | A `m/push-open`; **MA-i e MA-a (sem cobertura automática do push real)** |
| G4-AV-11 | P2 | Aviso apagado antes do toque; denunciar; admin remove e desliga envios | "Aviso removido"; some; loja informada; Operação não desliga envios (403) | WB-415 C4, 416 | A `api/v12-notices`, `m/notices`; MW |
| G4-AV-12 | P3 | Loja sem seguidor / seguidor sem aparelho publica | Fica só na página (`page_only`), cota não consome, loja entende o motivo | RN-T18 | S (envio com 0 aparelhos = `page_only`); MW (conferir o texto) |

### 3.5 Pedido no modo direto (WB-400, 401, 404, RN-T01 a T06)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-PD-01 | P1 | Revisar pedido (entrega e retirada) | Só "Pagar na entrega/retirada, direto à loja" + "Período de teste: nada será cobrado"; sem cartão, CPF, Pix, troco, cupom | WB-400 C1, RN-T01/02 | A `m/direct-mode`, `api/v12-direct-mode`; S52; MA |
| G4-PD-02 | P1 | Confirmar: nasce RECEBIDO, loja alertada em até 5 s com painel aberto | Som/alerta no painel; e-mail de pedido novo | WB-400 C2 | S60; A `api/v12-direct-mode`; MW+MA (tempo real) |
| G4-PD-03 | P1 | Toque duplo, queda de rede, fechar o app ao confirmar | No máximo 1 pedido, visível em "Meus pedidos" | WB-400 C4 | A `m/direct-mode`, `api/v12-direct-mode`; S61; MA (modo avião) |
| G4-PD-04 | P1 | Loja fecha, estoque zera, preço muda, endereço fora do alcance | Pedido não é criado; motivo claro | WB-400 C5 | A `api/orders`, `m/checkout`; MW |
| G4-PD-05 | P1 | Corpo com `card`, `payerDocument` ou `pix` | 400 / 409; nenhum dado guardado | Q10, RN-T02 | A `api/v12-direct-mode`; S53, S54 |
| G4-PD-06 | P1 | Nenhum texto "pago", "pagamento recebido" ou "estorno" em tela, push, e-mail, CSV | Varredura sem ocorrência | WB-400 C8 | A `api/v12-direct-mode`, `m/direct-mode`; S81b; MW. **CSV: ver BUG-054** |
| G4-PD-07 | P2 | Telefone para a loja só com pedido aberto, também na retirada | Some depois de concluído | WB-400 C3 | A `api/v12-direct-mode`; S62, S72 |
| G4-PD-08 | P1 | Aprovar loja sem Mercado Pago; produto visível; onboarding sem etapa de conta | Loja aparece; nada pede MP | WB-401 C1, C2 | A `api/v12-direct-mode`, `pw/v12-teste-fechado`; S34, S37, S46 |
| G4-PD-09 | P2 | Ligar pagamento sem provedor; virar para `fake`/sandbox com confirmação | 409; só liga com confirmação e auditoria; antigos seguem simulados | WB-401 C4 a C6, 417 C8, Q2 | A `api/v12-payment-switch`, `api/v12-payment-confirmation`; S12 |
| G4-PD-10 | P1 | Limites: 4º aberto, teto de valor (R$ 500 loja nova / R$ 1.000), 6º em 24 h, 2 simultâneos para 1 vaga | Mensagem certa, sacola mantida, só 1 criado | WB-404 C1, C2, C4; Q5 | A `api/v12-direct-mode`, `m/direct-mode`; S74, S75 |

### 3.6 Loja: entrega, retirada, código (WB-402)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-LJ-01 | P1 | Fila, detalhe e comanda com "Pedido de teste: não cobrar" | Texto, total e tipo corretos | C1 | A `w/orders/direct-orders`, `pw/v12-teste-fechado`; S63; MW (imprimir comanda) |
| G4-LJ-02 | P1 | Aceitar, saiu, entregar com código | Cliente avisado; ENTREGUE | C4 | A `api/v12-direct-mode`, `pw/v12-teste-fechado`; S64 a S69; MA |
| G4-LJ-03 | P1 | Código errado 5x; loja B no pedido da loja A; código no painel | 429 + alerta; 404; código nunca aparece para a loja | C5, C8, Q3 | A `api/v12-direct-mode`, `api/store-orders`; S66, S68 |
| G4-LJ-04 | P1 | Retirada com código | Conclui sem passo de dinheiro | C6 | A `api/v12-direct-mode`; S71, S72; MA |
| G4-LJ-05 | P1 | Recusar; não responder em 30 min; cliente cancela | Estoque volta, "Nada foi cobrado" | C2, C3, WB-403 C1, RN-T10 | A `api/v12-direct-mode`, `m/direct-mode`; S73; MW (parâmetro 30) |
| G4-LJ-06 | P2 | "Saiu" sem código há 24 h; com "não recebi" | Conclui sozinho; com reclamação, não | threat model 21.4-1 | A `api/v12-direct-mode` |

### 3.7 Cliente ausente, bloqueio, revisão (WB-404 C3/C5, SEC-235)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-AU-01 | P1 | "Ausente" antes de "saiu" e antes do tempo mínimo | 409 | Q4 | A `api/v12-security`; S67 |
| G4-AU-02 | P1 | "Ausente" depois do tempo; cliente avisado | Cancelado; push e e-mail; índice separado | RN-T09 | A `api/v12-security`; S80, S81; MA (push) |
| G4-AU-03 | P1 | 2 faltas na mesma loja | Bloqueia só naquela loja, com texto e caminho de revisão | DEC-159 | A `api/v12-security`, `m/no-show`; S82; MA |
| G4-AU-04 | P1 | Pedir revisão; admin vê alerta; desbloquear com motivo | Suporte e lojista 403; auditado; volta a pedir | C5, Q7, LGPD art. 20 | A `api/v12-direct-mode`, `m/no-show`, `pw/v12-leva-b`; S83 a S87 |
| G4-AU-05 | P2 | Mais de 3 faltas da mesma loja em 7 dias | Alerta ao admin | SEC-235 | A `api/v12-security` |

### 3.8 Cancelar, trocar, devolver (WB-403)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-TR-01 | P1 | Desistência/defeito em pedido entregue | Só "Levar à loja", sem taxa nem dinheiro; código; concluída | C3 | A `api/v12-direct-mode`, `m/exchange`, `pw/v12-teste-fechado`; S90 a S92; MA |
| G4-TR-02 | P1 | Devolução reduz a comissão simulada; resultado nunca sobe | Comissão proporcional; CSV fecha | C4, DEC-161 B2 | A `api/v12-direct-mode`, `direct.spec.ts`; S93, S94 |
| G4-TR-04 | P2 | "Política de trocas" na loja, no produto e na prévia do lojista; troca de pedido direto depois de ligar o pagamento | Sem taxa, "Coleta em casa" ou reembolso pelo app; vale o modo do pedido | C7, C8 | A `m/exchange`, `pw/v12-teste-fechado`; MW |
| G4-TR-03 | P2 | Atraso na entrega da loja; "não recebi" | Fluxos atuais sem prometer estorno | C2, C5 | A `api/v12-direct-mode`; MW |

### 3.9 Financeiro teste/real, CSV, relatórios (WB-417, 405)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-FN-01 | P1 | 10% sobre produtos, congelada na criação | R$ 5,00 em R$ 50,00; mudar % só afeta novos | C1, C7, RN-T04, DEC-154 | A `api/v12-direct-mode`; S62; MW |
| G4-FN-02 | P1 | Cliente não vê comissão | Nenhuma tela ou resposta | C2 | A `api/v12-direct-mode`; S70 |
| G4-FN-03 | P1 | Resumo, extrato, relatórios: simulada separada da real, sem repasse | Real R$ 0,00; nada a receber; zero razão e tentativa | C3 a C5, Q8 | A `api/v12-direct-mode`, `w/finance`, `w/admin-finance`; S120, S122 e psql |
| G4-FN-04 | P1 | Totais de CSV e tela batem entre si e contam só ENTREGUE | Soma do CSV = resumo; pedido aberto sai com comissão e líquido R$ 0,00 | RN-T04 | S. **Falha: BUG-054** (critério: WB-417 C4, C5) |
| G4-FN-05 | P2 | Cancelado/recusado fora dos totais; período vazio | R$ 0,00 e "Sem comissão no período" | C6, C9 | A `api/v12-direct-mode`; S121; MW |
| G4-FN-06 | P1 | Permissões: loja só a própria; funcionário sem financeiro; admin sem permissão | 403 | C10 | A `api/store-finance`, `api/admin-permission-matrix` |
| G4-FN-07 | P2 | Abrir CSV no Excel do Windows | Acentos, `;` e decimais certos | C5 | MW (fundador) |
| G4-AD-01 | P2 | Números do teste por loja e CSV | Sem dado de cliente; colunas de WB-405 C1 | WB-405 | A `api/v12-notices`, `pw/v12-leva-b`; S123, S124 |
| G4-AD-02 | P2 | Flag, parâmetros, frete, cidades no 1º dia (guia §6) | Modo de teste à vista; flag de pagamento só leitura | guia §6 | A `pw/v12-teste-fechado`, `w/flags`; S10, S11, S14, S15 |

### 3.10 Banners e páginas de promoção (WB-411, 412)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-BN-01 | P1 | Publicar banner com recorte e prévia | No app em até 5 min | 411 C1, C2 | A `api/banners`, `pw/v12-leva-b`; S111, S113; MW. **Em produção falha: BUG-051** |
| G4-BN-02 | P2 | Limite 6, fim antes do início, destino inativo, formato/5 MB | Não publica e diz por quê | 411 C4, RN-T12 | A `api/v12-direct-mode`, `api/v12-promo-pages` |
| G4-BN-03 | P2 | Página com produtos e lojas; item esgotado; vazia; encerrada | Preço vigente; item some; "Sem itens disponíveis agora." ou "Esta promoção terminou.", com "Ver ofertas"; "Campanha" e "Cupom" não são destino no teste | 412, RN-T11 | A `api/v12-promo-pages`, `m/promo`, `w/marketing/promo-pages`; S110, S114; MA |
| G4-BN-04 | P2 | Ordenar, desativar, duplicar; permissão e auditoria | Loja não cria nem edita | 411 C3, C6; 412 C6 | A `api/banners`, `api/v12-direct-mode`; S112 |

### 3.11 Versão do app (WB-406 C5, SEC-236/242)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-VR-01 | P1 | Mínima acima da instalada | Tela "Atualize o app" com link que abre a loja certa | C5 | A `m/app-update-push`, `api/v12-direct-mode`; S131, S132; MA-i, MA-a |
| G4-VR-02 | P1 | Link fora dos prefixos; sem reautenticação; só super admin | 400/422; 403 | Q9 | A `api/v12-security`; S130 |
| G4-VR-03 | P2 | Consulta falha; versão ilegível | App segue | Q9 | A `m/app-update-push`, `version.spec.ts` |

### 3.12 Localização da loja (WB-421)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-LC-01 | P1 | "Usar minha localização" no celular do lojista, sem geocodificador | Cadastro conclui | C1 | A `pw/v12-leva-b`, `api/v12-direct-mode`; S32; **MA (Safari e Chrome do celular)** |
| G4-LC-03 | P2 | Loja aprovada move o ponto mais de 500 m | Alerta ao admin, trilha com antes e depois | C7, DEC-165 | A `api/v12-security` |
| G4-LC-02 | P1 | Permissão negada; ponto fora da região; loja sem ponto | Explica e mantém o preenchido; 422; aprovação bloqueada até o admin informar | C2 a C4, Q6, DEC-157 | A `api/v12-direct-mode`, `pw/v12-leva-b`; MA |

### 3.13 Operação, segurança, ambiente (WB-406, 420)
| ID | Pri | Caso | Passa quando | Rastreio | Cobertura |
|---|---|---|---|---|---|
| G4-OP-01 | P1 | Produção com `none`: sobe sem `MP_*`; webhook 401; `/v1/dev/payments` 404; `fake` recusa o boot | Conforme | Q1, WB-401 C3 | A `api/production-boot`; S13 e R1.0 |
| G4-OP-02 | P1 | Seguir o guia em máquina limpa: subir, seed, admin com 2FA, upload de foto | Tudo funciona sem comando fora do guia | 420 C2 | R1.0. **Falha: BUG-051, BUG-052** |
| G4-OP-03 | P1 | Atualizar versão (build + `up -d`) | Sem 502 | 420 C4 | R1.0. **Falha: BUG-053** |
| G4-OP-04 | P1 | Backup, `test-restore`, restauração real + permissões | Contagens iguais; API volta | 420 C4 | R1.0 (passou) |
| G4-OP-05 | P2 | Variável obrigatória ausente | Não sobe e diz qual | 420 C3 | R1.0 (passou) |
| G4-OP-06 | P2 | Ambiente sem dado de demonstração | 0 lojas, produtos, banners, clientes | 406 C1 | R1.0 (passou: só o admin) |
| G4-OP-07 | P1 | Migrações do zero; down/up 0058 a 0070; papéis `webag_app`/`webag_migrator` | Esquema idêntico; app sem DDL | regra 5, D-06 | A `api/migrations-down`, `api/db-roles`; R1.0 (migrações passaram; **suíte como `webag_app` falha: BUG-056**) |
| G4-OP-08 | P1 | Suíte inteira no HEAD (inclui R2.2 de cupons, flags desligadas) | Verde | Q11, DEC-150 | R1.0 §3.4; CI; `pw/*` na 2ª rodada |
| G4-OP-09 | P2 | Modo manutenção, pausar loja, desligar avisos (guia §8) | Efeito imediato | guia §8 | A `api/wb121-maintenance`, `m/maintenance`; MW |
| G4-OP-10 | P2 | 30 clientes e 10 lojas simultâneos | p95 das buscas <= 1 s, sem 5xx | DEC-148 | k6 `../carga/` contra o servidor do teste (2ª rodada, se houver servidor) |

### 3.14 Transversais: rede, interrupção, aparelho, acessibilidade
| ID | Pri | Caso | Passa quando | Cobertura |
|---|---|---|---|---|
| G4-TX-01 | P1 | Modo avião ao abrir, na sacola, ao confirmar, ao aceitar | Mensagem clara, sem fila silenciosa, sem duplicar | A `m/direct-mode`; MA |
| G4-TX-02 | P2 | Fechar o app no meio do cadastro, do código e do pedido | Retoma sem perder a sacola nem duplicar | MA |
| G4-TX-03 | P1 | Android de entrada (2 GB, 360 dp) em 3G/4G | Sem travar ou fechar; teclado não cobre botão principal | MA-a |
| G4-TX-04 | P1 | Negar notificação e localização | App utilizável; caminho para ajustes | A `m/notices`, `m/location`; MA-i, MA-a |
| G4-TX-05 | P2 | TalkBack/VoiceOver em Início, revisão do pedido, seguir loja | Tudo anunciado e acionável | MA |
| G4-TX-06 | P2 | Fonte do sistema no máximo e tema escuro | Nada cortado ou ilegível | MA |
| G4-TX-07 | P3 | Loja com painel aberto por 2 h; computador suspende | Alerta volta após reconectar | MW |

## 4. Matriz Q1 a Q11 (Security §21.5)
| Q | Casos | Automatizado | Smoke R1.0 |
|---|---|---|---|
| Q1 | OP-01 | sim | S13 + boot |
| Q2 | PD-09 | sim | só o 409 (S12); virada com `fake` é recusada em produção |
| Q3 | LJ-03 | sim | parcial (S66, S68) |
| Q4 | AU-01, AU-02 | sim | S67, S80, S81 |
| Q5 | PD-10, CV-01, CV-03 | sim | S21, S51, S74, S75 |
| Q6 | LC-02 | sim | não |
| Q7 | AU-04 | sim | S84, S85, S87 |
| Q8 | FN-03 | sim | S120 a S125 e 0 linhas em razão/tentativas |
| Q9 | VR-01 a 03 | sim | S130 a S133 |
| Q10 | PD-05 | sim | S53 |
| Q11 | OP-08 | CI | R1.0 §3.4 |

## 5. Roteiro do fundador no aparelho
Não temos device farm. Precisa: 1 Android (de preferência simples), 1 iPhone, 1 computador (admin e lojista). Só depois de: servidor no ar, BUG-051/052/053 corrigidos e builds instalados (guia §5). Faça entre 9h e 20h, **em dados móveis**. Para cada passo anote OK/FALHOU, aparelho, versão do sistema e um print da falha.

### 5.1 Preparação (só no computador)
1. Guia §6 completo (modo de teste, parâmetros, frete, convidados, loja aprovada com 2 produtos, envio de avisos ligado, 2 banners).
2. `cliente_ausente_espera_min` = 5.

### 5.2 Nos dois aparelhos (A = Android, I = iPhone)
| # | Faça | Tem de acontecer | Casos |
|---|---|---|---|
| 1 | Instalar (A: link do teste interno ou APK; I: TestFlight) e abrir | Abre sem aviso de erro, com ícone e nome Webag | VR, WB-406 C4 |
| 2 | Criar conta com e-mail **não** convidado; depois com o convidado; confirmar o código | 1ª recusada; código chega; confirma | CV-01, CV-02 |
| 3 | Cadastrar endereço em casa, **negando** a localização na 1ª vez e permitindo na 2ª | Funciona nas duas | TX-04 |
| 4 | Início: categorias, arrastar e esperar o carrossel, tocar num banner, cada atalho | Sem rolagem lateral; banner troca; destino certo | DS-01, 03, 05, 06 |
| 5 | Favoritar a loja e abrir por Favoritas | Aparece na hora | FV-01 |
| 6 | Ligar "Receber novidades" e aceitar notificações | Texto sobre nome e bairro aparece antes | AV-01 |
| 7 | Fazer pedido; **tocar 2 vezes** em confirmar | 1 pedido; "nada será cobrado"; painel da loja toca | PD-01 a 03 |
| 8 | **Fechar o app.** Loja aceita e marca "saiu para entrega" | Push chega com o app fechado; o toque abre o pedido certo | LJ-02 |
| 9 | Loja informa o código errado e depois o certo | Recusa; conclui | LJ-02, 03 |
| 10 | Loja envia uma novidade | Push chega; toque abre o aviso | AV-10 |
| 11 | Pedir retirada, ligar modo avião no momento de confirmar, desligar e tentar de novo | Nenhum pedido duplicado | TX-01 |
| 12 | Pedir a desistência do pedido entregue e levar o código à loja | "Levar à loja", sem taxa; loja conclui | TR-01 |
| 13 | Aumentar a fonte ao máximo e ligar TalkBack (A) / VoiceOver (I); repetir passos 4 e 7 | Legível e acionável | TX-05, 06 |

### 5.3 Só uma vez (em qualquer aparelho, usar os dois no rodízio)
| # | Faça | Tem de acontecer | Casos |
|---|---|---|---|
| 14 | 2 pedidos; loja marca saída, espera 5 min, "Cliente ausente" nos dois; no app, "Pedir revisão"; admin desbloqueia | Aviso ao cliente; bloqueio só nessa loja; volta a pedir | AU-02 a 04 |
| 15 | Admin grava versão mínima 9.0.0 com o link da Play/TestFlight; reabrir o app; **apagar a versão mínima depois** | "Atualize o app" com link que abre | VR-01 |
| 16 | No celular do lojista, "Usar minha localização" no cadastro da loja (Chrome e Safari) | Preenche o ponto | LC-01 |
| 17 | Voltar `cliente_ausente_espera_min` para 10 | | |

## 6. Exploratório (2ª rodada, navegador e API)
| Charter | Risco buscado | Tempo |
|---|---|---|
| Explorar o pedido direto com loja que pausa/fecha e estoque 1 disputado | pedido inconsistente | 60 min |
| Explorar virada 23:59 (teto diário, cotas de aviso) e 19:59/20:00 | contagem errada | 45 min |
| Explorar o financeiro depois de cancelamentos, devolução parcial e desfazer falta | centavo que não fecha | 60 min |
| Explorar ações do admin com papel Suporte/Operação/Financeiro | permissão indevida | 45 min |

## 7. Fora deste plano
PIX/cartão reais, repasse, cupons (desligados), motoboy Webag, pentest, carga acima do tamanho do teste. Nada aqui valida demanda ou preço (PRD §3).
