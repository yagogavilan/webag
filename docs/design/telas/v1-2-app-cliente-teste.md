# App do cliente: teste real (v1.2)

> Autor: product-designer. Data: 2026-12-25. PRD: `docs/produto/prd/v1-2-teste-real-app-cliente.md` (ainda não existia na escrita; alinhar quando sair). Protótipo: `docs/prototipo/app-cliente-v3.html` (menu "Telas"). Base: tokens em `docs/design/tokens.json`, marca v3.
> Substitui: `onda-3-descoberta-cliente.md` D5 (layout, banners "sem rotação automática"), D7 (grade de produtos vira lista) e D11 (entrada dos favoritos). O resto continua valendo, inclusive 0.6 (visitante e retorno exato).
> IDs de história: `WB-###` a preencher com o PO.

## 0. Convenções

| Estado | Padrão (vale para todas as telas) |
|---|---|
| Carregando | Skeleton com a forma real; com cache, mostra o cache |
| Erro | O que houve + "Tentar de novo"; falha de um bloco não derruba a tela |
| Sem conexão | Faixa "Sem conexão. Mostrando o que já carregou."; ação de escrita: "Conecte-se para [ação]. Sua sacola está salva." |
| Movimento reduzido | Sem autoplay, sem translação; só troca de cor e fade |

**Glossário novo:** Favoritos (lojas e produtos salvos) · Novidades (avisos de uma loja que o cliente ligou) · Página de promoção (tela montada pela Webag). "Favoritar" não liga novidades.

## 1. Início (WB-###)

**Objetivo:** ver a campanha, escolher categoria ou chegar a uma loja em 1 toque.

| # | Bloco (de cima para baixo) | Conteúdo de exemplo |
|---|---|---|
| 1 | Cabeçalho roxo compacto, corte diagonal | Símbolo · pílula "Rua das Palmeiras, 120" · Sacola com contador; abaixo, busca "Buscar produto ou loja" |
| 2 | Carrossel 2:1 | Banners do admin |
| 3 | Grade de categorias | 9 categorias, 5 por linha |
| 4 | Chips de filtro | Filtros · Descontos · Avaliação · Preço |
| 5 | Lojas abertas agora | Card de capa com coração |
| 6 | Baixou o preço · Mais pedidos · Lojas novas | Como hoje; seção vazia some |

- **Entrega ou Retirada** (WB-036): sai da linha própria e vai para o topo da folha de endereços (toque na pílula). Em Retirada a pílula diz "Retirar perto de …". Ganha 56 px na primeira dobra. [HIPÓTESE: quem quer retirar acha; medir `pickup_mode_selected`].
- O título "O que vai pra sacola hoje?" (368 px de cabeçalho) sai: vira arte de um banner. Na primeira dobra de 360x640 ficam banner, categorias e filtros.

### 1.1 Carrossel
- Card `largura da tela - 40`, proporção 2:1, raio `radius.lg` (16), 8 entre cards, 20 nas bordas: aparece 12 px do vizinho (mostra que arrasta). Snap no centro.
- Indicador: um ponto por banner, o ativo é alongado (forma, não só cor); cada ponto é botão (alvo 44 de altura). Botão pausar/continuar à direita.
- Autoplay: 5 s. Pausa enquanto o dedo está na tela e volta 8 s depois de soltar. Botão "Pausar" para de vez na sessão (WCAG 2.2.2: pausa só ao tocar não basta).
- **Não roda** com: movimento reduzido, leitor de tela ligado, 1 banner, carrossel fora da tela ou app em segundo plano.
- Toque abre o destino: página de promoção, loja, categoria, campanha (resultados já filtrados), produto ou cupom. Sem destino: não é botão.
- Volta ao primeiro depois do último (autoplay); no arraste manual não há volta infinita.
- Máximo de 6 no ar (o 7º quase não é visto [HIPÓTESE]).
- Estados: skeleton 2:1 · sem banner: bloco some (categorias sobem) · imagem falhou: cor `brand` + título em texto · erro da lista: "Não carregou. Tentar de novo" só neste bloco · sem conexão: banners em cache, sem autoplay.
- A11y: grupo "Destaques", cada item "Banner 2 de 4: Semana de ofertas, botão"; ações "Próximo" e "Anterior"; troca automática não é anunciada.

Implementação sobre `BannerCarousel.tsx`: somar peek, pontos tocáveis, pausa, autoplay com as travas acima.

### 1.2 Categorias
- Grade fixa, sem rolagem lateral: 5 colunas; célula ≥ 64x72; tile 52 (raio 16); rótulo 12/16 peso 700, 1 linha. Ordem do admin. "Moda" em `noite` é o destaque.
- Fonte do sistema: até 1,15x = 5 colunas; até 1,4x = 4; acima = 3, rótulo em até 2 linhas.
- Até 10 categorias na Início. Com 11 ou mais, a 10ª célula vira "Todas". Hoje são 9: todas visíveis.
- Toque abre Resultados da categoria. Sem lojas na categoria: não aparece.
- A11y: "Calçados, categoria, botão".

### 1.3 Chips
Linha única que quebra para duas com fonte grande (nunca rola para o lado). "Filtros" abre a folha; "Descontos" abre Resultados ordenados por Maiores descontos; "Avaliação" abre a aba Lojas ordenada por Melhor avaliação; "Preço" abre a folha já em Preço.

### 1.4 Coração no card
Sobre a capa, canto superior direito, 44x44, fundo branco. Fora do link do card (dois alvos separados). Rótulo "Favoritar Moda Prima" / "Remover Moda Prima dos favoritos".

**testID:** `home.banners`, `home.banner-<id>`, `home.banner-dot-<n>`, `home.banner-pause`, `home.category-<id>`, `home.chip-filters|discounts|rating|price`, `home.store-<id>.favorite`.

## 2. Resultados e folha de filtros (WB-###)

**Objetivo:** reduzir até achar. **Layout:** voltar + busca · abas "Produtos (n)" e "Lojas (n)" · "Filtros (2)" + "Ordenar: Maiores descontos" · filtros ativos como chips com "x" · **lista em 1 coluna**.

Linha de produto: imagem 88 · nome (2 linhas) · loja e nota · preço, preço antigo riscado e selo "-19%". Linha de loja: monograma · nome · aberta/fechada · nota · tempo · frete · coração.
Motivo da lista (antes era grade): desconto e nota da loja, que são os critérios do pedido, ficam comparáveis linha a linha.

| Folha "Filtros" (BottomSheet, até 88% da altura, rola) | Opções |
|---|---|
| Preço | Chips "Até R$ 50", "R$ 50 a 100", "R$ 100 a 200", "Acima de R$ 200"; campos Mínimo e Máximo (sem slider) |
| Desconto | 10% ou mais · 20% ou mais · 30% ou mais |
| Avaliação da loja | 4,0 ou mais · 4,5 ou mais |
| Categoria | Chips múltiplos |
| Chaves | Abertas agora · Entrega grátis |
| Rodapé fixo | "Ver 8 resultados" · "Limpar tudo" |

**Ordenar:** Relevância · Maiores descontos · Menor preço · Melhor avaliação da loja · Mais perto.
- Na aba Lojas, Preço e Desconto filtram lojas que têm ao menos 1 produto que atende.
- Loja sem nota mostra "Novo" e vai para o fim na ordem por avaliação. Nota com menos de 3 avaliações não aparece.
- Filtros e ordem persistem enquanto o app está aberto.

| Estado | Comportamento e texto |
|---|---|
| Carregando | 5 linhas em skeleton |
| Vazio (filtro) | "Nada com esses filtros." / "Tire um filtro para ver mais." / "Limpar filtros" |
| Vazio (desconto) | "Nenhuma oferta agora." / "As lojas ainda não colocaram produtos em promoção." / "Ver todos os produtos" |
| Vazio (avaliação) | "Ainda não há lojas com essa nota." / "As lojas estão recebendo as primeiras avaliações." / "Ver todas as lojas" |
| Erro | "Não conseguimos carregar os resultados. Os filtros continuam marcados." + "Tentar de novo" |
| Sem conexão | "Sem conexão. Filtrar e buscar precisam de internet." |
| Sucesso | Anuncia "8 resultados" |

**testID:** `results.tab-products|stores`, `results.filters`, `results.sort`, `results.chip-<id>`, `results.product-<id>`, `results.store-<id>`, `filters.price-<faixa>`, `filters.discount-<n>`, `filters.rating-<n>`, `filters.open-now`, `filters.free-delivery`, `filters.apply`, `filters.clear`.

## 3. Página de promoção (WB-###)

Abre pelo banner. **Layout:** voltar · imagem 2:1 · título · texto · lista de produtos (linha da §2) ou de lojas, na ordem do admin. Rodapé: "Preço e estoque são da loja e podem mudar."
| Estado | Texto |
|---|---|
| Carregando | Imagem, título e 3 linhas em skeleton |
| Encerrada, pausada ou sem item disponível | "Essa promoção acabou." / "Veja o que está com desconto agora." / "Ver ofertas" |
| Erro / sem conexão | Padrão §0 |

Item esgotado ou de loja pausada some da lista. Sem contagem regressiva nem "só hoje" sem data real; se houver fim, "Vale até 31/12".

## 4. Vitrine da loja: favoritar e novidades (WB-###)

**Ordem nova:** capa (voltar, buscar, coração) · nome e situação · números · previsão · **linha Novidades** · **card "Novidade"** (se houver) · cupons e vantagens · produtos.

### 4.1 Coração
Toque alterna na hora (otimista) e dá háptico leve. Toast: "Loja salva nos favoritos" · "Removida dos favoritos" + "Desfazer". Falha: volta o estado e "Não conseguimos salvar. Tente de novo." Visitante: login e retorno exato.

### 4.2 Receber novidades (opt-in)
Linha com chave, **desligada por padrão**, nunca ligada junto com o coração.
- Título: "Receber novidades e promoções desta loja"
- Desligado: "No máximo 2 avisos por semana. A loja não vê seu nome nem seu telefone."
- Ligado: "Ligado. Você desliga aqui quando quiser."

| Situação ao ligar | Comportamento |
|---|---|
| Visitante | Login, volta e liga |
| Permissão concedida | Liga; toast "Pronto. Você vai receber as novidades da Moda Prima." |
| Permissão ainda não pedida | Folha "Ativar avisos no celular?" / "Sem isso, as novidades da Moda Prima não chegam." / "Ativar avisos" (abre o diálogo do sistema) · "Agora não" |
| "Agora não" ou negada | A escolha fica salva; alerta na linha: "Os avisos estão desligados no celular. Você não vai receber." + "Abrir ajustes" |
| Erro | Chave volta; "Não conseguimos ligar. Tente de novo." |
| Sem conexão | Chave não muda; "Conecte-se para ligar as novidades." |

Desligar: imediato, toast "Você não recebe mais avisos da Moda Prima" + "Desfazer". Sair também por: Favoritos, Conta > Avisos (lista das lojas ligadas, "Desligar todas") e o próprio push (abre a loja com a linha em destaque).
**Consentimento (Security/LGPD):** registro por loja (finalidade, data, versão do texto), separado do `marketing_push` da Webag. A loja só vê a contagem.

### 4.3 Card "Novidade"
Aparece para todos (com ou sem opt-in), por 7 dias: "Novidade · hoje", texto, imagem 2:1 opcional. É o destino do toque no push. "Denunciar" no menu. Sem novidade: o bloco some.
**Push:** título = nome da loja; corpo = texto cortado em 90; sem dado pessoal; respeita 9h-20h.

**testID:** `store.favorite`, `store.follow-switch`, `store.follow-blocked`, `store.follow-open-settings`, `push-permission.accept|later`, `store.news`.

## 5. Favoritos (WB-###)

**Entrada:** 5ª aba na barra inferior (Início · Busca · **Favoritos** · Pedidos · Conta). Conta > Favoritos continua.
Nome "Favoritos" (e não "Favoritas"): a tela já existe (`favorites.tsx`) com "Lojas" e "Produtos"; um termo só.
**Layout:** título · segmentado Lojas | Produtos · por loja: linha (monograma, nome, aberta/fechada, nota, tempo, coração cheio) + linha "Novidades" com chave (mesma regra da §4.2). Abertas primeiro.

| Estado | Texto e ação |
|---|---|
| Visitante | "Entre para salvar favoritos." / "Eles ficam em todos os seus aparelhos." / "Entrar" |
| Vazio (lojas) | "Nenhuma loja favorita ainda." / "Toque no coração de uma loja para achar rápido depois." / "Ver lojas" |
| Vazio (produtos) | "Nenhum produto salvo ainda." / "Ver lojas" |
| Carregando | 4 linhas em skeleton |
| Erro | "Não conseguimos carregar seus favoritos." + "Tentar de novo" |
| Sem conexão | Lista em cache; remover e ligar novidades pedem internet |
| Indisponível | Selo "Indisponível"; fica até remover |
| Remover | Toast "Removida dos favoritos" + "Desfazer". Remover não desliga novidades; o toast avisa: "Os avisos continuam ligados" se for o caso |

**testID:** `favorites.tab-stores|products`, `favorites.item-<id>`, `favorites.remove-<id>`, `favorites.follow-<id>`.

## 6. Checkout sem pagamento no app (WB-###)

Vale quando a flag de pagamento no app está **desligada** [proposta: `pagamento_no_app`]. Ligada: fluxo atual, sem mudança.

**Passos:** Sacola → Revisar pedido → Pedido enviado.

### 6.1 Sacola
Botão "Revisar pedido". Linha sob o resumo: "Você não paga nada agora." A **taxa de serviço some** (não há como cobrá-la; ver perguntas).

### 6.2 Revisar pedido (nova)
| Bloco | Conteúdo |
|---|---|
| Aviso (topo, sem fechar) | "O pagamento é direto com a loja." / "A Webag não cobra nada agora e não pede dados de cartão." |
| Como pagar | Opção única marcada: "Pagar na entrega, direto à loja" ou "Pagar na retirada, direto à loja". Apoio: "Combine a forma (Pix, dinheiro ou cartão) com a loja." |
| Onde | Endereço de entrega ou da loja, com "Trocar" |
| Contato | "A loja fala com você neste WhatsApp: (11) 9xxxx-xxxx" + "Trocar" |
| Resumo | Itens, entrega, total "A pagar" |
| Rodapé fixo | "Você paga R$ 154,80 quando receber." + botão "Confirmar pedido" |

Sem campos de cartão, sem CPF, sem PIX. Sem caixa de "li e concordo" extra.

| Estado | Comportamento |
|---|---|
| Carregando | Skeleton; botão "Calculando o total" desabilitado |
| Enviando | Botão "Enviando pedido…", ocupado, sem segundo toque (idempotência) |
| Erro | Alerta "O pedido não foi enviado. Sua sacola continua salva." + "Tentar de novo" |
| Sem conexão | "Conecte-se para confirmar. Sua sacola está salva." |
| Sucesso | Pedido enviado |

| `code` (propostos) | Mensagem | Ação |
|---|---|---|
| `STORE_CLOSED` | "A loja fechou. Sua sacola fica salva." | Ver horários |
| `OUT_OF_STOCK` | "Um item acabou. Ajuste a sacola." | Ver sacola |
| `PRICE_CHANGED` | "O preço mudou. Confira o novo total." | Revisar |
| `PAYMENT_MODE_CHANGED` | "A forma de pagamento mudou. Confira antes de confirmar." | Recarregar |
| `OPEN_ORDERS_LIMIT` | "Você já tem pedidos esperando pagamento na entrega. Receba um deles para fazer outro." | Ver pedidos |

### 6.3 Depois de confirmar
- Tela: "Pedido enviado." / "A loja ainda vai aceitar." · "Previsão" · "R$ 154,80 a pagar na entrega, direto à loja". "Acompanhar pedido".
- Acompanhamento e Pedidos: "A pagar na entrega" no lugar de "no PIX".
- Atraso e cancelamento (`onda-7-eta-atraso.md`): nenhum texto de devolução; usar "Nada foi cobrado."
- Recusa da loja: "A loja não aceitou o pedido. Nada foi cobrado." + "Ver outras lojas".

## 7. Acessibilidade, movimento, eventos

- Alvos ≥ 44 (48 dp no Android); contraste AA; lima só como fundo com texto `noite`.
- Chaves com `accessibilityRole="switch"` e estado; chips com `selected`; folhas com foco no título e retorno ao gatilho.

| Movimento: gatilho | Propósito | Propriedade / duração | Reduzido |
|---|---|---|---|
| Autoplay do banner | mostrar que há mais | scroll, `motion.base` | desligado |
| Coração | confirmar | escala única, `motion.base` | só troca de ícone |
| Folha | continuidade | nativa | fade |

**Eventos (validar com o PO):** `banner_viewed {id,pos}`, `banner_opened {id,destino}`, `banner_paused`, `category_opened`, `filter_applied {tipo}`, `sort_changed`, `promo_viewed {id}`, `store_favorited {origem}`, `store_follow_changed {ligado,origem}`, `push_permission {resultado}`, `news_opened`, `order_placed {pagamento:'na_entrega'|'na_retirada'}`, `order_failed {code}`.

## 8. Perguntas ao PO e ao fundador (bloqueiam o teste)

1. **Quem recebe o dinheiro quando o motoboy da Webag entrega?** "Direto à loja" não se sustenta com motoboy terceiro sem maquininha e sem acerto. Recomendação: no teste, só retirada e entrega feita pela própria loja.
2. Taxa de serviço e comissão nesse modo: zerar (recomendado) ou acertar com a loja depois? E o frete?
3. Trote: exigir e-mail confirmado e limitar a 2 pedidos abertos sem pagamento [HIPÓTESE]?
4. Avaliações começam zeradas: o filtro de nota fica escondido até haver N lojas avaliadas?
5. Limite de novidades: 2 por loja por semana [HIPÓTESE]. E um teto por cliente somando todas as lojas?
