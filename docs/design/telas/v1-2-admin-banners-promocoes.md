# Admin master: banners e páginas de promoção · Lojista: novidade (v1.2)

> Autor: product-designer. Data: 2026-12-25. App: `v1-2-app-cliente-teste.md`. Protótipo: `docs/prototipo/paineis-v3.html` (`#/admin/banners`, `#/lojista/novidades`; botão "Telas").
> Base: WB-115 (`prd/admin.md`: 2:1, até 5 MB, destino, cidades, período, ordem, ativo, cliques) e WB-118. Perfis: admin Super e Operação; novidade só Dono [proposta].
> Fluxo do admin: criar leva 3 passos visíveis numa janela só (imagem, destino, quando), com o celular ao lado.

## A1. Banners (WB-###)

**Objetivo:** trocar a vitrine da Início sem deploy. **Ação principal:** "Novo banner".
**Layout:** abas "Banners (n)" | "Páginas de promoção (n)" · ajuda "O app mostra nesta ordem. Arraste ou use as setas." · botões "Ver no celular" e "Novo banner" · lista.
**Item:** alça de arrastar + setas subir/descer (alternativa ao arraste, WCAG 2.5.7) · posição · miniatura 2:1 · título · destino · período · selo (No ar, Agendado, Pausado, Encerrado; texto + cor) · cliques · chave Ativo · "Editar" · "Excluir".

| Ação | Comportamento |
|---|---|
| Reordenar | Salva na hora; toast "Ordem salva."; anuncia "Banner movido para a posição 2" |
| Pausar/ativar | Chave; toast "Banner pausado." / "Banner no ar." |
| Excluir | "Excluir este banner? Ele sai do app agora." [Excluir banner] [Manter] |
| Mais de 6 no ar | Bloqueia: "Já há 6 banners no ar. Pause um para publicar outro." |

**Estados:** carregando (3 linhas skeleton) · vazio: "Nenhum banner ainda." / "Sem banner, a Início do app começa nas categorias." / "Novo banner" · erro: "Não conseguimos carregar os banners." + "Tentar de novo" · sem conexão: "Sem conexão. Nada foi alterado." · sem permissão: "Você não tem acesso a essa área."

## A2. Novo / editar banner

| Passo | Campos |
|---|---|
| 1. Imagem | Área de envio (arrastar ou "Escolher imagem"). Guia sempre visível: "1200 x 600 px (2:1). JPG, PNG ou WebP, até 5 MB. Deixe o texto longe das bordas." Depois do envio: recorte 2:1 fixo com controles "Zoom", "Horizontal", "Vertical" (sliders, funcionam no teclado) e moldura de área segura (8%) |
| 2. Título | "Título do banner" (até 40). Não é escrito sobre a imagem: é o que o leitor de tela fala e o que aparece se a imagem falhar |
| 3. Ao tocar, abrir | Destino: Página de promoção · Loja · Categoria · Campanha (lista automática: Maiores descontos, Entrega grátis, Melhor avaliadas) · Produto e Cupom (já no WB-115). Segundo campo conforme a escolha |
| 4. Quando | "Começa em" (vazio = agora) · "Termina em" (vazio = sem fim) · Cidades |

**Lateral:** prévia em moldura de celular, atualiza ao digitar. Abaixo da janela em telas estreitas.
**Botão final:** "Publicar banner" (começa agora) ou "Agendar banner" (começa depois). Secundário: "Salvar pausado".

| Erro | Mensagem |
|---|---|
| Sem imagem | "Escolha a imagem do banner." |
| Formato | "Use JPG, PNG ou WebP." |
| Peso | "A imagem tem 7,2 MB. O máximo é 5 MB." |
| Pequena | "A imagem tem 600 x 300. Use pelo menos 800 x 400 para não ficar borrada." |
| Título vazio | "Escreva o título do banner." |
| Destino vazio | "Escolha para onde o banner leva." |
| Destino inativo | "Essa loja está pausada. Escolha outro destino." |
| Datas | "O fim precisa ser depois do começo." |
| Envio falhou | "A imagem não subiu. O que você preencheu continua aqui." + "Tentar de novo" |

Fechar com alterações: "Descartar o banner?" [Descartar] [Continuar editando].

## A3. Ver no celular
Janela com a Início em moldura 360 px: cabeçalho, carrossel arrastável com os banners no ar (e o em edição), pontos, categorias em bloco. Opção "Ver como estará em [data]" fica para depois.

## A4. Páginas de promoção (WB-###)

**Lista:** miniatura · título · "6 produtos" · período · selo · "Editar" · "Criar banner" · chave.
**Vazio:** "Nenhuma página ainda." / "Monte uma página com produtos ou lojas e ligue um banner a ela." / "Nova página".

**Editor:** imagem 2:1 (mesmo componente do banner) · Título (até 40) · Texto (até 200, com contador) · "O que mostrar": Produtos ou Lojas · busca + caixas de marcar; selecionados com subir/descer e remover · Começa/Termina · prévia no celular · "Publicar página".
Depois de publicar: "Página publicada." + "Criar banner para ela" (destino já preenchido).

| Erro | Mensagem |
|---|---|
| Sem título | "Escreva o título da página." |
| Sem itens | "Escolha pelo menos 1 produto ou loja." |
| Item indisponível | Selo "Sem estoque: não aparece no app" |
| Excluir página com banner | "Um banner leva para esta página. Excluir a página pausa o banner." [Excluir página] [Manter] |

A11y: foco no primeiro erro; janela prende o foco e devolve ao fechar; a prévia é `aria-hidden` quando repete o formulário.

## L1. Lojista: Novidades (WB-###)

**Objetivo:** avisar quem pediu, em menos de 1 minuto. **Ação principal:** "Enviar novidade". Menu "Minha loja > Novidades" (no celular, em "Mais").

**Layout:** resumo "38 clientes pediram para saber" + "Você pode enviar mais 2 esta semana" · Texto (até 120, contador) · Imagem opcional (2:1) · prévia do aviso no celular e na página da loja · botão · "Enviadas" (data, texto, enviados, abertos, "Apagar da loja").

- Menos de 10 inscritos: "Menos de 10 clientes pediram para saber" (não identificar pessoas, DEC-092).
- Confirmação: "Enviar para 38 clientes?" / "Depois de enviado, o aviso não volta. A novidade fica 7 dias na página da loja." [Enviar] [Voltar].
- Fora de 9h-20h: botão vira "Agendar para amanhã às 9h".
- Sem link nem telefone no texto (contato é o botão de WhatsApp da loja). Webag pode remover (Moderação).

| Estado | Texto |
|---|---|
| Nenhum inscrito | "Ninguém ligou os avisos ainda. A novidade aparece na página da loja mesmo assim." Botão: "Publicar na loja" |
| Limite da semana | "Você já enviou 2 esta semana. O próximo libera na segunda." (botão desabilitado, rascunho guardado) |
| Histórico vazio | "Você ainda não enviou novidades." |
| Carregando | Skeleton do resumo e de 2 linhas |
| Erro | "A novidade não foi enviada. Seu texto continua aqui." + "Tentar de novo" |
| Sem conexão | "Conecte-se para enviar. O rascunho fica neste aparelho." |
| Sem permissão (funcionário) | "Só o dono da loja envia novidades." |

**Mensagens:** "Escreva a novidade." · "Tire o link ou o telefone do texto." · "A imagem tem 7,2 MB. O máximo é 5 MB."

## Contrato necessário (para backend e tech-lead)
`banners` ganha destino `promo` e `campaign`; nova entidade página de promoção; seguir loja (`PUT/DELETE /v1/me/stores/{id}/follow`); novidade da loja (criar, listar, remover); parâmetro `novidade_loja_max_semana`; flag `pagamento_no_app`. Imagem de banner e de novidade: recorte feito no cliente, sem EXIF.

## Eventos
`banner_published`, `banner_reordered`, `promo_published`, `news_sent {inscritos}`, `news_removed`.
