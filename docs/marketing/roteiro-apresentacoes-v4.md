# Roteiro das apresentações v4 (lojista e cliente)

Autor: social-media-strategist | Data: 2026-12-29 | Para: `product-designer` montar | Base: pedido do fundador, DEC-040, 146, 148, 154, 156, **177, 178**, PRD e telas do v1.2, `avaliacoes/2026-11-25-decks-v3.md`.
Imagens: `src/assets-v4/` (39 JPG, 3,8 MB; licenças em `src/assets-v4/CREDITOS.md`). Flags: `src/config.json`.

## 0. O que muda da v3

| Mudança | Motivo |
|---|---|
| Ganchos novos nos dois decks | Os da v3 ("só retirando", "não entrega") prometiam que o Webag entregaria. No v1.2 só a loja entrega, se quiser (DEC-148): o gancho abriria uma dor que o produto não resolve |
| Simulação de navegação (uma página por toque) | Pedido do fundador; DEC-177 |
| Fotos de banco com licença, 7 lojas fictícias | Pedido do fundador; DEC-177 |
| Aparecem categorias, maiores descontos, favoritar, novidades, aviso da loja | Existem no v1.2 |
| Saem motoboy (palavra e promessa), carrinho antigo, etapas de 5 passos, "Aguardando motoboy" | DEC-156; acompanhamento tem 4 etapas |
| Comissão de 10% aparece no lojista | DEC-177 (§4) |

## 1. Regras de montagem

- **PDF** (DEC-177); HTML é só fonte. Cada toque = uma página. O elemento tocado leva um anel e é link interno para a página seguinte. **Passar a página tem de funcionar igual**: link interno em leitor de celular não é garantido `[HIPÓTESE; testar no WhatsApp e no Drive]`.
- **Celular primeiro.** Na tela deitada do celular o slide 1920x1080 encolhe para menos da metade: título >= 120 px, apoio >= 56 px, legenda >= 48 px, texto de interface >= 32 px. Telefone simulado na altura toda, recortado no trecho que importa; no máximo um telefone por página.
- Legenda de passo: 1 linha, no topo ou ao lado do telefone, nunca sobre ele.
- Selo **"Lojas e produtos ilustrativos"** em toda página com loja ou produto. Sem degradê sobre foto (bloco de cor chapada), sem emoji.
- Rodapé: "Em breve", sem data. Região só na última página de cada deck.
- Não mostrar: forma de pagamento (bloco "Como pagar" fica fora do recorte), horário ou previsão, número de pedido, código, endereço real, telefone, estrelas ou nota, cupom. Lojas aparecem como "Novo".
- O atalho "Melhor avaliação" **não aparece** (o app esconde sem 3 avaliações).

### Catálogo ilustrativo (mesmos preços em todo lugar)

Arquivo = `prod-<slug>-<n>.jpg`; capa = `loja-<slug>.jpg`.

| Loja (categoria) | slug | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Bella Moda Ateliê (Moda) | bella-moda | Vestido floral **R$ 70** (de 100) | Blusa de botão R$ 50 | Calça jeans R$ 100 | Bolsa caramelo R$ 120 |
| Passo Certo Calçados (Calçados) | passo-certo | Tênis branco **R$ 120** (de 150) | Sandália R$ 80 | Chinelo R$ 30 | Bota R$ 180 |
| Lar & Cia Utilidades (Casa) | lar-e-cia | Jogo de panelas **R$ 180** (de 200) | Toalhas de banho R$ 40 | Cesto organizador R$ 60 | Luminária R$ 90 |
| Patas & Cia Pet Shop (Pet) | patas-e-cia | Ração para cães R$ 90 | Caminha R$ 130 | Brinquedo R$ 30 | Coleira R$ 40 |
| Conecta Cell Acessórios (Eletrônicos) | conecta-cell | Fone bluetooth R$ 100 | Capinha R$ 30 | Carregador R$ 40 | Caixa de som R$ 120 |
| Flor de Lis Cosméticos (Beleza) | flor-de-lis | Batom R$ 30 | Perfume R$ 120 | Creme R$ 40 | Kit de maquiagem R$ 150 |
| Pequeno Mundo Brinquedos (Brinquedos) | pequeno-mundo | Carrinhos de madeira R$ 50 | Boneca de pano R$ 60 | Quebra-cabeça R$ 40 | Urso de pelúcia **R$ 60** (de 80) |

Vestido floral: tamanhos P, M, G, com **G esgotado (riscado)**. Endereço do cliente: "Rua Exemplo, 100".
Contexto: `ctx-celular-na-mao`, `ctx-separando-pedido`, `ctx-sacolas`, `ctx-dona-na-loja`.

## 2. Ganchos

### Lojista

| | Gancho | Fórmula | Avaliação |
|---|---|---|---|
| **A (escolhido)** | **Quantas mensagens para vender um vestido?** Conversa que se empilha e vira um cartão "Pedido novo" | Identificação + antes/depois | O dono responde de cabeça. A virada é o produto em ação na 2ª página e não depende de entrega |
| B | Você postou no Status. Quem viu e quis? | Identificação | Liga com o aviso, mas o envio nasce desligado e tem limite: promessa grande demais para abrir |
| C | Sua loja no celular do seu cliente. | Benefício | Verdadeiro e morno; qualquer app diria |

### Cliente

| | Gancho | Fórmula | Avaliação |
|---|---|---|---|
| **A (escolhido)** | **Foi até a loja e não tinha o seu tamanho?** | Cena vivida | Lembrança concreta; o produto responde (tamanho esgotado riscado). Não depende de entrega |
| B | Os maiores descontos das lojas, num toque. | Benefício | Atrai, mas os descontos do deck são inventados e parece iFood; fica como slide 3 |
| C | Aquela loja que você adora, no seu celular. | Identificação | Sem tensão |

## 3. Deck do lojista (12 slides, cerca de 26 páginas)

Ação única: mandar "quero testar" ao Yago. **Versão de porta (3 minutos): 1, 5, 6, 8, 12.**

**L1. Gancho** | **Quantas mensagens para vender um vestido?** | Apoio: "No Webag, o pedido chega pronto." | Imagem: `prod-bella-moda-1`
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Conversa em tipografia (sem marca do WhatsApp, sem nome): "Tem no M?" / "Tem foto?" / "Quanto é?" / "Entrega?" / "Onde você mora?" / "Vou ver e te falo" | "Ver como fica" | Balões empilhados, o último sem resposta | Cena de exemplo |
| 2 | Cartão "Pedido novo": 1 item, Vestido floral M, R$ 75,00, "Entrega pela loja" | | A conversa vira um cartão | Item, tamanho e total, sem conversa |

**L2. Vitrine** | **Sua loja no celular do cliente.** | Apoio: "Com foto, preço e tamanho." | Imagem: `loja-bella-moda` como capa | Simulação estática: vitrine da Bella Moda (coração, linha de novidades, grade com os 4 produtos). Legenda: "É assim que o cliente vê".

**L3. Serve para mim?** | **Sua loja cabe aqui.** | Apoio: "Moda, calçado, casa, pet, celular, beleza e brinquedo." | Mosaico das 7 `loja-*`, cada uma com nome e categoria. Sem simulação.

**L4. Cadastro** | **Sua lista do WhatsApp vira sua loja.** | Apoio: "Cole os preços, tire as fotos, publique. Depois da loja aprovada."
| Pág. | Tela (painel no celular) | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Adicionar vários, passo Colar: "Vestido floral 70,00 - 5 un", "Blusa de botão 50,00 - 8 un", "Calça jeans 100,00 - 4 un", "Bolsa caramelo 120,00 - 2 un" | "Revisar" | 4 linhas | Cole a lista que você já manda |
| 2 | Revisar: "4 linhas lidas: 4 prontas" | "Criar 4 rascunhos" | Nome, preço e quantidade separados | Confira antes de criar |
| 3 | Fotos: um cartão por produto com `prod-bella-moda-1..4` | "Publicar" | Fotos nos cartões | Uma foto para cada produto |
| 4 | Lista de produtos com "Vendendo" | | 4 produtos no ar | Pronto, está na loja |

Sem tempo por produto (teste de 60 s não feito, DEC-129). Rótulos de botão: copiar de `capturas-v3/painel-*`.

**L5. Pedido** | **O pedido chega no painel.** | Apoio: "No celular ou no computador, com o painel aberto."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Pedidos: "Novos (0)", "Nenhum pedido agora" | avança | Fila vazia | Painel aberto |
| 2 | "Novos (1)": cartão "Aguardando você", "Entrega pela loja", "Pedido de teste: não cobrar", "1 item · Vestido floral", R$ 75,00, **Aceitar pedido** e **Recusar** inteiros | | Cartão noite com botão lima | Chegou. Itens e total à vista |

**L6. Status** | **Um toque e o cliente acompanha.** | Apoio: "Aceite, separe, saia para entregar."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Cartão novo | "Aceitar pedido" | "Pedido aceito." | Você aceita ou recusa |
| 2 | "Em preparo (1)" | "Iniciar separação" | "Em separação" | Separe o produto |
| 3 | "Em preparo (1)" | "Saiu para entrega" | Vai para "A entregar (1)" | Avise que saiu |
| 4 | "A entregar (1)" | "Confirmar entrega" | Caixa de código com 4 pontos | O cliente fala o código dele |
| 5 | Histórico, "Entregue" | | Selo "Entregue" | Pedido concluído |

**L7. Entrega** | **Você entrega, ou o cliente retira.** | Apoio: "Quem escolhe se entrega é a loja." | Imagem: `ctx-sacolas` | Sem simulação.

**L8. Aviso** | **Chegou novidade? Avise quem pediu.** | Apoio: "Só recebe quem ativou. O envio tem limite e é liberado pelo Webag."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Novidades, Enviar: "Hoje 0 de 1", "Esta semana 0 de 2", "Este mês 0 de 8"; campo vazio | no campo | | Sua loja, seus avisos |
| 2 | Texto "Chegaram vestidos novos, do P ao G.", foto `prod-bella-moda-1`, caixa "O que eu anuncio é oferta e vou cumprir." marcada | "Enviar para 8 clientes" | Prévia da notificação | Escreva como no Status |
| 3 | "Enviar para 8 clientes?" | "Confirmar envio" | Caixa de confirmação | Conte 1 envio do limite |
| 4 | Enviadas: "Recebida por 8" | | Linha com o texto | Enviado |
| 5 | Quem ativou: "Ana · Centro", "Marina · Centro", "Bairro não informado" | | Só primeiro nome e bairro | Sem telefone nem e-mail |

**L9. Relatório** | **Vendas e comissão, pedido a pedido.** | Apoio: "Durante o teste, nada é cobrado."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Financeiro, Resumo, "Vendas do teste": 1 pedido entregue, Vendas (produtos) R$ 70,00, Entrega da loja R$ 5,00, Comissão Webag (simulada) R$ 7,00, Resultado simulado R$ 68,00, selo "Simulada, não cobrada" | "Extrato" | Resumo | A conta aberta, linha por linha |
| 2 | Extrato: 1 linha "Simulado" com os mesmos valores, sem número | | Linha do pedido | Cada pedido tem a sua linha |

**L10. Dúvidas** | **Antes que você pergunte.** | 4 blocos, sem imagem:
- "Quanto custa? Comissão de 10% sobre os produtos. Durante o teste, nada é cobrado."
- "Preciso entregar? Não. Dá para ficar só com retirada."
- "Dá trabalho cadastrar? Cole a lista e tire as fotos."
- "Como sei que chegou pedido? O painel avisa enquanto está aberto."

**L11. Teste** (flag `testeFechado`) | **Primeiro, um teste fechado.** | Apoio: "Poucas lojas, clientes convidados e nada cobrado. Você diz o que travou." | Imagem: `ctx-dona-na-loja` (foto ilustrativa; não legendar como lojista nem depoimento).

**L12. Ação** | **Coloque sua loja no teste.** | Apoio: "Mande “quero testar” para o Yago." + WhatsApp (linha para escrever à mão se vazio; QR se houver) | Rodapé: "Em breve · Francisco Morato e região". Sem imagem de loja.

## 4. Comissão: decisão

**Mostrar os 10% em L9 e L10, nunca em título.** "Quanto custa?" é a primeira pergunta e a v3 perdia o dono aqui; o fundador autorizou (DEC-177). Sempre junto de "durante o teste nada é cobrado" (DEC-148, 178). Flag `mostrarComissao` (hoje `true`). Com `false`: L10 vira "Tem comissão por pedido. O Yago mostra a conta." e L5, L9 recortam as linhas de comissão e resultado (o resultado revela os 10% por subtração). Nunca escrever "grátis" nem "sem mensalidade".

## 5. Deck do cliente (8 slides, cerca de 23 páginas)

Ação única: seguir o Instagram.

**C1. Gancho** | **Foi até a loja e não tinha o seu tamanho?** | Apoio: "Veja antes de pedir." | Imagem: `loja-bella-moda` + três botões grandes P, M, G, o G riscado. Sem simulação.

**C2. Abrir** | **Roupa, tênis, panela e ração num app só.** | Apoio: "Destaques e categorias na primeira tela."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Início: pílula "Rua Exemplo, 100", busca "Buscar produto ou loja", banner 1 "Novidades na Bella Moda" (`loja-bella-moda`), 2º banner aparecendo na borda, 3 pontos | arraste | | Abriu, já tem destaque |
| 2 | Banner 2 "Casa arrumada" (`loja-lar-e-cia`) | arraste | | Passe para o lado |
| 3 | Banner 3 "Para o seu pet" (`loja-patas-e-cia`) | rolar | | Campanhas das lojas |
| 4 | Categorias em 4 colunas, sem rolagem lateral (7: Moda, Calçados, Casa, Pet, Eletrônicos, Beleza, Brinquedos), atalhos "Filtros", "Maiores descontos", "Menor preço", "Favoritas" | | Grade completa | Tudo à vista, sem arrastar |

Banners sem percentual, frete ou prazo (RN-T13).

**C3. Desconto** | **Os maiores descontos, num toque.** | Apoio: "Do maior para o menor."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Início, atalhos | "Maiores descontos" | | Um toque |
| 2 | Produtos: vestido -30%, urso -25%, tênis -20%, panelas -10% (foto, loja, preço novo e antigo) | "Vestido floral" | Lista | Exemplo de ofertas |
| 3 | Produto: foto `prod-bella-moda-1`, "Bella Moda Ateliê", R$ 70,00 (de 100,00) | nome da loja | | Toque na loja |

**C4. Loja** | **Gostou da loja? Salve e ative as novidades.** | Apoio: "Você escolhe se quer aviso."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Vitrine Bella Moda (capa `loja-bella-moda`, "Aberta agora", "Novo", 4 produtos) | coração | | Entrou na loja |
| 2 | Coração cheio, "Loja salva nos favoritos" | chave "Receber novidades e promoções desta loja" | Linha visível: "A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço." | Favoritada |
| 3 | Chave ligada: "Pronto. Você vai receber as novidades da Bella Moda Ateliê." | rolar | | Novidades ligadas |
| 4 | Card "Novidade · hoje": "Chegaram vestidos novos, do P ao G." | | O aviso de L8 | O recado da loja, na loja |

**C5. Pedido** | **Veja o tamanho e faça o pedido.** | Apoio: "Tamanho esgotado fica riscado."
| Pág. | Tela | Toque | Aparece | Legenda |
|---|---|---|---|---|
| 1 | Produto, tamanhos P, M, ~~G~~ | "M" | M marcado | Escolha o seu |
| 2 | Botão "Adicionar · R$ 70,00" | "Adicionar" | | Vai para a sacola |
| 3 | Sacola: vestido, "Período de teste: nada será cobrado.", botão "Revisar pedido" | "Revisar pedido" | | Sua sacola |
| 4 | Revisar pedido: aviso do teste, endereço "Rua Exemplo, 100", Itens R$ 70,00, Entrega R$ 5,00, Total R$ 75,00 (sem o bloco "Como pagar") | "Fazer pedido" | | Confira e peça |
| 5 | "Pedido enviado." "A loja ainda vai aceitar." | "Acompanhar pedido" | | Pedido feito |

**C6. Acompanhar** | **Acompanhe até a entrega.** | Apoio: "Quatro etapas, do pedido à sua mão." Linha do tempo inteira visível, "Etapa N de 4":
| Pág. | Etapa ativa | Legenda |
|---|---|---|
| 1 | "Pedido confirmado" | A loja aceitou |
| 2 | "A loja está separando seu pedido" | Separando |
| 3 | "A loja está levando o seu pedido" | A caminho |
| 4 | "Pedido entregue" | Chegou |

**C7. Entrega** | **A loja entrega ou você retira.** | Apoio: "Depende do que cada loja oferece." | Imagem: `ctx-sacolas` | Sem simulação.

**C8. Ação** | **Saiba quando abre.** | Apoio: "Siga @webag no Instagram." (flag `testeFechado`: linha menor "Antes, um teste fechado. Nele, nada é cobrado.") | Imagem: `ctx-celular-na-mao` | Rodapé: "Em breve · Francisco Morato e região. Tem uma loja? Mostre isto ao dono."
Flag `ctaLojaQueQuer` (recomendo ligar quando o @ for real): título **Qual loja você quer ver aqui?**, apoio "Mande o nome para @webag."

## 6. Autoavaliação (rubrica `avaliar-post`, só roteiro) `[HIPÓTESE até ver o PDF]`

| Deck | gancho | ideia | identificação | prova | miniatura | CTA | autenticidade | Nota | Veredito |
|---|---|---|---|---|---|---|---|---|---|
| Lojista | 4,5 | 3,5 | 4,5 | 4,5 | 4 | 4 (3 sem WhatsApp) | 3,5 | 4,1 | AJUSTAR: falta o número |
| Cliente | 4,5 | 4 | 4,5 | 4,5 | 4 | 3 (@ não confirmado) | 3,5 | 4,1 | AJUSTAR: falta o @ |

- Sente em 1 s: lojista "é o meu dia"; cliente "já passei por isso".
- Autenticidade é o ponto fraco: foto de banco (várias com cara de fora do Brasil) e lojas inventadas. Foto real de 2 ou 3 lojas, com autorização escrita, vale mais que qualquer ajuste de texto.
- Se o deck do lojista cansar na porta, cortar L3 e L7.
- Teste A/B por visita par/ímpar: abrir por L1 ou por L8. Métrica: WhatsApp anotado por visita; 10 visitas por versão, só direcional.

## 7. Pendências e riscos

| Item | Dono |
|---|---|
| WhatsApp do Yago e @ reais (sem eles o CTA cai) | Fundador |
| Falar do teste fechado na peça (L11, L12, C8) convida gente nova: confirmar; "quero testar" pode trazer mais de 10 lojas | CEO, fundador |
| PDF com "10%" circula e pode ser lido como oferta para depois do teste (CDC art. 30) | Fundador, jurídico `[validar]` |
| O envio de aviso nasce desligado por loja (DEC-156): ligar para as lojas do teste, senão L8 não se confirma | Fundador (admin) |
| Lojista só é avisado com o painel aberto; repetir isso de viva voz | Fundador |
| Conferir os 7 nomes no Google Maps e no Instagram. A busca na web não achou loja com os mesmos nomes; achou só "Projeta Passo Certo" (diretório de Francisco Morato, sem indício de ser de calçados), e "Maria Bella" (moda). Se o fundador quiser afastar, "Passo Certo" vira "Pé na Rua Calçados" `[não pesquisado]` | Fundador |
| `ctx-dona-na-loja` tem rosto identificável: ilustração, sem sugerir endosso (licença Pexels) | Designer |
| Categorias: conferir no admin quais existem em produção (o seed tem "Moda e calçados" junta e não tem "Beleza"); criar as 7 do deck ou ajustar a grade | Fundador, PO |
