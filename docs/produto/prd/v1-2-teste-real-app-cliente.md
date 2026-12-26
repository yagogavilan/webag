# PRD: v1.2 Teste real do app do cliente

Status: G4 aprovado com ressalvas (DEC-171), no `main` (DEC-172), aceite do PO registrado na §14 (2026-12-26); G5 pendente | Dono: product-owner | Data: 2026-12-25 | Histórias: WB-400 a WB-421

Atualizado em 2026-12-25 com DEC-151, DEC-154 a DEC-157, DEC-159, DEC-161 a DEC-167 e a decisão do CEO sobre o `BUG-054`. **O QA testa os critérios deste texto.**

Regras novas: `RN-T##` neste arquivo. Regras existentes: `../regras-de-negocio.md`. Origem: pedido e respostas do fundador em 2026-12-25 (DEC-147, DEC-148). Telas: `../../design/telas/v1-2-*.md`. Lacunas: `../../arquitetura/reviews/v1-2-lacunas-teste-real-2026-12-25.md`. Onde esses dois divergem daqui, ver §12.

## 1. Problema
- O app nunca rodou em operação com cliente e loja. O que trava: pagamento (Mercado Pago real nunca testado, sem credencial), sem servidor e sem aparelho real (`docs/status.md`, 2026-11-20).
- O fundador quer operar tudo como em produção, sem dinheiro, antes de plugar o pagamento, e mudar banners e promoções sozinho.

## 2. O que já existe (não reconstruir)
Mapa completo no documento de lacunas do tech-lead (2026-12-25).

| Pedido | Já existe | O que falta |
|---|---|---|
| Carrossel de banners | `BannerCarousel.tsx` (arrasta, com pontos); 3 banners no seed | Próximo banner aparecendo na borda; mostrar também em Retirada. O fundador viu 1 imagem só: reproduzir (P4) |
| Admin de banners | Tela e API (WB-115), com recorte 2:1 e reordenar | Destino "página de promoção", prévia, duplicar |
| Filtros | Busca com categoria, preço, distância, nota, entrega grátis (WB-014); API ordena por desconto | Atalhos na Início; ordenar por maiores descontos no app |
| Categorias | Faixa que arrasta para o lado | Grade |
| Favoritar loja | Coração e tela de favoritos (WB-019), só em Conta | Acesso pela Início |
| Novidades da loja | Nada (há push do admin, WB-197) | Tudo |
| Concluir sem pagar | Nada | Tudo |

## 3. Objetivo e métrica do teste
**Objetivo:** provar que a operação inteira funciona em aparelhos reais (cadastro, pedido, aceite, entrega ou retirada, comissão, avisos), pronta para receber o pagamento.

**O teste NÃO valida** demanda, preço, disposição a pagar nem aceitação da comissão: são amigos, lojas cadastradas pelo fundador e ninguém paga. Essas hipóteses continuam abertas depois do teste.

**Formato (DEC-148):** fechado, 10 lojas, cerca de 30 clientes, entrega pela loja ou retirada. Duração de 2 a 3 semanas `[HIPÓTESE]`.

| Métrica (fonte: banco, não eventos) | Seguir para o pagamento se | Parar e corrigir se |
|---|---|---|
| Lojas com 1 ou mais pedido concluído | >= 8 de 10 | < 5 |
| Pedidos concluídos | >= 60 | < 20 |
| Pedidos que precisaram de correção manual no banco | 0 | 1 ou mais |
| Concluídos com comissão simulada igual à conta de RN-T04 | 100% | menos de 100% |
| Avisos de loja entregues nos aparelhos com permissão | >= 90% | < 70% |
| Bugs críticos ou altos abertos ao fim | 0 | 1 ou mais |
| Incidente com dado pessoal | 0 | 1 |

Todas as metas são `[HIPÓTESE]`. Limitação: clientes conhecidos do fundador toleram mais falha (viés).

## 4. Escopo e fora do escopo
**Dentro ("o app todo", DEC-148): levas A e B completas**, com o necessário no painel do lojista e no admin, e o guia de go-live.

| Fora | Por quê | Volta quando |
|---|---|---|
| PIX e cartão no app | O fundador pluga depois (`pagamento_no_app`) | Credenciais MP testadas (C3 do parecer do Security) |
| Cobrança, repasse ou estorno de dinheiro real; chave Pix ou QR da loja | Ninguém recebe no teste; fora do app vira golpe e disputa | Pagamento plugado |
| Cupons | Desligados no teste (DEC-147) | Pagamento plugado (R2.3) |
| Contratar servidor, domínio, contas Google, Apple, Expo | O fundador faz depois do app pronto (DEC-148) | Guia de go-live (WB-420) |
| R2.3, R3, R4 e R5 da v1.1; motoboy Webag | Pausadas (DEC-147/148); motoboy depende do J8 | Teste aberto, ou pedido do fundador |
| Curtir, comentar ou responder novidade; chat | Vira rede social e moderação | Sem gatilho definido |
| Loja exportar, segmentar ou escrever para um seguidor específico | LGPD, minimização | Só com parecer |
| Lançamento público e código de convite | O acesso ao teste é por lista de e-mails convidados (RN-T20) | Após o teste |

## 5. Usuários e cenários
- **Cliente:** vê promoção, filtra, favorita, ativa avisos da loja, faz o pedido sem pagar.
- **Lojista:** aceita ou recusa, entrega ou espera a retirada, vê a comissão simulada, vê quem ativou avisos e envia novidade.
- **Admin (fundador):** convida quem participa, cadastra as lojas, troca banner e promoção, liga e limita avisos, desbloqueia clientes, acompanha comissão e resultados.

## 6. Requisitos funcionais
| # | Requisito | Histórias |
|---|---|---|
| RF-01 | Modo de pagamento controlado por parâmetro do admin; sem Mercado Pago no teste | 400, 401 |
| RF-02 | Ciclo completo do pedido sem pagamento, com entrega pela loja ou retirada | 402, 403 |
| RF-03 | Antiabuso e teste fechado por convite | 404, 406 |
| RF-04 | Comissão simulada em pedido, painel, financeiro e relatórios | 417, 405 |
| RF-05 | Cadastro das lojas sem serviço externo; ambiente limpo | 421, 406 |
| RF-06 | Descoberta: grade, atalhos, favoritas | 407, 408, 409 |
| RF-07 | Banners e páginas de promoção | 410, 411, 412 |
| RF-08 | Novidades da loja: opt-in, lista, envio, limites, moderação | 413 a 416, 418, 419 |
| RF-09 | Tudo pronto para o fundador colocar no ar | 420 |

## 7. Regras de negócio
**Modo do teste**
- **RN-T01** `pagamento_no_app` (desligado no teste). Desligado: opção única "Pagar na entrega/retirada, direto à loja", sempre com o aviso "Período de teste: nada será cobrado". Ligado: PIX e cartão como na 1.0; a opção direta some. Os dois nunca aparecem juntos. Cada pedido grava o modo em que nasceu e não muda.
- **RN-T02** Nenhum dado de cartão, chave Pix, CPF para pagamento ou comprovante é pedido ou guardado.
- **RN-T03** O pedido sem pagamento nasce RECEBIDO. Estoque baixa na criação e volta em recusa, cancelamento ou vencimento.
- **RN-T04 Comissão simulada.** Calculada como na RN-10 (base = produtos menos cupom da loja; percentual loja > categoria > padrão), **congelada na criação do pedido** e marcada "simulada, não cobrada". Conta nos totais só em pedido ENTREGUE (resumo, extrato, CSV e relatórios); pedido ainda aberto aparece no extrato e no CSV do lojista zerado, como "ainda não conta" (WB-417 C4, C5); devolução reduz na proporção e nunca aumenta o resultado. Vendas do teste e vendas reais nunca se somam. Nunca vira cobrança, repasse ou dívida, nem depois de ligar o pagamento. Pedido criado com o pagamento ligado tem a mesma conta, como comissão real. Taxa de serviço: não se aplica no teste.
- **RN-T05** Onde a 1.0 diz "1º pedido pago" (push, oferta de marketing, limites de conta), vale "1º pedido feito".
- **RN-T06** Cupons desligados e `entrega_compensacao_tipo` = `nenhuma`.

**Entrega**
- **RN-T07** Entrega pela própria loja ou retirada. A loja escolhe se entrega. A loja marca "Saiu para entrega" e "Entregue" (com o código do cliente). Não há fila de motoboy Webag e nenhum texto do app cita motoboy enquanto o J8 não sair (DEC-156). Taxa de entrega e raio seguem os parâmetros atuais; a taxa aparece no total, como valor da loja, e não é cobrada.

**Antiabuso** (parâmetros do admin; valores `[HIPÓTESE]`, folgados para o teste)

| Chave | Padrão | Faixa |
|---|---|---|
| `pedidos_abertos_sem_pagamento_max` (por conta, endereço e aparelho) | 3 | 1-10 |
| `pedido_sem_pagamento_max_cents` | 100000 | 1000-200000 |
| `pedidos_sem_pagamento_dia_max` (por conta em 24 h corridas) | 5 | 1-50 |
| `loja_nova_pedido_max_cents` (regra já existente; vale o menor dos dois tetos) | 50000 | a partir de 10000 |
| `nao_comparecimento_bloqueio` (ocorrências em 30 dias, por loja) | 2 | 1-5 |
| `cliente_ausente_espera_min` | 10 | 5-120 |
| E-mail confirmado | obrigatório neste modo | fixo |

- **RN-T08** Aberto = qualquer estado diferente de ENTREGUE, CANCELADO, RECUSADO. O teto de 24 h conta o pedido em qualquer estado, inclusive cancelado e recusado.
- **RN-T09** Não comparecimento = retirada vencida ou entrega sem ninguém para receber; "Cliente ausente" só depois de `cliente_ausente_espera_min` desde "Saiu para entrega". Cancelamento pelo cliente dentro das regras não conta, e a falta não conta como cancelamento da loja. O bloqueio vale **só na loja que registrou as faltas**; o cliente é avisado e pode pedir revisão. Operação e Super admin desfazem e desbloqueiam, com motivo (SEC-235, DEC-156, DEC-159).
- **RN-T20 Teste fechado** (flag `teste_fechado`, ligada em produção): só cria conta e pede quem está na lista de convidados, **por e-mail**, e o convite vale com o e-mail confirmado. Celular é só anotação. A comparação ignora maiúsculas, o trecho `+x` e, no Gmail, os pontos. Um convite vale para uma conta; trocar o e-mail da conta solta o convite. Lojistas e equipe também precisam ser convidados (DEC-159, DEC-164, DEC-165).
- **RN-T10** Aceite da loja em 30 min no teste (parâmetro existente; hoje 10).

**Banners e promoções**
- **RN-T11** A página de promoção **não muda preço**: mostra o preço vigente (DEC-088). "De/por" só de promoção já cadastrada (WB-062).
- **RN-T12** Até 6 banners no ar por cidade (parâmetro); até 50 produtos ou 20 lojas por página.
- **RN-T13** Texto e imagem de campanha são oferta: não anunciar percentual, prazo ou frete que o app não cumpra (CDC arts. 30 e 37 `[validar com jurídico]`).

**Novidades da loja**
- **RN-T14 Opt-in** por loja, desligado por padrão, separado do favorito e do marketing da Webag. Antes de ligar, o cliente lê que **a loja verá seu primeiro nome e seu bairro, nunca telefone, e-mail ou endereço**. Desativa a qualquer momento, em 1 toque.
- **RN-T15 Aviso:** texto obrigatório até 120; 1 imagem opcional (JPG, PNG ou WebP até 5 MB); sem link nem telefone; visível por 7 dias na loja. Envio entre 9h e 20h; fora disso fica agendado para as 9h.
- **RN-T16 Lista de quem ativou:** só primeiro nome e bairro (do endereço padrão; sem endereço, "Bairro não informado") e o total. Só o dono da própria loja. Sem exportação.
- **RN-T17 Limite por loja**, definido pelo admin: por **dia** (calendário), **semana** (segunda a domingo) e **mês** (calendário), no horário de São Paulo. 1 aviso enviado = 1 unidade, seja qual for o número de destinatários. Os três valem juntos. Padrão para loja nova: 1, 2 e 8 `[HIPÓTESE; o fundador ajusta por loja]`; 0 desativa; dia <= semana <= mês. Além dos limites, a **notificação** de cada loja tem uma chave liga/desliga: loja nova nasce **desligada** e o Super admin liga. Desligada ou com limite zero, a loja ainda publica na própria página, sem avisar ninguém e sem consumir limite (DEC-149, DEC-156).
- **RN-T18 Consumo:** aviso agendado conta no dia do envio; cancelar antes devolve; apagar depois de enviado não devolve; falha sem nenhum envio não conta; publicar sem seguidor não conta.
- **RN-T19 Teto por cliente**, somando todas as lojas: 3 push por dia e 10 por semana (parâmetros `[HIPÓTESE]`); o excedente fica só na página da loja.

## 8. Requisitos não funcionais
- **Desempenho:** Android de entrada e 3G; imagens em variante reduzida; a Início não espera os banners para mostrar categorias e lojas.
- **Offline:** criar pedido e enviar aviso exigem conexão; sem fila silenciosa; reenvio não duplica.
- **Acessibilidade:** alvo de toque de 44 pt ou mais; leitor de tela em grade, carrossel e atalhos; nada só por cor.
- **LGPD:** consentimento de novidades registrado (loja, data, versão do texto), art. 7º, I; entra na exportação e na exclusão; inventário e política de privacidade atualizados antes de ligar, incluindo o que a loja vê (nome e bairro na lista; dados de contato no pedido). O registro de quem recebeu cada aviso é apagado após 30 dias (`retencao_aviso_destinatario_dias`, DEC-165) `[HIPÓTESE; validar com jurídico]`; a lista de bloqueados mostra o e-mail mascarado e o motivo do desbloqueio não leva dado pessoal.
- **Segurança:** threat model antes da DoR para 400 a 404, 413 a 419 (pedido sem pagamento, lista de seguidores, upload, push, limites).
- **Verificação:** critério marcado **[go-live]** depende de conta ou servidor do fundador. No G4 local vale evidência local; ele fica aberto no checklist da WB-420 até ser testado no ar.

## 9. Histórias e critérios de aceite

### WB-400 Concluir pedido sem pagar no app (Must)
Como cliente, quero concluir o pedido sem pagar, para comprar durante o teste.
- **C1** Dado `pagamento_no_app` desligado, quando chego à revisão, então vejo só "Pagar na entrega" (ou "na retirada"), o total e "Período de teste: nada será cobrado", sem campo de cartão, CPF ou PIX.
- **C2** Dado que confirmo, então o pedido fica RECEBIDO e a loja é alertada em até 5 s com o painel aberto.
- **C3** Dado o pedido, então vejo o telefone em que a loja pode falar comigo e posso trocar antes de confirmar.
- **C4 (erro)** Dado queda de conexão ou toque duplo ao confirmar, então existe no máximo 1 pedido e eu o vejo em "Meus pedidos".
- **C5 (erro)** Dado loja fechada, estoque esgotado, preço alterado ou endereço fora do alcance, então valem as regras atuais (WB-023 C3 a C5) e nenhum pedido é criado.
- **C6 (permissão)** Dado visitante, então preciso entrar. Dado e-mail não confirmado, quando envio o pedido, então ele não é criado (422 `EMAIL_UNVERIFIED`), vejo "Falta confirmar seu e-mail para fazer o pedido. Sua sacola continua salva.", confirmo o código e volto à revisão. Dado conta sem convite válido no teste fechado, então 403 `NOT_INVITED`, "O teste é fechado e o e-mail desta conta não está na lista de convidados. Fale com o suporte.", e a sacola é mantida.
- **C7 (vazio)** Dado sacola vazia, então não há como chegar à revisão.
- **C8** Dado o pedido sem pagamento, então nenhum texto de tela, push ou e-mail diz "pago", "pagamento recebido" ou "estorno".

### WB-401 Operar sem Mercado Pago (Must)
Como fundador, quero cadastrar lojas e receber pedidos sem conta de pagamento, para rodar o teste.
- **C1** Dado o modo desligado, quando aprovo uma loja com 1 produto ativo e sem conta Mercado Pago, então ela aparece no app.
- **C2** Dado o modo desligado, então nem o cadastro da loja, nem o painel, nem o admin pedem conta, chave ou etapa do Mercado Pago.
- **C3** Dado produção sem nenhuma chave do Mercado Pago e modo desligado, então o sistema sobe; o provedor de simulação `fake` continua recusado em produção.
- **C4 (erro)** Dado tentativa de ligar o modo sem credenciais válidas, então é recusada com "Configure o Mercado Pago antes".
- **C5** Dado que vou ligar com credenciais válidas, então vejo quantas lojas sumirão por não ter conta e confirmo; o painel dessas lojas mostra o que falta.
- **C6 (permissão)** Só o super admin, com segundo fator e motivo, muda o parâmetro; a mudança é auditada.

### WB-402 Loja atende e entrega (Must)
Como lojista, quero levar o pedido até o fim pelo painel, para operar sem a Webag.
- **C1** Dado um pedido sem pagamento, então vejo na fila, no detalhe e na comanda "Pedido de teste: não cobrar", o total e se é entrega ou retirada.
- **C2** Dado RECEBIDO, quando recuso com motivo, então vira RECUSADO, o estoque volta e o cliente é avisado.
- **C3 (limite)** Dado que não respondo no prazo de aceite, então o pedido é cancelado e o cliente avisado.
- **C4** Dado entrega, quando marco "Saiu para entrega", então o cliente é avisado; quando informo o código dele, o pedido vira ENTREGUE.
- **C5 (erro)** Dado código errado, então não conclui e mostra o motivo. Dado ninguém para receber e passados 10 min de "Saiu para entrega" (`cliente_ausente_espera_min`), registro "Cliente ausente", o cliente é avisado e o caso conta para RN-T09, não como cancelamento da loja. Antes do tempo, o registro é recusado (409).
- **C6** Dado retirada, então concluo com o código, sem nenhum passo de recebimento de dinheiro.
- **C7 (vazio)** Dado nenhum pedido, então o estado vazio atual.
- **C8 (permissão)** Loja e funcionário com permissão de pedidos agem só na própria loja.

### WB-403 Cancelar, desistir e trocar sem dinheiro (Must, piso)
Como cliente, quero cancelar ou devolver com facilidade, para testar o fluxo inteiro.
- **C1** Dado RECEBIDO ou ACEITO, quando cancelo, então cancela na hora com "Nada foi cobrado".
- **C2** Dado EM_SEPARACAO ou entrega atrasada, então valem os fluxos atuais (WB-028 C2, WB-253), sem estorno.
- **C3** Dado pedido entregue, quando peço troca, desistência ou defeito no prazo, então o fluxo atual segue até concluir, sem etapa de dinheiro nem taxa; a única opção de devolução é "Levar à loja".
- **C4** Dado devolução concluída, então a comissão simulada é reduzida na proporção e o resultado da loja nunca aumenta (RN-T04); desistência total zera comissão e resultado daquele pedido (resumo, extrato, CSV e detalhe).
- **C5** Dado "Não recebi meu pedido", então abre a disputa atual (WB-037) sem prometer estorno.
- **C6 (permissão)** Cliente só age nos próprios pedidos.
- **C7** Dado o modo desligado, quando abro "Política de trocas" na loja ou no produto, então não há taxa de coleta, "Coleta em casa" nem reembolso pelo app; com o modo ligado, os textos atuais, com a taxa. Na prévia do painel do lojista vale a mesma regra.
- **C8** Dado uma troca de pedido feito sem pagamento, então os textos continuam sem dinheiro mesmo depois de ligar o pagamento (vale o modo do pedido); troca de pedido pago no app mostra o fluxo com dinheiro.

### WB-404 Limites contra abuso (Must, piso)
Como lojista, quero proteção contra pedido falso, para não separar mercadoria à toa.
Em toda recusa abaixo o pedido não é criado e a sacola é mantida.
- **C1** Dado 3 pedidos abertos (conta, endereço ou aparelho), quando tento o 4º, então "Você já tem um pedido em andamento. Conclua ou cancele para pedir de novo." (`OPEN_ORDER_LIMIT`), com "Ver pedido" quando o pedido aberto é meu; nunca mostra pedido de outra conta.
- **C2** Dado total acima do teto do teste, então "No período de teste o pedido vai até R$ X." (`DIRECT_ORDER_LIMIT`). Dado loja nova e total acima do teto dela (R$ 500,00), então a mensagem informa o teto da loja nova.
- **C3** Dado 2 não comparecimentos em 30 dias na mesma loja, quando peço nela, então `ORDERS_BLOCKED` com "Esta loja registrou que você não recebeu pedidos anteriores. Você pode pedir em outras lojas ou abrir o pedido e pedir uma revisão." e "Ver pedido e pedir revisão"; nas outras lojas o pedido é aceito e navegar continua liberado.
- **C4** Dado 1 vaga e 2 pedidos simultâneos, então só 1 é criado.
- **C5 (permissão)** Só Operação e Super admin desbloqueiam, com motivo (5 a 300 letras) auditado; Suporte só vê; a aba "Desbloqueados" mostra motivo e autor a todos os perfis da tela; a loja não vê o histórico do cliente em outras lojas.
- **C6 (limite)** Dado 5 pedidos criados nas últimas 24 h (cancelados e recusados contam), quando tento o 6º, então 429 `DAILY_ORDER_LIMIT` com "Você chegou ao limite de pedidos em 24 horas neste teste. Sua sacola continua salva: tente de novo mais tarde.", sem "Tentar de novo" e sem falar em "amanhã".
- **C7** Dado um pedido com falta, quando peço revisão (texto opcional até 300 letras), então o admin é alertado e o pedido mostra "Revisão pedida"; o bloqueio segue até alguém desfazer a falta.

### WB-417 Comissão simulada (Must)
Como fundador, quero a comissão calculada e visível em todo o teste, para conferir a conta antes de cobrar de verdade.
- **C1** Dado percentual 10% (padrão, DEC-154), produtos R$ 100,00, entrega da loja R$ 6,00, quando o pedido é criado, então o detalhe no painel da loja e no admin mostra comissão de R$ 10,00 e resultado da loja de R$ 96,00, marcados "Simulada, não cobrada".
- **C2** Dado o app do cliente, então a comissão não aparece em nenhuma tela.
- **C3** Dado o financeiro do admin num período, então vejo a comissão simulada dos pedidos ENTREGUE, por loja e no total, separada da real (R$ 0,00), e nada em "a receber", cobrança ou repasse.
- **C4** Dado o extrato do lojista no modo direto, então "Vendas do teste" e "Vendas reais" são listas separadas e cada pedido entregue mostra bruto, comissão e resultado, marcados "Simulado", sem status de repasse. Dado um pedido aberto (RN-T08), então aparece com comissão R$ 0,00, líquido (resultado) R$ 0,00 e a situação "ainda não conta"; quando vira ENTREGUE, passa a mostrar os valores; se cancelado ou recusado, continua zerado.
- **C5** Dado 10%, 2 pedidos ENTREGUE e 2 RECEBIDO, todos com R$ 50,00 de produtos, sem entrega nem devolução, quando exporto o CSV do teste, então a soma da comissão é R$ 10,00 e a do líquido R$ 90,00, iguais ao resumo. As 2 linhas abertas saem como a de cancelado: `vendas`, `entrega`, `estornos`, `comissao` e `liquido` 0,00, com `situacao` = "ainda não conta". Toda linha do teste cumpre `vendas + entrega - estornos - comissao = liquido` e `comissao_tipo` diz `simulada` ou `real`; nenhum total soma as duas. No relatório do admin, teste e real aparecem lado a lado, sem total somado.
- **C6** Dado pedido cancelado, recusado ou com "Cliente ausente", então não entra nos totais de comissão.
- **C7** Dado que o admin muda o percentual, então só pedidos novos usam o novo valor.
- **C8 (prova da virada)** Dado um ambiente de teste com 2 pedidos ENTREGUE com R$ 10,00 simulados cada, quando ligo `pagamento_no_app` com o Mercado Pago em sandbox e pago um 3º pedido igual, então o 3º mostra R$ 10,00 **reais** no financeiro e no extrato, os 2 antigos continuam R$ 10,00 simulados e fora de repasse, e a virada foi feita só pelo parâmetro e configuração: **sem migração, script, edição de dados ou versão nova do app**.
- **C9 (vazio)** Dado período sem pedido entregue, então "Sem comissão no período" e R$ 0,00.
- **C10 (permissão)** Loja vê só a própria; financeiro consolidado só para o admin com essa permissão.

### WB-421 Cadastrar loja sem serviço externo de localização (Must)
Como fundador, quero cadastrar as 10 lojas sem contratar geocodificador, para não travar no go-live.
- **C1** Dado nenhum serviço de localização configurado e um CEP sem coordenada, quando o lojista está na loja e toca "Usar minha localização", então o cadastro conclui.
- **C2** Dado que não posso estar na loja, então o admin informa latitude e longitude, com motivo auditado.
- **C3 (erro)** Dado localização negada, então explica como permitir ou pedir ao admin; o preenchido não se perde.
- **C4 (erro)** Dado ponto fora da região atendida, então não envia e diz por quê.
- **C5 (permissão)** Só o dono da loja e o admin definem o ponto (no admin: Super admin e Operação; Suporte só vê).
- **C6** Dado loja sem ponto, então o admin não consegue aprovar e vê o motivo (DEC-157).
- **C7** Dado loja aprovada, quando o ponto muda mais de 500 m, então o admin recebe um alerta `[HIPÓTESE, revisar após o teste]` (DEC-165).

### WB-406 Ambiente do teste (Must)
Como participante, quero ver só o que é do teste e regras verdadeiras, para confiar no que uso.
- **C1** Dado o ambiente recém-criado, então não há loja, produto, avaliação, banner, cupom nem cliente de demonstração.
- **C2** Dado o cadastro, então os termos dizem: é um teste, nada é cobrado, entrega pela loja ou retirada, sem cupom, o que a loja vê e o canal de suporte.
- **C3** Dado os textos do app, então nenhum promete PIX ou cartão enquanto o modo está desligado.
- **C4 [go-live]** Dado o app instalado num Android de entrada e num iPhone, em rede móvel (DEC-155), então cadastro, código por e-mail, pedido e alerta à loja funcionam.
- **C5 (erro)** Dado versão incompatível, então "Atualize o app" com o link (WB-035 C5).
- **C6 (convite)** Dado teste fechado ligado, quando crio conta (app ou painel do lojista) com e-mail fora da lista, então 403 `NOT_INVITED`, "O teste é fechado. Use o e-mail do seu convite ou fale com quem convidou você.", nada é criado e o preenchido continua na tela.
- **C7 (erro)** Dado "Corrigir e-mail" para endereço fora da lista, então o mesmo 403 e texto no campo; o e-mail anterior e o código já enviado continuam valendo. Nova tentativa em menos de 60 s recebe 429 e a mensagem de espera da tela (DEC-167).
- **C8** Dado o admin (Super admin ou Operação), quando adiciona ou remove um convidado, então a lista mostra "E-mail confirmado" ou "Ainda não confirmou"; quem foi removido não faz novos pedidos (C6 da WB-400). Outros perfis: "Sem acesso".
- **C9** Dado a lista vazia e o teste fechado ligado, então ninguém cria conta e a tela do admin avisa.

### WB-407 Categorias todas na tela (Must)
Como cliente, quero ver todas as categorias de uma vez, para escolher sem arrastar.
- **C1** Dado até 10 categorias com oferta e tela de 360 pt com fonte padrão, então todas aparecem em até 2 linhas, sem rolagem lateral.
- **C2** Dado 11 ou mais, então todas continuam na tela: a grade ganha linhas, sem rolagem lateral e sem célula "Todas" (spec `v1-2-app-cliente-teste.md` §1.2).
- **C3** Dado fonte do sistema ampliada, então a grade ganha linhas, sem cortar nome nem rolar para o lado, com toque de 44 pt ou mais.
- **C4 (vazio)** Categoria sem loja visível não aparece; sem nenhuma, a grade some sem espaço vazio.
- **C5 (erro)** Dado falha ao carregar, então "Tentar de novo" e o resto da Início segue.

### WB-408 Atalhos e filtros (Must)
Como cliente, quero filtrar em 1 toque, para achar oferta e loja boa.
- **C1** Dado a Início, então vejo "Filtros", "Maiores descontos", "Melhor avaliação", "Menor preço" e "Favoritas" sem rolagem lateral. Sem nenhuma loja com 3 avaliações ou mais, "Melhor avaliação" (atalho, ordenação e filtro) não aparece e ficam 4 atalhos.
- **C2** Dado "Descontos", então produtos com promoção vigente, do maior percentual para o menor; sem nenhum, "Nenhuma oferta agora".
- **C3** Dado "Avaliação", então lojas com 3 ou mais avaliações primeiro, por nota; depois as "Novo".
- **C4** Dado "Filtros", então combino uma ou mais categorias, preço mínimo e máximo, desconto mínimo (10, 20, 30%), nota da loja, distância, abertas agora, entrega grátis e "Aceita troca"; aplico em "Ver resultados" (sem contagem) e cada filtro ativo, inclusive cada categoria, fica visível e removível.
- **C5 (erro)** Dado mínimo maior que o máximo, então erro no campo (WB-014 C2); dado sem conexão, então os filtros continuam marcados e há "Tentar de novo".
- **C6 (vazio)** Dado nenhum resultado, então "Nada com esses filtros" e "Limpar filtros".
- **C7** Dado frete grátis desligado, então "Entrega grátis" não aparece.

### WB-409 Loja favorita à mão (Must)
Como cliente, quero favoritar lojas e abri-las a partir da Início, para voltar rápido.
- **C1** Dado login, quando toco o coração (no card ou na loja), então ela entra em "Favoritos", acessível a 1 toque da Início e por Conta.
- **C2 (vazio)** Dado nenhuma, então "Nenhuma loja favorita ainda" e "Ver lojas".
- **C3 (permissão)** Dado visitante, então entra e a loja fica favoritada ao voltar (WB-005 C2); cada um vê só as suas.
- **C4 (erro)** Dado falha ao salvar, então o coração volta e há aviso.
- **C5** Loja fechada mostra o horário; suspensa ou fora de alcance, "Indisponível" com opção de remover.
- **C6** Favoritar **não** ativa novidades.

### WB-410 Carrossel de banners (Must)
Como cliente, quero passar pelas promoções arrastando, para ver todas.
- **C1** Dado 2 ou mais banners vigentes, então arrasto um por vez, vejo parte do próximo e o indicador, e sem tocar o carrossel troca sozinho a cada cerca de 5 s (DEC-151).
- **C2** Dado 1, sem indicador, sem troca e sem "Pausar"; dado 0, a área não aparece; vale também no modo Retirada.
- **C3** Dado imagem que falha, então substituto com o título, sem espaço em branco.
- **C4** Dado toque, então abre loja, produto, categoria ou página de promoção; destino encerrado some do carrossel.
- **C5** Dado o dedo na tela, então não troca; ao soltar, a próxima troca vem cerca de 8 s depois. Dado que toco em "Pausar", então não troca mais naquela sessão, até eu continuar.
- **C6 (acessibilidade)** Dado "reduzir movimento" ou leitor de tela ligado, sem conexão, app em segundo plano ou carrossel fora da tela, então não troca sozinho.

### WB-411 Publicar banner sem ajuda (Must)
Como admin, quero trocar banners em poucos passos, para mudar campanha sem desenvolvedor.
- **C1** Dado "Novo banner", então envio a imagem, escolho destino e período, vejo a prévia como no app e publico; aparece em até 5 min.
- **C2** Dado imagem fora de 2:1, então recorto na tela; acima de 5 MB ou formato inválido, erro claro.
- **C3** Dado a lista, então mudo a ordem, desativo e duplico sem reenviar imagem.
- **C4 (erro)** Dado fim antes do início, destino inativo ou acima do limite de RN-T12, então não publica e diz por quê.
- **C5 (vazio)** "Nenhum banner. O app não mostra o espaço".
- **C6 (permissão)** Só quem hoje publica banner (WB-115); auditado.
- **C7** Dado o teste, então "Campanha" e "Cupom" não aparecem como destino de banner novo (DEC-162).

### WB-412 Página de promoção (Must)
Como admin, quero montar uma página com imagem, texto e itens escolhidos, para fazer campanha.
- **C1** Dado nova página, então informo título (até 40), texto (até 200), imagem, período, cidade e **produtos ou lojas**, na ordem que eu quiser, e a escolho como destino de um banner.
- **C2** Dado que o cliente toca o banner, então vê imagem, texto, validade (se houver fim) e os itens na ordem, com o preço vigente.
- **C3** Item esgotado, pausado, removido ou de loja indisponível some da página.
- **C4 (vazio)** Sem item disponível, o banner sai do carrossel e a página mostra "Sem itens disponíveis agora."; com o período encerrado, "Esta promoção terminou."; nos dois casos há "Ver ofertas".
- **C5 (erro)** Sem título ou sem item, não publica.
- **C6 (permissão)** Mesma permissão de banners; a loja não cria nem edita.

### WB-413 Ativar novidades de uma loja (Must)
Como cliente, quero escolher de quais lojas receber aviso, para não ser incomodado.
- **C1** Dado a página da loja, então vejo "Receber novidades e promoções desta loja", desligado, com o texto "A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço".
- **C2** Dado que ligo, então o consentimento é registrado com a versão do texto e, sem permissão de push no aparelho, o app a pede nesse momento.
- **C3 (erro)** Dado permissão negada, então "Os avisos estão desligados no celular" com "Abrir ajustes"; falha ao salvar volta a chave.
- **C4** Dado que desativo (na loja, em Favoritos ou em Conta), então não recebo mais, inclusive envio já agendado, e saio da lista da loja.
- **C5 (vazio)** "Você não recebe novidades de nenhuma loja".
- **C6 (permissão)** Visitante entra, volta à loja e precisa confirmar; a chave não liga sozinha.
- **C7** Dado exclusão de conta, então as adesões são apagadas.

### WB-418 Ver quem ativou os avisos (Must)
Como lojista, quero ver quem ativou os avisos da minha loja, para saber para quem falo.
- **C1** Dado seguidores ativos, então vejo o total e, por pessoa, **só** primeiro nome e bairro (com a notificação desligada a lista continua visível).
- **C2** Dado a tela e os dados que o navegador recebe, então não há sobrenome, telefone, e-mail, endereço nem identificador da conta do cliente.
- **C3** Cliente sem endereço aparece com "Bairro não informado".
- **C4** Cliente que desativou ou excluiu a conta não aparece ao recarregar.
- **C5 (vazio)** "Ninguém ativou os avisos ainda".
- **C6 (erro)** Falha mostra "Tentar de novo", sem lista parcial sem aviso.
- **C7 (permissão)** Só o dono, só da própria loja; funcionário e outra loja são recusados; não há botão de exportar.

### WB-419 Limites de avisos por loja (Must)
Como fundador, quero definir quantos avisos cada loja envia por dia, semana e mês, para controlar o incômodo.
- **C1** Dado "Notificações das lojas" no admin, quando salvo os 3 limites de uma loja, então passam a valer na hora e a loja vê os novos números; a tela mostra uso de cada janela, inscritos e histórico de envios.
- **C2** Dado loja nova, então nasce com a notificação desligada e os limites padrão; mudar o padrão vale só para lojas aprovadas depois.
- **C3 (erro)** Valor vazio, negativo, não inteiro ou acima de 999, ou dia > semana > mês violado, não salva e aponta o campo.
- **C4** Dado notificação desligada ou limite 0, então a loja vê "A notificação no celular está desligada para sua loja." e só pode publicar na própria página (WB-414 C10).
- **C5** Dado limite reduzido abaixo do já enviado, então a loja fica bloqueada até a janela virar; o histórico não muda.
- **C6** Toda mudança (chave, limite, padrão) é auditada (quem, quando, loja, antes e depois).
- **C7 (permissão)** Só o super admin liga, desliga e altera limites; Operação só vê; Financeiro e Suporte sem acesso; a loja nunca altera o próprio limite.
- **C8** Dado que desligo a loja com aviso agendado, então ele não sai e não conta no limite.

### WB-414 Loja publica e envia um aviso (Must)
Como lojista, quero enviar uma novidade, para chamar quem gosta da loja.
- **C1** Dado texto válido (imagem opcional), quando confirmo "Enviar para N clientes", então o aviso aparece na página da loja e é enviado.
- **C2** Dado a tela de envio, então vejo "Restam hoje X de A, na semana Y de B, no mês Z de C", atualizado após cada envio.
- **C3 (limite)** Dado qualquer janela esgotada, então o botão fica bloqueado com qual limite acabou e quando libera (ex.: "Limite de hoje atingido (1 de 1). Libera amanhã"); o rascunho é mantido.
- **C4** Dado 1 envio restante e 2 tentativas simultâneas, então só 1 é aceita.
- **C5 (erro)** Texto acima de 120, link, telefone, imagem inválida ou falha de envio não consomem limite e dizem o motivo; o texto não se perde.
- **C6** Dado fora de 9h-20h, então agenda para as 9h e posso cancelar antes (RN-T18).
- **C7 (vazio)** Sem seguidor, posso publicar só na página; histórico vazio: "Você ainda não enviou novidades".
- **C8** Dado o histórico, então cada aviso mostra data, autor, texto e quantos receberam; fica registrado para auditoria mesmo se apagado.
- **C9 (permissão)** Só o dono, na própria loja; loja suspensa não envia. No 1º envio a loja aceita que o anunciado é oferta a cumprir.
- **C10** Dado notificação desligada ou limite zero, quando uso "Publicar só na página da loja", então o aviso aparece na página, ninguém recebe push e nenhum limite é consumido (DEC-156).

### WB-415 Receber o aviso (Must)
Como cliente que ativou, quero o aviso no horário certo, para aproveitar sem incômodo.
- **C1** Dado um envio, então só quem ativou aquela loja recebe e o toque abre o aviso na loja.
- **C2** Dado o teto de RN-T19 atingido, então não recebo push; o aviso fica na loja.
- **C3** Tentativa repetida gera no máximo 1 push por aviso e aparelho; há uma única nova tentativa, só quando é certo que o envio não foi recebido pelo serviço de push (DEC-162, DEC-163).
- **C4 (erro)** Aviso apagado antes do toque mostra "Aviso removido".
- **C5 (permissão)** Quem só favoritou não recebe.
- **C6 [go-live]** Em Android real com o app fechado, o push chega e o toque abre o aviso.

### WB-416 Moderar e denunciar avisos (Must)
Como admin, quero remover aviso impróprio, para proteger clientes e cumprir as regras das lojas de apps.
- **C1** O cliente logado denuncia um aviso (motivos da WB-038).
- **C2** Na fila, removo com motivo: o aviso some e a loja é informada. O Super admin pode também desligar os envios dela.
- **C3 (vazio)** "Nada para revisar". **C4 (permissão)** Só admin de moderação remove; desligar o envio é só do Super admin (Operação recebe 403, DEC-163); auditado.

### WB-405 Acompanhar o teste (Must)
Como fundador, quero os números do teste em um lugar, para decidir se ligo o pagamento.
- **C1** Dado um período, então vejo por loja: pedidos, aceitos, concluídos, recusados, cancelados por ator, não comparecimentos, comissão simulada, seguidores, avisos enviados e clientes com 2 ou mais pedidos.
- **C2 (vazio)** "Sem pedidos no período".
- **C3 (permissão)** Só admin; exportação sem dado pessoal de cliente.

### WB-420 Guia de go-live (Must)
Como fundador, quero um guia do que contratar, criar e configurar, para colocar o app no ar depois que ele estiver pronto.
- **C1** O guia lista em ordem cada item (servidor, domínio e DNS, e-mail, armazenamento, backup, Expo, Firebase para push, Google, Apple) com: para que serve, o que copiar e onde colar, custo com fonte e data ou `[HIPÓTESE]`, e o que não funciona sem ele.
- **C2** Numa máquina limpa com Docker, seguindo só o guia, o sistema sobe com banco vazio e acesso de admin (R1.0 provada, DEC-148); evidência registrada pelo QA.
- **C3 (erro)** Variável obrigatória ausente impede a subida e diz qual é.
- **C4** O guia traz backup com restauração testada, atualização e volta à versão anterior, e avisa que toda correção no app exige nova instalação.
- **C5** A geração do app Android e iOS fica configurada, faltando só os identificadores e chaves das contas.
- **C6** Há checklist pós-publicação com todos os itens **[go-live]**, em especial push em aparelho e e-mail.
- **C7** Nenhum segredo no repositório; nada é contratado, criado ou pago pelo time.

**Eventos:** `order_placed {payment_mode}`, `offline_limit_hit {reason_code}`, `home_shortcut_clicked {shortcut}`, `campaign_page_viewed {page_id}`, `store_follow_changed {store_id, on}`, `store_notice_published {store_id}`, `store_notice_blocked {store_id, window}`, `store_notice_opened {store_id}`. Sem dado pessoal. Eventos do app só com `coleta_eventos` ligada (J24).

## 10. Entrega, ordem de corte, dependências e riscos

### 10.1 Ordem de construção
As duas levas fazem parte da entrega; o app só está pronto com ambas, G4 local aprovado e R1.0 provada (DEC-148). A leva serve para ordenar e revisar. Isto substitui o "abre só com a leva A" da DEC-147.

| Leva | Histórias |
|---|---|
| A (pedido ponta a ponta) | 400, 401, 402, 403, 404, 417, 421, 406, 407, 408, 409, 410, 411 |
| B (campanhas, novidades, go-live) | 412, 413, 418, 419, 414, 415, 416, 405, 420 |

Estimativa do tech-lead: ~35 UT (O 22, M 33, P 56) `[HIPÓTESE, não calibrada]`. **Ela não inclui** 418, 419, a tela e os relatórios da 417, a escolha manual de itens da 412 nem o guia (420): reestimar.

### 10.2 Ordem de corte (só se estourar, e só com aprovação do fundador)
Nada é cortado por padrão. Se a estimativa ou o andamento passar da linha de base registrada pelo PM, o PO leva ao fundador o próximo item da lista; o "sim" vai para `decisoes.md` antes do corte.
1. Imagem no aviso da loja (fica só texto).
2. Prévia, duplicar e recorte na tela (WB-411 C1 a C3 reduzidos).
3. Página de promoção por escolha manual vira regra (loja, categoria, desconto mínimo).
4. WB-408 só com "Descontos" e "Filtros".
5. WB-405 (usar lista de pedidos e financeiro).
6. Push dos avisos (aviso só na página da loja; WB-415).
7. WB-412 inteira.

**Nunca cortar:** 400 a 404, 406, 417, 420, 421 e as regras de privacidade de 413 e 418.

### 10.3 Riscos
| Risco | Mitigação | Resto que fica |
|---|---|---|
| Ler o teste como prova de demanda | §3 diz o que ele não valida; entrevistas com lojistas fora do círculo continuam | Comissão e pagamento seguem não validados |
| Cliente ou loja acha que é venda de verdade | Aviso "nada será cobrado" no pedido, na comanda e nos termos | Se houver entrega de mercadoria, alguém arca (P1) |
| Loja identifica o cliente por nome e bairro | Opt-in claro, sem contato, sem exportação, só dono | Em cidade pequena a identificação é possível; consentimento é a base |
| Ligar o pagamento com a loja ainda entregando | Decidir, antes de ligar, quem entrega e quem fica com a taxa: hoje o modo pago trata a taxa como receita da Webag (DEC-036) | Decisão futura do fundador |
| Push não testável antes das contas | Itens [go-live]; aviso também fica na página da loja | Falha só aparece no ar |
| Dado real em ambiente nunca executado | WB-420 C2 e C4; condições C1, C2, C4, C5, C7 do Security; SEC-200 | Incidente vira problema de LGPD |
| Responsabilidade da Webag (CDC arts. 7º e 25) | Parecer jurídico, termos do teste, lojas conhecidas | Não sou advogado |

### 10.4 O que depende do fundador (depois do app pronto)
| # | Item | Sem isso |
|---|---|---|
| F-1 | Servidor, domínio, e-mail transacional, armazenamento de imagens, segredos em cofre | Não há teste no ar |
| F-2 | Contas Expo, Firebase, Google e Apple | Sem instalação nem push |
| F-3 | Razão social ou identificação, encarregado, revisão jurídica dos textos e das novidades (C5, C10, J8) | Teste sob risco não avaliado; novidades não ligam |
| F-4 | 10 lojas com fotos, produtos, tabela de entrega, pedido mínimo; limites de aviso por loja | Nada para testar |
| F-5 | WhatsApp e horário de suporte | Reclamação sem destino |
| F-6 | Autorização escrita para produção, após G4 (regras 3 e 6) | Não publica |

### 10.5 Dependências do time
- **Tech Lead e devs:** contrato dos dois modos já no 1º app; reestimar (§10.1).
- **Designer:** ajustar o que está em §12 e desenhar lista de seguidores, limites no admin, contador e bloqueio, comissão simulada em painel e financeiro.
- **Security:** threat model (§8) e parecer sobre dispensar a C3 com o modo desligado.
- **QA:** G4 local, com o modo desligado e ligado (sandbox).

## 11. Prontidão para estimativa (DoR)
Histórico: a construção foi encerrada (DEC-167). Todas as histórias têm critérios testáveis e podem ser estimadas. Para entrar em sprint falta:

| Histórias | Falta |
|---|---|
| 400 a 404 | Threat model; contrato; ajuste de texto no spec do checkout |
| 417, 418, 419 | Spec de tela; contrato; threat model (418, 419) |
| 413 a 416 | Threat model; ajuste dos specs (§12); contrato |
| 412 | Contrato; estimar escolha manual |
| 405, 420, 421 | Spec de tela (405, 421); contrato |
| 406 a 411 | Contrato só onde muda (408, 411); resto pronto |

## 12. Onde este PRD prevalece sobre design e arquitetura
| Tema | Documento diz | Vale |
|---|---|---|
| Lista de seguidores | Design e tech-lead: a loja só vê a contagem | Primeiro nome e bairro, avisado no opt-in (DEC-148) |
| Limite de avisos | Design: 2 por semana; tech-lead: 2 por semana e 3 por cliente | RN-T17 a T19: dia, semana e mês por loja |
| Checkout e comanda | Design: "Você paga R$ X quando receber" | "Período de teste: nada será cobrado" (RN-T01) |
| Carrossel com "economia de dados" | Design §1.1: não troca sozinho | Não é critério desta versão (o app não detecta); as demais travas do design valem (WB-410) |
| Destino de banner "lista pronta" e cupom | Design inclui | Fora do teste; usar página de promoção |
| Itens da página de promoção | Tech-lead: por regra | Escolha manual (WB-412 C1); regra é o corte 3 |
| Entrega no teste | Tech-lead: considerar só retirada | Loja ou retirada (DEC-148) |

## 13. Perguntas em aberto
| # | Pergunta | Quem | Recomendação do PO |
|---|---|---|---|
| P1 | Haverá entrega de mercadoria de verdade sem pagamento? As 10 lojas têm donos reais? | Fundador | Combinar por escrito, antes, quem arca; tratar lojas e pessoas como reais para LGPD |
| P2 | Respondida: comissão padrão de 10% (DEC-154) | Fundador | Ajustável no admin |
| P3 | Há CNPJ ou outra identificação para os textos legais? | Fundador e jurídico | Sem identificação, não abrir a terceiros |
| P4 | Plataformas respondidas: iPhone e Android (DEC-155). Segue: onde o fundador viu 1 banner só e o app sem menus? | Fundador e mobile-dev | Conferir as duas no roteiro em aparelho do QA |

## 14. Aceite do PO — 2026-12-26
Base: `main` (PR #4, DEC-172). Evidência: QA `../../qa/relatorios/g4-v1-2-2026-12-25.md` e `g4-v1-2-3a-rodada-2026-12-25.md` (IDs `G4-*` abaixo sem o prefixo), casos do plano `../../qa/planos/g4-v1-2-teste-fechado.md`, testes do repositório e, onde indicado, leitura de código pelo PO (não executei nada). "Passo N" = roteiro do fundador na §5 do plano.

**Resultado: 7 aceitas, 14 aceitas com ressalva, 1 não aceita.** Não reabre o G4; a WB-406 e os itens condicionados seguram o G5.

| História | Aceite | Evidência | Ressalva ou critério violado | Condicionado ao roteiro do G5 |
|---|---|---|---|---|
| WB-400 | ACEITA COM RESSALVA | PD-01 a 07, CV-02, CV-03; `m/direct-mode`, `m/cart` (C7) | C3 "posso trocar" sem teste (só leitura: `DirectCheckout.tsx` leva a `/profile`) | C4 modo avião (passos 7, 11); C6 código por e-mail real (passo 2) |
| WB-401 | ACEITA COM RESSALVA | PD-08, PD-09, OP-01; `v12-payment-switch` | C5: "o painel dessas lojas mostra o que falta" sem evidência; só importa ao ligar o pagamento | Não |
| WB-402 | ACEITA COM RESSALVA | PD-02, LJ-01 a 05, AU-01, AU-02; `orders.spec` (C7) | Aviso ao cliente não visto em aparelho | C2, C4, C5 aviso ao cliente (passos 8, 9, 14) |
| WB-403 | ACEITA | TR-01, TR-02, LJ-05; `v12-direct-mode` | C2 e C5 só por teste automatizado (TR-03) | Não |
| WB-404 | ACEITA | PD-10, AU-02 a 05; `m/direct-mode` (C6), `v12-direct-mode` | — | Não |
| WB-405 | ACEITA | AD-01; `v12-notices`, `test-summary.spec`, `v12-leva-b` | — | Não |
| WB-406 | **NÃO ACEITA** | C1 OP-06; C5 VR-01; C6 CV-01; C7 CV-05; C8 CV-06; C9 só tela (`test-guests-page.tsx`) | **C2** (CV-07): privacidade e termos sem o aviso do teste e com campos "a definir". **C3**: o site público promete "PIX ou cartão" sem condição (`apps/web/app/(publico)/page.tsx`, linhas 6 e 52; leitura do PO, fora do que o QA varreu) | C4 [go-live] (passos 1, 2, 7), ainda não testado |
| WB-407 | ACEITA COM RESSALVA | DS-01, DS-02; `m/home` (colunas por largura e fonte) | Layout nunca visto em tela real | C1 a C3 (passos 4, 13) |
| WB-408 | ACEITA COM RESSALVA | DS-03, DS-04; `m/home`, `m/search`, `api/search` | "Sem rolagem lateral" não se prova sem aparelho | C1 (passo 4) |
| WB-409 | ACEITA | FV-01 a 03; `m/favorites`, `m/store` | — | Não |
| WB-410 | ACEITA COM RESSALVA | DS-05 a 07; `m/banner-carousel` | Gesto e leitor de tela só simulados; P4 (fundador viu 1 banner só) continua aberto | C1, C5, C6 (passos 4, 13) |
| WB-411 | ACEITA COM RESSALVA | BN-01, BN-02, BN-04; BUG-063 fechado; `banners-page.tsx` (C7) | BUG-064: trocar a imagem durante o envio pode publicar a descartada | Não |
| WB-412 | ACEITA COM RESSALVA | BN-03 só automatizado: `v12-promo-pages`, `m/promo` | **C4**: sem item disponível o app mostra "Esta promoção terminou.", não "Sem itens disponíveis agora.". A API responde 410 `PROMO_ENDED` nos dois casos (`promo-pages.service.ts`, `publicPage`); o teste do app simula lista vazia, que a API não envia | Não |
| WB-413 | ACEITA COM RESSALVA | AV-01, AV-03, FV-03; `v12-notices`, `m/notices` | Permissão do sistema não vista em aparelho | C2, C3 (passos 6, 13) |
| WB-414 | ACEITA COM RESSALVA | AV-05 a 08, AV-12; `v12-notices`, `news.spec` | C9 "loja suspensa não envia" sem teste (só código: `notices.service.ts`, `STORE_NOT_ACTIVE`). AV-08 só automatizado, mais o agendamento após 20h visto ao vivo | Entrega no celular: ver WB-415 |
| WB-415 | ACEITA COM RESSALVA | `v12-notices` (C1 a C3, C5), `m/notices` (C4), `m/push-open` | **C6 não executado (AV-10)**: nenhum push real chegou a um aparelho. Se o passo 10 falhar, vira NÃO ACEITA | C1, C6 (passo 10, antes das 20h) |
| WB-416 | ACEITA | AV-11 só automatizado: `v12-notices`, `store-notices.spec`, `content.spec` | C3: a tela diz "Nenhuma denúncia para analisar" (fila única); o PO aceita no lugar de "Nada para revisar" | Não |
| WB-417 | ACEITA COM RESSALVA | FN-01 a 04; `v12-direct-mode`, `v12-payment-switch`; FN-05 automatizado | **C8** provado só com o provedor `fake`, não com Mercado Pago em sandbox. Refazer antes de plugar o pagamento (não é do G5) | Não |
| WB-418 | ACEITA | AV-02; `v12-notices`, `news.spec` | C6 por leitura (`followers-page.tsx`), sem teste | Não |
| WB-419 | ACEITA | AV-04, AV-05; `v12-notices`, `store-notices.spec` | — | Não |
| WB-420 | ACEITA COM RESSALVA | OP-01 a 05; guia `../../deploy/guia-go-live-teste-v1-2.md` | C4: voltar à versão anterior nunca ensaiado (guia §8 `[HIPÓTESE]`). C5: `eas.json` configurado, nenhum build gerado | C5, C6 (passo 1 e guia §7) |
| WB-421 | ACEITA COM RESSALVA | LC-01 (só Chromium), LC-02, LC-03; `v12-teste-fechado`, `v12-security` | Safari e Chrome do celular não testados | C1, C3 (passos 3, 16) |

### 14.1 O que vale para o conjunto
| Lacuna | Efeito | Dono |
|---|---|---|
| Nenhum dos 8 eventos da §9 está instrumentado (busca no código em 2026-12-26) | DoD não atendida. Não bloqueia o teste: as métricas da §3 saem do banco. Perde-se uso dos atalhos, abertura de promoção e de aviso. Recomendação do PO: adiar para a coleta de eventos (R1.4) | CEO decide; devs |
| §8: Android de entrada em 3G/4G (TX-03), leitor de tela e fonte máxima (TX-05, TX-06), carga (OP-10) não executados | Desempenho e acessibilidade sem evidência | fundador (G5); QA |
| O resumo do roteiro no relatório da 3ª rodada (§6, 9 passos) omite carrossel, categorias, atalhos, favoritas, desistência e cliente ausente | Para fechar os condicionados acima, o G5 usa o roteiro **completo** da §5 do plano, mais o passo 7 do resumo (Android em 3G/4G) | qa-engineer, fundador |

### 14.2 Para fechar a WB-406
1. Fundador responde P1 a P4 de `../legal/aditivo-teste-fechado-v1-2.md`; privacidade e termos publicados sem "a definir".
2. mobile-dev (web) tira ou condiciona a promessa de PIX e cartão no site público, na mesma leva do texto do item 1.
3. QA retesta C2 e C3 e executa C4 no G5.
