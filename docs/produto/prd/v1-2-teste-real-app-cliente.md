# PRD: v1.2 Teste real do app do cliente

Status: proposta para o CEO (G3 pendente) | Dono: product-owner | Data: 2026-12-25 | Histórias: WB-400 a WB-416

Regras novas: `RN-T##` neste arquivo. Regras existentes: `../regras-de-negocio.md`. Origem: pedido do fundador em 2026-12-25 e premissas do CEO.

## 1. Problema
- O app nunca rodou com cliente e loja reais. O que trava: pagamento (Mercado Pago real nunca testado, sem credencial), sem servidor e sem aparelho real (`docs/status.md`, 2026-11-20).
- Toda decisão sobre a hipótese principal (loja local vende pelo app e o cliente compra de novo) segue sem dado `[HIPÓTESE]`.
- O fundador quer mudar banners e promoções sozinho e que o cliente ache ofertas e lojas com menos toques.

## 2. O que já existe (não reconstruir)
Conferência rápida no código em 2026-12-25; o mapa completo é do tech-lead.

| Pedido | Já existe | O que falta |
|---|---|---|
| Carrossel de banners | `apps/mobile/src/features/catalog/BannerCarousel.tsx` (arrasta, com pontos); o seed tem 3 banners (teste `seed-onda3`) | Se o fundador vê 1 imagem, **confirmar onde** (ambiente com 1 banner ou protótipo) antes de gastar |
| Admin de banners | Tela e API (WB-115): imagem 2:1, destino, cidade, período, ordem | Destino "página de promoção", prévia e reordenar fácil |
| Filtros e ordenação | Busca com categoria, preço, distância, nota, entrega grátis, troca (WB-014). A API ordena por desconto | Atalhos na Início; o app não oferece "maiores descontos" |
| Categorias | Faixa que arrasta para o lado | Grade |
| Favoritar loja | Coração na loja e tela de favoritos (WB-019), só em Conta | Atalho na Início |
| Novidades da loja | Nada (há push do admin, WB-197) | Tudo |
| Pagar na entrega | Nada (fora da 1.0, RN-04) | Tudo |

## 3. Objetivo e métrica do teste
**Objetivo:** descobrir se lojas reais aceitam e entregam pedidos do app e se o cliente volta. **Não** testa pagamento, comissão nem disposição da loja a pagar.

**Formato `[HIPÓTESE; o fundador confirma]`:** fechado, 3 a 5 lojas convidadas, 20 a 40 clientes da região, 3 semanas, só Android.

| Métrica (fonte: tabela de pedidos, não eventos) | Seguir se | Parar e rever se |
|---|---|---|
| Pedidos concluídos | >= 20 | < 8 |
| Pedidos aceitos dentro do prazo | >= 70% | < 50% |
| Aceitos que foram concluídos | >= 80% | < 60% |
| Clientes com 2 ou mais pedidos | >= 5 | 0 ou 1 |
| Lojas com 1 ou mais pedido por semana | >= 3 | <= 1 |
| Não comparecimento ou não pagamento | <= 10% | > 20% |
| Incidente com dado pessoal | 0 | 1 |

Todas as metas são `[HIPÓTESE]`. Com essa amostra, ler números absolutos e conversar com as lojas; percentual sozinho engana. Limitação: parte dos clientes será conhecida do fundador (viés).

## 4. Escopo e fora do escopo
**Dentro:** pedido sem pagamento no app; ambiente de teste; categorias em grade; atalhos de busca; favoritas; carrossel e admin de banners; página de promoção; novidades da loja.

| Fora | Por quê | Volta quando |
|---|---|---|
| PIX e cartão no app | O fundador pluga depois (`pagamento_no_app`) | Credenciais MP testadas (C3 do parecer do Security) |
| Chave Pix da loja ou QR no app | Vira pagamento intermediado sem confirmação; chance de golpe | Só pelo provedor |
| Comissão, razão financeira, repasse no modo sem pagamento | Webag não toca no dinheiro | Fim do teste |
| Cupons (todos) e compensação em cupom por atraso | Webag não tem como reembolsar a loja por fora | `pagamento_no_app` ligado |
| Taxa de troca e coleta paga no app | Não há cobrança | Idem |
| Código de convite, lançamento público, divulgação paga | Teste fechado pela distribuição do APK | Após o teste |
| iPhone | Exige conta Apple paga e cadastro de aparelhos | Pedido de participante e decisão do fundador |
| Banner com troca automática | Acessibilidade e dados móveis (decisão atual do app) | Fundador pede e o designer aprova |
| Curtir, comentar ou responder novidade; chat | Vira rede social e moderação | Sem gatilho definido |
| Loja segmentar ou exportar seguidores | LGPD | Não volta sem parecer |

## 5. Usuários e cenários
- **Cliente:** vê promoção no banner, filtra, favorita a loja, pede e paga em Pix ou dinheiro ao receber.
- **Lojista:** recebe o pedido, aceita ou recusa, entrega ou espera a retirada, marca se recebeu, publica um aviso.
- **Admin (fundador):** troca banner e promoção, acompanha o teste, bloqueia e libera cliente, remove aviso.

## 6. Requisitos funcionais
| # | Requisito | Histórias |
|---|---|---|
| RF-01 | Modo de pagamento controlado por parâmetro do admin | 400, 401 |
| RF-02 | Ciclo completo do pedido sem pagamento (atender, concluir, cancelar, desistir) | 402, 403 |
| RF-03 | Antiabuso | 404 |
| RF-04 | Acompanhamento do teste | 405 |
| RF-05 | Ambiente do teste sem dado fictício e com textos corretos | 406 |
| RF-06 | Descoberta: grade, atalhos, favoritas | 407, 408, 409 |
| RF-07 | Banners e páginas de promoção | 410, 411, 412 |
| RF-08 | Novidades da loja com opt-in | 413 a 416 |

## 7. Regras de negócio
**Pagamento do teste**
- **RN-T01** `pagamento_no_app` (desligado no teste). Desligado: única opção "Pagar na entrega ou na retirada, direto à loja (Pix ou dinheiro)". Ligado: PIX e cartão como na 1.0 e a opção direta some. **Os dois modos nunca aparecem juntos.** Cada pedido grava o seu modo e não muda depois.
- **RN-T02** Nenhum dado de cartão, chave Pix ou comprovante é pedido ou guardado.
- **RN-T03** O pedido sem pagamento nasce RECEBIDO (sem AGUARDANDO_PAGAMENTO), com pagamento "A receber". Estoque baixa na criação e volta em recusa, cancelamento ou vencimento.
- **RN-T04** Sem comissão, sem lançamento financeiro e sem estorno `[confirmar com o fundador]`. Valores desses pedidos não entram em receita nem repasse.
- **RN-T05** Onde a 1.0 diz "1º pedido pago" (pedir push, oferta de marketing, limites de conta), vale "1º pedido feito".
- **RN-T06** Cupons desligados e `entrega_compensacao_tipo` = `nenhuma`.

**Antiabuso** (parâmetros do admin; valores `[HIPÓTESE]`)

| Chave | Padrão | Faixa |
|---|---|---|
| `pedidos_abertos_sem_pagamento_max` (por conta, e também por endereço) | 1 | 1-5 |
| `pedido_sem_pagamento_max_cents` | 30000 | 1000-200000 |
| `nao_comparecimento_bloqueio` (ocorrências em 30 dias) | 2 | 1-5 |
| E-mail confirmado | obrigatório neste modo (substitui o "1º pedido sem confirmar") | fixo |

- **RN-T07** Aberto = qualquer estado que não seja ENTREGUE, CANCELADO, RECUSADO.
- **RN-T08** Não comparecimento = retirada vencida, entrega sem ninguém para receber ou "não recebi o pagamento". Cancelamento pelo cliente dentro das regras não conta. O admin pode desfazer e desbloquear, com motivo.
- **RN-T09** Recomendação para o teste (parâmetro existente): aceite da loja em 30 min (hoje 10).

**Entrega (depende de decisão, §11 P2).** Recomendo: o entregador é da própria loja ou retirada; o cliente paga o total (produtos mais entrega) à loja, que fica com a taxa. A operação registra "saiu" e "entregue" na fila de Logística que já existe. A Webag não contrata motoboy antes do parecer J8.

**Banners e promoções**
- **RN-T10** A página de promoção **não muda preço**: mostra o preço vigente do produto (DEC-088). "De/por" só o de promoção já cadastrada (WB-062).
- **RN-T11** Até 8 banners ativos por cidade `[HIPÓTESE]`; até 50 produtos e 20 lojas por página.
- **RN-T12** Texto e imagem de campanha são oferta: o admin não anuncia percentual, prazo ou frete que o app não cumpra (CDC art. 30 e 37 `[validar com jurídico]`).

**Novidades da loja**
- **RN-T13** Opt-in por loja, desligado por padrão, separado do favorito e do consentimento de marketing da Webag. Sair em 1 toque.
- **RN-T14** Aviso: título até 60, texto até 300, 1 imagem opcional (JPG, PNG ou WebP até 5 MB), sem link nem telefone; visível por 30 dias.
- **RN-T15** Loja: até 2 avisos em 7 dias. Cliente: até 1 push de loja por dia e 5 por semana (excedente fica só na página da loja). Envio entre 9h e 20h. Valores `[HIPÓTESE]`, parâmetros do admin.
- **RN-T16** A loja vê só a contagem de seguidores ("menos de 5" abaixo disso). Nunca nome, contato ou quem abriu.

## 8. Requisitos não funcionais
- **Desempenho:** Android de entrada e 3G; imagens em variante reduzida; a Início não espera os banners para mostrar categorias e lojas.
- **Offline:** criar pedido exige conexão; sem fila silenciosa; reenvio não duplica.
- **Acessibilidade:** alvo de toque de 44 pt ou mais, leitor de tela em grade, carrossel e atalhos, nada só por cor.
- **LGPD:** consentimento de novidades registrado (loja, data, versão do texto) com base no art. 7º, I; entra na exportação e na exclusão; inventário e política atualizados antes de ligar.
- **Segurança:** threat model antes da DoR para WB-400 a 404 e 413 a 416 (pedido sem pagamento, upload, push).

## 9. Histórias e critérios de aceite

### WB-400 Concluir pedido sem pagar no app (Must)
Como cliente, quero fechar o pedido e pagar direto à loja, para comprar sem depender do pagamento no app.
- **C1 (feliz)** Dado `pagamento_no_app` desligado, quando chego ao pagamento, então vejo só "Pagar na entrega" (ou "na retirada"), "direto à loja, em Pix ou dinheiro", e o total.
- **C2** Dado que escolho "Dinheiro", então posso informar "Troco para quanto?"; valor menor que o total mostra "O valor precisa ser pelo menos R$ X".
- **C3** Dado a revisão, então antes do botão leio "Você não paga agora. Pague R$ X à loja quando receber" (ou "quando retirar"); o botão diz "Fazer pedido".
- **C4** Dado que confirmo, então o pedido fica RECEBIDO, vejo "A pagar: R$ X em [forma]" no detalhe e a loja é alertada em até 5 s com o painel aberto.
- **C5 (erro)** Dado queda de conexão ou toque duplo ao confirmar, então existe no máximo 1 pedido e, ao voltar, eu o vejo em "Meus pedidos".
- **C6 (erro)** Dado loja fechada, estoque esgotado, preço alterado ou endereço fora do alcance, então valem as regras atuais (WB-023 C3 a C5) e nenhum pedido é criado.
- **C7 (permissão)** Dado visitante, então preciso entrar; dado e-mail não confirmado, então confirmo o código antes de fazer o pedido e a sacola é mantida.
- **C8** Dado o parâmetro ligado depois, então pedidos antigos continuam como "pagar à loja" e os novos usam o pagamento do app.
- **C9 (vazio)** Dado sacola vazia, então não há como chegar ao pagamento (WB-020 C4).

### WB-401 Vender sem Mercado Pago configurado (Must)
Como fundador, quero cadastrar lojas e receber pedidos sem credenciais de pagamento, para abrir o teste já.
- **C1** Dado o modo desligado, quando aprovo uma loja sem conta de recebimento e com 1 produto ativo, então ela aparece no app (hoje não aparece).
- **C2** Dado o modo desligado, então o onboarding não exige conta de recebimento e o passo mostra "Não é preciso no período de teste".
- **C3** Dado produção sem chaves do Mercado Pago e modo desligado, então o sistema sobe; o provedor `fake` continua recusado em produção.
- **C4 (erro)** Dado tentativa de ligar o modo sem credenciais válidas, então é recusada com "Configure o Mercado Pago antes".
- **C5** Dado o modo ligado, então loja sem conta de recebimento some do app e o painel dela mostra o que falta.
- **C6 (permissão)** Só o super admin, com segundo fator e motivo, muda `pagamento_no_app`; a mudança é auditada.
- **C7** Dado o modo desligado, então o painel da loja mostra "Período de teste: sem comissão" no lugar de "Você recebe R$ X" `[depende de P1]`.

### WB-402 Loja atende e registra o recebimento (Must)
Como lojista, quero saber quanto cobrar e registrar se recebi, para não perder dinheiro nem controle.
- **C1** Dado um pedido sem pagamento, então vejo em destaque "Cobrar R$ X na entrega/retirada", a forma e o troco, na fila, no detalhe e na comanda.
- **C2** Dado RECEBIDO, quando recuso com motivo, então o pedido vira RECUSADO, o estoque volta, o cliente é avisado e nada é estornado nem cobrado.
- **C3 (limite)** Dado que não respondo no prazo de aceite, então o pedido é cancelado e o cliente avisado.
- **C4** Dado que concluo a retirada com o código, então informo "Recebi em Pix", "Recebi em dinheiro" ou "Não recebi" antes de concluir.
- **C5** Dado a entrega concluída pela operação ou automaticamente, então o pagamento fica "Não informado" até a loja responder, com lembrete no painel.
- **C6** Dado "Não recebi", então o admin vê o caso e ele conta para RN-T08 após o admin confirmar.
- **C7 (vazio)** Dado nenhum pedido, então o painel mostra o estado vazio atual.
- **C8 (permissão)** Loja e funcionário só veem e registram pedidos da própria loja, com a permissão de pedidos.

### WB-403 Cancelar, desistir e trocar sem estorno pelo app (Must)
Como cliente, quero cancelar ou devolver com facilidade, para não ficar preso a um pedido que não paguei no app.
- **C1** Dado RECEBIDO ou ACEITO, quando cancelo, então cancela na hora, sem cobrança e sem texto de estorno.
- **C2** Dado EM_SEPARACAO ou atraso da entrega, então valem os fluxos atuais (WB-028 C2, WB-253) sem estorno.
- **C3** Dado pedido entregue e pago à loja, quando peço desistência ou defeito no prazo legal, então o pedido de troca é aberto e a tela diz "A loja devolve o valor direto a você".
- **C4** Dado reembolso aprovado, então a loja marca "Devolvi o valor"; sem marcação em `reembolso_dias_uteis`, o admin é alertado. Só então a troca conclui.
- **C5** Dado troca por tamanho ou cor, então só "Levar à loja" aparece (sem coleta paga).
- **C6** Dado desistência ou defeito, então o cliente não paga a devolução; a tela oferece "Levar à loja" ou "Combinar a retirada" com o suporte.
- **C7** Dado "Não recebi meu pedido", então abre a disputa atual (WB-037) sem prometer estorno.

### WB-404 Limites contra abuso (Must, piso)
Como lojista, quero proteção contra pedido falso, para não separar e levar mercadoria à toa.
- **C1** Dado 1 pedido aberto (conta ou endereço), quando tento outro, então vejo "Você já tem um pedido em andamento. Conclua ou cancele para pedir de novo", com link para ele.
- **C2** Dado total acima de `pedido_sem_pagamento_max_cents`, então vejo "No período de teste o pedido vai até R$ X" e a sacola é mantida.
- **C3** Dado 2 não comparecimentos em 30 dias, então novos pedidos são bloqueados com "Fale com o suporte para voltar a pedir"; navegar continua liberado.
- **C4** Dado 2 pedidos simultâneos (2 aparelhos), então só 1 é criado.
- **C5 (permissão)** Só o admin desbloqueia, com motivo auditado; a loja não vê o histórico do cliente em outras lojas.

### WB-405 Acompanhar o teste (Should)
Como fundador, quero ver os números do teste em um lugar, para decidir se continuo.
- **C1** Dado um período, então vejo por loja: pedidos, aceitos, concluídos, recusados, cancelados por ator, não comparecimentos, valor informado como recebido e clientes com 2 ou mais pedidos.
- **C2 (vazio)** Dado período sem pedidos, então "Sem pedidos no período".
- **C3 (permissão)** Só admin; exportação sem dado pessoal de cliente.
- Contorno se cortada: lista de pedidos do admin (WB-108).

### WB-406 Ambiente do teste (Must)
Como participante, quero ver só lojas reais e regras verdadeiras, para confiar no que estou usando.
- **C1** Dado o ambiente do teste recém-criado, então não há loja, produto, avaliação, banner, cupom nem cliente de demonstração.
- **C2** Dado o cadastro, então os termos vigentes descrevem o teste: pagamento direto à loja, quem entrega, quem devolve dinheiro, ausência de cupom e canal de suporte.
- **C3** Dado os termos e textos do app, então nenhum promete PIX ou cartão no app enquanto o modo está desligado.
- **C4** Dado o APK instalado por link num Android de entrada, então cadastro, código por e-mail, pedido e alerta à loja funcionam em rede móvel.
- **C5 (erro)** Dado versão antiga incompatível, então "Atualize o app" com o link novo (WB-035 C5).

### WB-407 Categorias todas na tela (Must)
Como cliente, quero ver todas as categorias de uma vez, para escolher sem arrastar.
- **C1** Dado até 8 categorias com oferta na região e tela de 360 pt, então aparecem em grade de 4 colunas, em até 2 linhas, sem rolagem lateral.
- **C2** Dado mais de 8, então surgem novas linhas; nenhuma fica escondida.
- **C3** Dado nome longo ou fonte do sistema ampliada, então o nome quebra em até 2 linhas e o toque segue com 44 pt ou mais.
- **C4 (vazio)** Dado categoria sem loja visível, então não aparece (WB-011 C4); sem nenhuma, a grade some sem espaço vazio.
- **C5 (erro)** Dado falha ao carregar, então "Tentar de novo" e o resto da Início segue.

### WB-408 Atalhos de busca na Início (Must)
Como cliente, quero filtrar em 1 toque, para achar oferta e loja boa sem montar busca.
- **C1** Dado a Início, então vejo uma linha única de atalhos: "Maiores descontos", "Melhor avaliação", "Menor preço", "Favoritas" e "Filtros" (categoria, preço, distância, nota).
- **C2** Dado "Maiores descontos", então vejo produtos com promoção vigente, do maior percentual para o menor; sem nenhum, "Nenhuma oferta agora".
- **C3** Dado "Melhor avaliação", então lojas com 3 ou mais avaliações vêm primeiro, por nota; as "Novo" depois; sem nenhuma avaliada, aviso "Ainda sem avaliações suficientes".
- **C4** Dado preço mínimo maior que o máximo, então erro no campo (WB-014 C2).
- **C5** Dado nenhum resultado, então "Nada com esses filtros" e "Limpar filtros".
- **C6** Dado frete grátis desligado, então o filtro "Entrega grátis" não aparece.

### WB-409 Loja favorita à mão (Must)
Como cliente, quero favoritar lojas e abri-las pela Início, para voltar rápido.
- **C1** Dado login, quando toco o coração da loja, então ela entra em "Favoritas" e aparece pelo atalho da Início e por Conta.
- **C2 (vazio)** Dado nenhuma, então "Você ainda não favoritou nenhuma loja" e "Ver lojas".
- **C3 (permissão)** Dado visitante, então entra e a loja fica favoritada ao voltar (WB-005 C2); cada um vê só as suas.
- **C4 (erro)** Dado falha ao salvar, então o coração volta e há aviso.
- **C5** Dado loja fechada, aparece com o horário; suspensa ou fora de alcance, com "Indisponível" e opção de remover.
- **C6** Favoritar **não** ativa novidades.

### WB-410 Carrossel de banners (Must)
Como cliente, quero passar pelas promoções arrastando, para ver todas.
- **C1** Dado 2 ou mais banners vigentes, então arrasto para o lado, um por vez, e é visível que há mais (indicador e, se o designer quiser, parte do próximo).
- **C2** Dado 1, então sem indicador; dado 0, a área não aparece.
- **C3** Dado imagem que falha, então aparece o substituto com o título, sem espaço em branco.
- **C4** Dado toque, então abre loja, produto, categoria ou página de promoção; destino encerrado some do carrossel.

### WB-411 Publicar banner sem ajuda (Must)
Como admin, quero trocar banners em poucos passos, para mudar campanha sem desenvolvedor.
- **C1** Dado "Novo banner", então envio a imagem, escolho destino e período, vejo a prévia como no app e publico; aparece no app em até 5 min.
- **C2** Dado imagem fora de 2:1, então recorto na tela; acima de 5 MB ou formato inválido, erro claro.
- **C3** Dado a lista, então mudo a ordem, desativo e duplico sem reenviar imagem.
- **C4 (erro)** Dado fim antes do início, destino inativo ou 9º banner ativo na cidade, então não publica e diz por quê.
- **C5 (vazio)** Dado sem banners, então "Nenhum banner. O app não mostra o espaço".
- **C6 (permissão)** Só quem hoje publica banner (WB-115); auditado.

### WB-412 Página de promoção (Should)
Como admin, quero montar uma página com banner, texto e itens escolhidos, para fazer campanha.
- **C1** Dado nova página, então informo título (até 60), texto (até 500), imagem, período, cidade, produtos e/ou lojas, e a escolho como destino de um banner.
- **C2** Dado o cliente toca o banner, então vê imagem, texto, validade ("Até 31/01") e os itens na ordem escolhida, com o preço vigente.
- **C3** Dado item esgotado, pausado, removido ou loja indisponível, então some da página.
- **C4 (vazio)** Dado nenhum item disponível, então o banner sai do carrossel e o link mostra "Sem itens disponíveis agora".
- **C5** Dado período encerrado, então "Esta promoção terminou".
- **C6 (erro)** Dado publicar sem título ou sem item, então não publica.
- **C7 (permissão)** Mesma permissão de banners; a loja não cria nem edita página.

### WB-413 Ativar novidades de uma loja (Should)
Como cliente, quero escolher de quais lojas receber aviso, para não ser incomodado.
- **C1** Dado a página da loja, então vejo "Receber novidades desta loja", desligado, com o que será enviado e como sair.
- **C2** Dado que ligo, então o consentimento é registrado e, se o aparelho não tem permissão de push, o app a pede nesse momento.
- **C3 (erro)** Dado permissão negada, então vejo "Ative as notificações no aparelho para receber" e os avisos continuam visíveis na loja.
- **C4** Dado "Conta > Notificações", então vejo as lojas ativadas e desligo cada uma; desligar vale para o próximo envio, inclusive o agendado.
- **C5 (vazio)** Dado nenhuma, então "Você não recebe novidades de nenhuma loja".
- **C6 (permissão)** Dado visitante, então entra e volta à loja; o botão **não** liga sozinho, ele confirma.
- **C7** Dado exclusão de conta, então as adesões são apagadas.

### WB-414 Loja publica um aviso (Should)
Como lojista, quero publicar uma novidade, para chamar quem gosta da loja.
- **C1** Dado título e texto válidos (imagem opcional), quando publico, então o aviso aparece em "Novidades" na página da loja e vejo para quantos seguidores será enviado (RN-T16).
- **C2 (erro)** Dado limite de texto, link, telefone, imagem inválida ou 3º aviso em 7 dias, então não publica e diz o motivo e quando poderá.
- **C3 (vazio)** Dado nenhum seguidor, então publica e avisa "Ninguém ativou ainda; o aviso fica na sua página".
- **C4** Dado que apago, então some da loja; o push já enviado não volta e o toque mostra "Aviso removido".
- **C5 (permissão)** Só dono ou funcionário com permissão, e só na própria loja; loja suspensa não publica.
- **C6** Antes da 1ª publicação a loja aceita que o anunciado é oferta que precisa cumprir.

### WB-415 Receber o aviso (Should)
Como cliente que ativou, quero o push no horário certo, para aproveitar sem incômodo.
- **C1** Dado aviso publicado entre 9h e 20h, então só quem ativou aquela loja recebe push e o toque abre o aviso.
- **C2** Dado publicação às 22h, então o envio fica para as 9h.
- **C3** Dado que já recebi 1 push de loja no dia ou 5 na semana, então não recebo outro; o aviso fica na loja.
- **C4** Dado aviso reenviado ou tentativa repetida, então chega no máximo 1 push por aviso e aparelho.
- **C5 (permissão)** Quem só favoritou não recebe.

### WB-416 Moderar e denunciar avisos (Must se 413 a 415 entrarem)
Como admin, quero remover aviso impróprio, para proteger clientes e cumprir as regras das lojas de apps.
- **C1** Dado um aviso, então o cliente logado pode denunciar (motivos da WB-038).
- **C2** Dado a fila, quando removo com motivo, então o aviso some e a loja é informada; posso suspender a publicação da loja.
- **C3 (vazio)** Sem denúncias, "Nada para revisar". **C4 (permissão)** Só admin de moderação; auditado.

**Eventos:** `order_placed {payment_mode}`, `order_payment_recorded {result, method}`, `offline_limit_hit {reason_code}`, `home_shortcut_clicked {shortcut}`, `campaign_page_viewed {page_id}`, `store_follow_changed {store_id, on}`, `store_notice_published {store_id}`, `store_notice_opened {store_id}`. Sem dado pessoal. Eventos do app só com `coleta_eventos` ligada (J24); por isso as métricas do §3 vêm do banco.

## 10. Entrega, ordem de corte, dependências e riscos

### 10.1 Duas levas
**Recomendação: não esperar as novidades e a página de promoção para abrir o teste.**

| Leva | Histórias | Marco |
|---|---|---|
| A, abre o teste | 400, 401, 402, 403, 404, 406, 407, 408, 409, 410, 411 | Primeiro pedido real |
| B, com o teste rodando | 405, 412, 413, 414, 415, 416 | Atualizações do APK e do painel |

A e B entregam os 6 pedidos do fundador; nada foi recusado. Custo de oportunidade: a v1.2 para a R2.3 (telas de cupom, DEC-145) e a R3. Recomendo parar as duas até o teste abrir; cupom não funciona sem pagamento no app.

### 10.2 Ordem de corte (corta de cima para baixo)
1. WB-405 (usar a lista de pedidos).
2. Imagem no aviso da loja (WB-414 fica só com texto).
3. Lojas na página de promoção (só produtos).
4. WB-413 a 416 inteiras (o fundador pediu: decisão dele).
5. WB-412 (o banner segue levando a loja, produto ou categoria).
6. Prévia, duplicar e recorte na tela (WB-411 C1 a C3 reduzidos).
7. WB-408 só com "Maiores descontos", "Favoritas" e "Filtros".

**Nunca cortar:** 400, 401, 402, 403, 404, 406.

### 10.3 Riscos do teste sem pagamento
| Risco | Mitigação | Resto que fica |
|---|---|---|
| Pedido falso ou cliente some | RN-T07/T08, e-mail confirmado, teto, loja recusa, loja pode chamar no WhatsApp | Loja perde separação e corrida. **Quem cobre? (P3)** |
| Cliente não paga na porta | Entregador só entrega após receber; registro "Não recebi" | Viagem perdida |
| Golpe do Pix (comprovante falso) | Orientar a loja: conferir o extrato antes de entregar | Treino é do fundador |
| Teste dá falso positivo (sem fricção, sem comissão, amigos) | Não concluir sobre pagamento nem preço; separar conhecidos na leitura | Comissão segue não validada |
| Venda desviada para fora do app depois | Sem comissão agora; avisar a loja da comissão antes de começar a cobrar | Ao cobrar, parte das lojas pode sair `[HIPÓTESE]` |
| Responsabilidade da Webag mesmo sem tocar no dinheiro (CDC art. 7º e 25) | Parecer jurídico, termos do teste, suporte com prazo, lojas conhecidas | Não sou advogado |
| Dado real em ambiente nunca executado | Condições C1, C2, C4, C5 e C7 do parecer do Security; backup testado | Incidente vira problema de LGPD |
| Push não chega (credenciais, economia de bateria) | Testar em 2 ou 3 aparelhos; a loja fica com o painel aberto e com som | Pedido vence sem aceite |
| Operação é 1 pessoa | Horário de operação curto e combinado com as lojas | Fundador vira gargalo |

### 10.4 O que depende do fundador
| # | Item | Sem isso | Nota |
|---|---|---|---|
| F-1 | Servidor, domínio e TLS (C1) | Não há teste | Ordem de grandeza em `deploy/guia-deploy.md` §2 `[HIPÓTESE]` |
| F-2 | E-mail transacional (SMTP) | Sem código, ninguém cadastra | |
| F-3 | Conta Expo/EAS (APK) e Firebase para push | Sem instalação; sem avisos | Planos e limites a conferir |
| F-4 | Armazenamento de imagens e geocodificação de produção | Sem fotos; alcance errado | tech-lead informa o que falta |
| F-5 | Segredos em cofre (C2) | Não sobe | |
| F-6 | Razão social, CNPJ, endereço, encarregado (C5, C10) | Termos sem identificação | Ele tem CNPJ? (P5) |
| F-7 | Jurídico: pagamento direto à loja, termos do teste, devolução, entregador (J8) | Teste sob risco não avaliado | C4 |
| F-8 | Jurídico: novidades por push, política de privacidade nova | Leva B não liga | |
| F-9 | 3 a 5 lojas convidadas, com fotos e produtos, e clientes | Nada para testar | Roteiro: skill de entrevista; perguntar no fim de cada semana |
| F-10 | WhatsApp e horário de suporte | Reclamação sem destino | |
| F-11 | Autorização para colocar em produção (regra 3 e 6; G4 e G5 restrito) | Não publica | Registrar em `decisoes.md` |

Publicação nas lojas **não** é necessária para o teste. Se for pela Play, conferir a exigência de teste fechado em conta pessoal nova (`deploy/checklist-publicacao-lojas.md`).

### 10.5 Dependências do time
- **Tech Lead e devs:** contrato do modo de pagamento e das novidades; nome para "página de promoção" que não colida com as campanhas de cupom (WB-340); estimativa.
- **Designer:** checkout direto, grade, atalhos, página de promoção, ativar novidades, aviso da loja.
- **Security:** threat model (§8) e parecer sobre dispensar a C3 com o modo desligado.
- **QA:** G4 do incremento em aparelho real, inclusive com o modo ligado (não regredir PIX e cartão no `fake`).

## 11. Perguntas em aberto
| # | Pergunta | Quem | Recomendação do PO |
|---|---|---|---|
| P1 | Comissão zero no teste, e por quanto tempo? | Fundador | Zero, com data de fim dita à loja por escrito |
| P2 | Quem entrega no teste e quem fica com a taxa? Muda a DEC-036 (entrega da Webag) | Fundador | Entregador da loja ou retirada; a loja fica com a taxa |
| P3 | Quem cobre a perda de pedido falso ou não pago? | Fundador | A loja, informada antes; a Webag não promete ressarcir |
| P4 | Valores de entrega, pedido mínimo e teto de R$ 300 | Fundador | Confirmar antes do convite (preço não é do PO) |
| P5 | Há CNPJ para os textos legais? | Fundador | Sem identificação, não abrir a terceiros |
| P6 | Só Android no teste? | Fundador | Sim |
| P7 | Abrir o teste só com a leva A? | Fundador e CEO | Sim |
| P8 | Onde o fundador viu o banner com 1 imagem só e o app sem menus? | Fundador e mobile-dev | Reproduzir antes de estimar a WB-410 |
