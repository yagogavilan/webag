# App do cliente: teste real (v1.2)

> Autor: product-designer. Data: 2026-12-25. PRD: `docs/produto/prd/v1-2-teste-real-app-cliente.md` (WB-400 a 416, RN-T##), com o qual esta spec está alinhada; divergências na §8. Protótipo: `docs/prototipo/app-cliente-v3.html` (menu "Telas"). Tokens: `docs/design/tokens.json`, marca v3.
> Substitui: `onda-3-descoberta-cliente.md` D5 (layout e banner "sem rotação automática") e D7 (grade de produtos vira lista). O resto vale, inclusive 0.6 (visitante e retorno exato).

## 0. Convenções

| Estado | Padrão (todas as telas) |
|---|---|
| Carregando | Skeleton com a forma real; com cache, mostra o cache |
| Erro | O que houve + "Tentar de novo"; falha de um bloco não derruba a tela |
| Sem conexão | "Sem conexão. Mostrando o que já carregou."; ação de escrita: "Conecte-se para [ação]. Sua sacola está salva." |
| Movimento reduzido | Sem autoplay e sem translação |

**Glossário:** Favoritas (lojas salvas) · Novidades (avisos de uma loja que o cliente ligou) · Página de promoção (tela montada pela Webag). Favoritar não liga novidades.

## 1. Início (WB-407, 408, 410)

**Objetivo:** ver a campanha, escolher categoria ou filtrar em 1 toque.

| # | Bloco | Conteúdo de exemplo |
|---|---|---|
| 1 | Cabeçalho roxo compacto, corte diagonal | Símbolo · pílula "Rua das Palmeiras, 120" · Sacola; busca "Buscar produto ou loja" |
| 2 | Carrossel 2:1 | Banners do admin |
| 3 | Grade de categorias | 9 categorias em 2 linhas |
| 4 | Atalhos (linha única) | Filtros · Maiores descontos · Melhor avaliação · Menor preço · Favoritas |
| 5 | Lojas abertas agora | Card de capa com coração |
| 6 | Baixou o preço · Mais pedidos · Lojas novas | Como hoje; seção vazia some |

- **Entrega ou Retirada** (WB-036): sai da linha própria e vai para o topo da folha de endereços (toque na pílula); em Retirada a pílula diz "Retirar perto de …". Ganha 56 px. [HIPÓTESE: quem quer retirar encontra; medir].
- O título "O que vai pra sacola hoje?" (368 px de cabeçalho) sai; pode virar arte de banner.
- Banners não atrasam categorias nem lojas (carregam em paralelo).

### 1.1 Carrossel (WB-410)
- Card `tela - 40`, 2:1, raio 16, 8 entre cards: aparece 12 px do vizinho. Snap no centro, um por vez.
- Um ponto por banner (ativo alongado), cada ponto é botão com 44 de altura; botão pausar/continuar. Com 1 banner: sem pontos e sem pausa. Com 0: a área some.
- **Troca automática (pedido do fundador; o PRD §4 a deixava fora até o designer aprovar). Aprovo com travas:** 5 s; pausa com o dedo na tela e volta 8 s depois; "Pausar" para na sessão (WCAG 2.2.2: só pausar ao tocar não basta); não roda com movimento reduzido, leitor de tela, economia de dados, 1 banner, carrossel fora da tela ou app em segundo plano; só pré-carrega o próximo.
- Toque abre página de promoção, loja, categoria, campanha, produto ou cupom (cupom escondido no teste, RN-T06). Destino encerrado: o banner sai do carrossel.
- Estados: skeleton 2:1 · imagem falhou: cor da marca + título · erro da lista: "Os destaques não carregaram." + "Tentar de novo" só no bloco · sem conexão: cache, sem autoplay.
- A11y: grupo "Destaques", item "Banner 2 de 4: Semana de ofertas, botão"; ações "Próximo" e "Anterior"; a troca automática não é anunciada.

Sobre `BannerCarousel.tsx`: somar peek, pontos tocáveis, pausa e autoplay.

### 1.2 Categorias (WB-407)
- Sem rolagem lateral: 4 colunas até 8 categorias; **5 quando passam de 8** (9 hoje: 2 linhas em vez de 3). Nenhuma fica escondida: mais itens, mais linhas.
- Célula ≥ 64x72; tile 52 (raio 16); rótulo 12/16 peso 700. "Moda" em `noite`.
- Fonte ampliada: rótulo em até 2 linhas; acima de 1,4x, 3 colunas.
- Categoria sem loja visível não aparece; falha: "Tentar de novo" no bloco.
- A11y: "Calçados, categoria, botão".

### 1.3 Atalhos (WB-408)
5 células iguais, ícone sobre rótulo (até 2 linhas), 64 de altura. Sem rolagem lateral.
**"Melhor avaliação" só aparece quando ao menos 1 loja tem 3 avaliações ou mais** (decisão do CEO). Antes disso são 4 células, e a ordenação e o filtro de avaliação também somem.
| Atalho | Abre |
|---|---|
| Filtros | Folha da §2 |
| Maiores descontos | Produtos com promoção vigente, maior percentual primeiro |
| Melhor avaliação | Aba Lojas; com 3+ avaliações primeiro, "Novo" depois |
| Menor preço | Produtos por preço crescente |
| Favoritas | Favoritas (§5) |

### 1.4 Coração no card (WB-409)
Sobre a capa, canto superior direito, 44x44, fundo branco, fora do link do card. Rótulo "Favoritar Moda Prima" / "Remover Moda Prima dos favoritos".

**testID:** `home.banners`, `home.banner-<id>`, `home.banner-dot-<n>`, `home.banner-pause`, `home.category-<id>`, `home.shortcut-filters|discounts|rating|price|favorites`, `home.store-<id>.favorite`.

## 2. Resultados e filtros (WB-408)

**Layout:** voltar + busca · abas "Produtos (n)" e "Lojas (n)" · "Filtros (2)" + "Ordenar: Maiores descontos" · filtros ativos como chips com "x" · **lista em 1 coluna**.
Produto: imagem 88 · nome (2 linhas) · loja e nota · preço, preço antigo e selo "-19%". Loja: monograma · nome · aberta/fechada · nota · tempo, entrega, distância · coração.
Lista (antes grade) para comparar desconto e nota linha a linha.

| Folha "Filtros" (até 88% da altura, rola) | Opções |
|---|---|
| Preço | "Até R$ 50", "R$ 50 a 100", "R$ 100 a 200", "Acima de R$ 200"; campos Mínimo e Máximo (sem slider) |
| Avaliação da loja | 3 ou mais · 4 ou mais |
| Distância | Até 1, 3, 5, 10 km |
| Categoria | Chips múltiplos |
| Chaves | Só com desconto · Entrega grátis (some se o frete grátis estiver desligado) |
| Rodapé fixo | "Ver 8 resultados" · "Limpar tudo" |

**Ordenar:** Relevância · Maiores descontos · Menor preço · Melhor avaliação · Mais perto. Na aba Lojas, preço e desconto filtram lojas com ao menos 1 produto que atende. Nota com menos de 3 avaliações não aparece ("Novo").

| Estado | Texto |
|---|---|
| Carregando | 5 linhas em skeleton |
| Vazio (filtro) | "Nada com esses filtros." / "Tire um filtro para ver mais." / "Limpar filtros" |
| Vazio (desconto) | "Nenhuma oferta agora." / "Ver todos os produtos" |
| Sem avaliações | "Ainda sem avaliações suficientes." / "Ver sem esse filtro" |
| Preço inválido | "O preço mínimo não pode ser maior que o máximo." |
| Erro | "Não conseguimos carregar os resultados. Os filtros continuam marcados." + "Tentar de novo" |
| Sem conexão | "Sem conexão. Filtrar e buscar precisam de internet." |

**testID:** os de D7, mais `filters.discount-only`.

## 3. Página de promoção (WB-412)

Aberta pelo banner: voltar · imagem 2:1 · título (até 40) · texto (até 200) · "Até 31/01" · lojas e/ou produtos na ordem do admin, com preço vigente (a página não muda preço, RN-T10) · "Preço e estoque são da loja e podem mudar."
| Estado | Texto |
|---|---|
| Carregando | Skeleton de imagem, título e 3 linhas |
| Sem item disponível | "Sem itens disponíveis agora." / "Ver ofertas" (o banner sai do carrossel) |
| Período encerrado | "Esta promoção terminou." / "Ver ofertas" |
| Erro / sem conexão | Padrão §0 |
Item esgotado, pausado, removido ou de loja indisponível some. Sem contagem regressiva.

## 4. Vitrine: favoritar e novidades (WB-409, 413)

**Ordem:** capa (voltar, buscar, coração) · nome e situação · números · previsão · **linha Novidades** · **card "Novidade"** (se houver) · vantagens (sem cupom, RN-T06) · produtos.

### 4.1 Coração
Alterna na hora, háptico leve. "Loja salva nos favoritos" · "Removida dos favoritos" + "Desfazer" (se segue novidades: "Removida. Os avisos continuam ligados"). Falha: volta o estado e "Não conseguimos salvar. Tente de novo." Visitante: login e volta favoritada.

### 4.2 Receber novidades (opt-in)
Linha com chave, **desligada por padrão**.
- "Receber novidades e promoções desta loja"
- Desligado: "A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço." (RN-T14)
- Ligado: "Ligado. A loja vê seu primeiro nome e seu bairro. Desligue quando quiser."

| Situação ao ligar | Comportamento |
|---|---|
| Visitante | Login, volta e **confirma**: "Receber novidades da Moda Prima?" [Receber novidades] [Agora não] (WB-413 C6) |
| Permissão concedida | Liga; "Pronto. Você vai receber as novidades da Moda Prima." |
| Permissão não pedida | Folha "Ativar avisos no celular?" / "Sem isso, as novidades não chegam." / "Ativar avisos" · "Agora não" |
| "Agora não" ou negada | Escolha salva; "Avisos desligados no celular. Você não vai receber." + "Abrir ajustes" |
| Erro | Chave volta; "Não conseguimos ligar. Tente de novo." |
| Sem conexão | Chave não muda; "Conecte-se para ligar as novidades." |

Desligar: imediato, "Você não recebe mais avisos da Moda Prima" + "Desfazer". Também por Favoritas, Conta > Notificações (vazio: "Você não recebe novidades de nenhuma loja.") e pelo toque no push. Consentimento por loja, data e versão do texto, separado do marketing da Webag; a loja vê o total e, por pessoa, primeiro nome e bairro (WB-418).

### 4.3 Card "Novidade" e push
Para todos (com ou sem opt-in), por 7 dias: "Novidade · hoje", texto (até 120), imagem opcional, "Denunciar". Sem novidade: bloco some. Removida: quem toca no push vê "Aviso removido".
Push: título com nome da loja, corpo cortado em 90, sem dado pessoal, 9h-20h, até 3 por dia e 10 por semana por cliente, somando as lojas (RN-T19).

**testID:** `store.favorite`, `store.follow-switch`, `store.follow-open-settings`, `push-permission.accept|later`, `store.news`, `store.news-report`.

## 5. Favoritas (WB-409)

**Entrada:** atalho "Favoritas" na Início e Conta > Favoritos. Barra inferior segue com 4 abas.
A tela existente (`favorites.tsx`) mantém "Lojas | Produtos" e abre em Lojas. Cada loja: linha (monograma, nome, aberta/fechada com horário, nota, tempo, coração cheio) + "Novidades ligadas/desligadas" com chave (regra da §4.2). Abertas primeiro.

| Estado | Texto |
|---|---|
| Visitante | "Entre para salvar favoritos." / "Eles ficam em todos os seus aparelhos." / "Entrar" |
| Vazio | "Você ainda não favoritou nenhuma loja." / "Ver lojas" |
| Carregando | 4 linhas em skeleton |
| Erro | "Não conseguimos carregar seus favoritos." + "Tentar de novo" |
| Sem conexão | Lista em cache; remover e ligar avisos pedem internet |
| Suspensa ou fora de alcance | "Indisponível" + remover |

**testID:** `favorites.tab-stores|products`, `favorites.item-<id>`, `favorites.remove-<id>`, `favorites.follow-<id>`.

## 6. Checkout sem pagamento no app (WB-400, 404; `pagamento_no_app` desligado)

Ligado: fluxo atual. **Os dois modos nunca aparecem juntos.**
**Passos:** Sacola → Revisar pedido → Pedido enviado.

### 6.1 Sacola
Sem cupom e sem taxa de serviço. "Período de teste: nada será cobrado." Botão "Revisar pedido".

### 6.2 Revisar pedido (nova)
| Bloco | Conteúdo |
|---|---|
| Aviso no topo, sem fechar | "Período de teste: nada será cobrado" / "A Webag não pede dados de cartão, CPF nem Pix." |
| Como pagar | "Pagar na entrega, direto à loja" (ou "na retirada"). Informativo, sem escolha de Pix/Dinheiro e sem troco (DEC-151) |
| Onde · Contato | Endereço com "Trocar" · "A loja fala com você neste WhatsApp" |
| Resumo | Itens, entrega, "Total" |
| Rodapé fixo | "Período de teste: nada será cobrado." + "Fazer pedido" |

E-mail não confirmado: confirma o código antes, sacola mantida. Sem campos de cartão, CPF ou chave Pix.

| Estado | Comportamento |
|---|---|
| Carregando | Skeleton; "Calculando o total" desabilitado |
| Enviando | "Enviando pedido…", sem segundo toque (no máximo 1 pedido) |
| Sem conexão | "Conecte-se para fazer o pedido. Sua sacola está salva." |
| Erro | "O pedido não foi enviado. Sua sacola continua salva." + "Tentar de novo" |

| Caso (`code` a definir no contrato) | Mensagem | Ação |
|---|---|---|
| Pedido em andamento | "Você já tem um pedido em andamento. Conclua ou cancele para pedir de novo." | Ver pedido |
| Acima do teto | "No período de teste o pedido vai até R$ X." | Ver sacola |
| Conta bloqueada | "Fale com o suporte para voltar a pedir." | Falar com o suporte |
| Loja fechada, estoque, preço, alcance | Textos atuais (WB-023) | Atuais |

### 6.3 Depois de confirmar
- "Pedido enviado." / "A loja ainda vai aceitar." · previsão · "R$ 154,80 · teste, nada será cobrado". "Acompanhar pedido".
- Detalhe e Pedidos: "R$ X · teste, nada será cobrado". A comissão nunca aparece no app.
- Atraso e cancelamento: sem texto de devolução ("Nada foi cobrado.") e sem compensação em cupom.
- Recusa ou sem resposta da loja: "A loja não aceitou o pedido. Nada foi cobrado." + "Ver outras lojas".
- Troca de pedido já pago à loja: "A loja devolve o valor direto a você"; troca por tamanho só "Levar à loja" (WB-403).

### 6.4 Acompanhamento (DEC-156)

Sem motoboy da Webag enquanto o J8 não sair: nenhum texto cita motoboy. Barra e linha do tempo com 4 etapas ("Etapa 3 de 4").

| Etapa | Entrega pela loja | Retirada |
|---|---|---|
| 1 | Pedido confirmado | Pedido confirmado |
| 2 | A loja está separando seu pedido | A loja está separando seu pedido |
| 3 | A loja está levando o seu pedido · "Chega entre 18:45 e 19:20" | Pronto para retirar · "Retire hoje até [fechamento]" + endereço da loja |
| 4 | Pedido entregue | Pedido retirado |
| Código | "Código de entrega": "Fale este código a quem entregar só quando o pedido estiver na sua mão." | "Código de retirada": "Fale este código na loja para pegar o pedido." |
| Cartão de endereço | Endereço do cliente | "Retirar em [endereço da loja]" |

Atraso vale só para entrega: "A loja já está levando o seu pedido. Se quiser cancelar mesmo assim…". O cartão "Em andamento" (Pedidos) usa os mesmos textos.

## 7. Acessibilidade, movimento, eventos

- Alvos ≥ 44 (48 dp Android); contraste AA; lima só como fundo com texto `noite`; chaves com `role switch`; folhas com foco no título e retorno ao gatilho.

| Movimento | Propósito | Propriedade / duração | Reduzido |
|---|---|---|---|
| Autoplay do banner | mostrar que há mais | scroll, `motion.base` | desligado |
| Coração | confirmar | escala única, `motion.base` | só troca o ícone |
| Folha | continuidade | nativa | fade |

**Eventos:** os do PRD (`order_placed`, `offline_limit_hit`, `home_shortcut_clicked`, `campaign_page_viewed`, `store_follow_changed`, `store_notice_opened`). Proponho somar `banner_opened {id,destino}`, `banner_paused`, `push_permission {resultado}`.

## 8. Divergências e perguntas ao PO

1. Banner: troca automática aprovada (DEC-151). Teste nas duas plataformas, Android e iPhone (DEC-155).
2. Categorias: 5 colunas quando há mais de 8 (WB-407 fala em 4).
3. Rótulo "novidades e promoções desta loja" (pedido do fundador) vs. "novidades" (WB-413 C1).
4. Resolvido (DEC-151, DEC-156): no teste a loja entrega e recebe; o acompanhamento segue a §6.4.
5. Resolvido (CEO): o atalho "Melhor avaliação" só aparece com 1 loja com 3 avaliações ou mais (§1.3).
