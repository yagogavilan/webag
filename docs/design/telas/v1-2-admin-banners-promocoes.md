# Admin master: banners e páginas de promoção · Lojista: novidade (v1.2)

> Autor: product-designer. Data: 2026-12-25. PRD: WB-411, 412, 414, 416 (`produto/prd/v1-2-teste-real-app-cliente.md`). App: `v1-2-app-cliente-teste.md`. Protótipo: `docs/prototipo/paineis-v3.html` (`#/admin/banners`, `#/lojista/novidades`).
> Criar banner leva 1 janela: imagem, destino, quando, com o celular ao lado.

## A1. Banners (WB-411)

**Perfis:** quem já publica banner (Super admin e Operação); ações auditadas.
**Layout:** abas "Banners (n)" | "Páginas de promoção (n)" · "O app mostra nesta ordem. Arraste ou use as setas. 2 de 8 no ar." · "Ver no celular" · "Novo banner" · lista.
**Item:** setas subir/descer e arraste (WCAG 2.5.7) · posição · miniatura 2:1 · título · destino · período · selo (No ar, Agendado, Pausado, Encerrado; texto + cor) · toques · chave · "Editar" · "Duplicar" (sem reenviar imagem) · "Excluir".

| Ação | Resposta |
|---|---|
| Reordenar | Salva na hora: "Ordem salva." e posição anunciada |
| Pausar/ativar | "Banner pausado." / "Banner ativado." |
| Duplicar | Cria cópia pausada: "Cópia criada, pausada." |
| Excluir | "Excluir este banner? Ele sai do app agora." [Excluir banner] [Manter] |
| 9º no ar na cidade | "Já há 8 banners no ar nesta cidade. Pause um para publicar outro." |
| Publicar | "Banner publicado. Aparece no app em até 5 minutos." |

**Estados:** 3 linhas em skeleton · vazio: "Nenhum banner. O app não mostra o espaço." + "Novo banner" · erro: "Não conseguimos carregar os banners." + "Tentar de novo" · sem conexão: "Sem conexão. Nada foi alterado." · sem permissão: "Você não tem acesso a essa área."

## A2. Novo / editar banner

| Passo | Campos |
|---|---|
| Imagem | Arrastar ou "Escolher imagem". Guia: "1200 x 600 px (2:1). JPG, PNG ou WebP, até 5 MB. Deixe o texto longe das bordas." Fora de 2:1: recorte na tela com "Zoom", "Horizontal", "Vertical" (sliders, funcionam no teclado) e moldura de área segura |
| Título | Até 40. Não vai escrito na imagem: é o que o leitor de tela fala e o que aparece se a imagem falhar |
| Ao tocar, abrir | Página de promoção · Loja · Categoria · Campanha (lista automática: Maiores descontos, Entrega grátis, Melhor avaliadas) · Produto. Cupom fica oculto no teste |
| Quando e onde | "Começa em" (vazio = agora) · "Termina em" (vazio = sem fim) · Cidades |

Prévia em moldura de celular ao lado (abaixo em tela estreita). Botão: "Publicar banner" ou "Agendar banner"; secundário "Salvar pausado". Ajuda fixa: "Só anuncie desconto, prazo ou frete que o app cumpre." (RN-T12).

| Erro | Mensagem |
|---|---|
| Sem imagem | "Escolha a imagem do banner." |
| Formato / peso | "Use JPG, PNG ou WebP." / "A imagem tem 7,2 MB. O máximo é 5 MB." |
| Pequena | "A imagem tem 600 x 300. Use pelo menos 800 x 400 para não ficar borrada." |
| Título / destino vazio | "Escreva o título do banner." / "Escolha para onde o banner leva." |
| Destino inativo | "Essa loja está pausada. Escolha outro destino." |
| Datas | "O fim precisa ser depois do começo." |
| Envio falhou | "A imagem não subiu. O que você preencheu continua aqui." + "Tentar de novo" |

Fechar com alterações: "Descartar o que você preencheu?" [Descartar] [Continuar editando].

## A3. Ver no celular
Início em moldura, carrossel arrastável com os banners no ar.

## A4. Páginas de promoção (WB-412)

**Lista:** miniatura · título · "2 lojas, 6 produtos" · período · selo · "Editar" · "Criar banner" · chave. **Vazio:** "Nenhuma página ainda." / "Monte uma página com produtos ou lojas e ligue um banner a ela."
**Editor:** imagem (mesmo componente) · Título (até 60) · Texto (até 500, contador) · busca + marcar lojas (até 20) e produtos (até 50) · escolhidos com subir/tirar · período · cidade · prévia · "Publicar página". Depois: "Página publicada." + "Criar banner para ela". A página mostra o preço vigente; não cria desconto (RN-T10).

| Erro | Mensagem |
|---|---|
| Sem título / sem item | "Escreva o título da página." / "Escolha pelo menos 1 produto ou loja." |
| Limite | "Cabem até 50 produtos e 20 lojas." |
| Item indisponível | Aviso "Sem estoque: não aparece no app" |

A11y: foco no primeiro erro; janela prende o foco e devolve ao fechar.

## L1. Lojista: Novidades (WB-414)

**Perfis:** dono e funcionário com permissão. Loja suspensa não publica. Menu "Minha loja > Novidades" (no celular, "Mais").
**Layout:** "38 clientes pediram para saber. Você pode enviar mais 2 nos próximos 7 dias." · Título (até 60) · Texto (até 300) · Imagem opcional · prévia do push e da página da loja · "Enviar novidade" · "Enviadas" (data, título, enviados, "Apagar da loja").

- Menos de 5 seguidores: "Menos de 5 clientes" (RN-T16). Nunca nomes nem quem abriu.
- 1ª publicação: caixa "O que eu anuncio é oferta e vou cumprir." (WB-414 C6).
- Confirmação: "Enviar para 38 clientes?" / "Depois de enviado, o aviso não volta." [Enviar] [Voltar].
- Fora de 9h-20h: botão "Agendar para as 9h".

| Estado | Texto |
|---|---|
| Ninguém ativou | "Ninguém ativou ainda; o aviso fica na sua página." Botão "Publicar na loja" |
| Limite | "Você já enviou 2 em 7 dias. O próximo libera em 28/12." (rascunho guardado) |
| Vazio | "Você ainda não enviou novidades." |
| Carregando | Skeleton do resumo e 2 linhas |
| Erro | "A novidade não foi enviada. Seu texto continua aqui." + "Tentar de novo" |
| Sem conexão | "Conecte-se para enviar. O rascunho fica neste aparelho." |
| Sem permissão | "Você não tem permissão para enviar novidades." |
| Validação | "Escreva o título." / "Escreva a novidade." / "Tire o link ou o telefone do texto." / "A imagem tem 7,2 MB. O máximo é 5 MB." |

Moderação (WB-416): denúncias entram na fila "Moderação"; remover pede motivo e avisa a loja.

## L2. Lojista: pedido sem pagamento (WB-402; não está no protótipo)
No cartão do pedido, detalhe e comanda, em destaque: "Cobrar R$ 154,80 na entrega · Dinheiro, troco para R$ 200,00"; no lugar de "Você recebe", "Período de teste: sem comissão". Ao concluir a retirada: "Recebi em Pix" · "Recebi em dinheiro" · "Não recebi" (obrigatório escolher). Entrega concluída sem resposta: selo "Pagamento não informado" + lembrete. Falta protótipo antes da leva A, junto do desbloqueio de cliente no admin (WB-404 C5).

## Contrato (backend e tech-lead)
Destino `promo` e `campaign` no banner; entidade página de promoção; seguir loja; novidade (criar, listar, remover, denunciar). Imagens: recorte no cliente, sem EXIF.

## Eventos
`store_notice_published {store_id}` (PRD); auditoria de `banner_published`, reordenação, página publicada.
