# v1.2, rodada 2: notificações das lojas, pedido de teste, comissão simulada e desbloqueio

> Autor: product-designer. Data: 2026-12-25. Base: DEC-149 a DEC-155; PRD `produto/prd/v1-2-teste-real-app-cliente.md` (RN-T04, T14 a T19; WB-402, 404, 413 a 419). Protótipo: `docs/prototipo/paineis-v3.html`, botão "Telas".
> Substitui as seções L1 e L2 de `v1-2-admin-banners-promocoes.md`. Ajustado pela DEC-156.

Estados comuns a todas as telas: carregando (skeleton com a forma real), erro ("Não conseguimos carregar [o quê]." + "Tentar de novo"), sem conexão ("Sem conexão. Nada foi alterado."; escrita desabilitada), sem permissão ("Você não tem acesso a essa área.").

## 1. Admin master: Notificações das lojas (WB-419)

**Objetivo:** ligar ou desligar o envio de cada loja, ajustar os limites e ver quanto já foi usado.
**Rotas:** `#/admin/notificacoes` e `#/admin/notificacoes/<loja>`. Menu Marketing.
**Perfis:** Super admin edita; Operação só vê (controles desabilitados + "Você pode ver. Só o super admin liga, desliga e altera limites."); Financeiro e Suporte sem acesso.

**Lista** (abas "Lojas (n)" | "Padrão")

| Coluna | Exemplo |
|---|---|
| Loja + situação | Moda Morato · Pode enviar / Limite atingido / Envio desligado / Limite zero (ícone + texto + cor) |
| Envio | chave |
| Hoje, Semana, Mês | "0 de 1 usados" + barra proporcional ao usado; cheio: "2 de 2 usados" + "Limite atingido" |
| Inscritos | 38 (só o número) |
| Ação | "Ver e editar" |

Acima: "8 de 10 lojas com envio ligado." No celular, cada linha vira cartão.
**Aba Padrão:** quadro fixo, só leitura: "Envio: desligado" / "Toda loja nova começa assim. Você liga uma a uma, na aba Lojas. Sem envio ligado, a loja só publica na própria página." Depois: três campos de limite (padrão 1, 2, 8 `[HIPÓTESE]`), "Salvar padrão", "Vale só para lojas aprovadas depois de salvar. As atuais não mudam.", teto por cliente (3/dia, 10/semana, só leitura) e histórico do padrão. Vazio: "Quando você aprovar uma loja, ela aparece aqui com o envio desligado e o limite padrão."

**Detalhe:** voltar · chave + situação · (loja nova) "Loja nova começa com o envio desligado. Ligue para liberar a notificação." · 3 contadores (mesmo padrão da §2.1) · "38 clientes inscritos" · limites (Por dia, Por semana, Por mês) com "Salvar limites" e "Usar o padrão" · Envios da loja (quando, quem, texto, situação, quantos receberam) · Alterações (quando, quem, o que, antes, depois).

| Interação | Resposta |
|---|---|
| Desligar | Confirma: "Desligar o envio da X?" / "A loja para de mandar notificação, mas ainda publica na própria página. Aviso agendado não sai e não conta no limite." [Manter ligado] [Desligar envio] |
| Ligar | Imediato: "Envio da X ligado." |
| Salvar limites | "Limites salvos. Já valem para a loja." Cada campo alterado vira uma linha no histórico |
| Novo limite abaixo do usado | Aviso antes de salvar: "A loja já usou 1 hoje. Com o novo limite, fica bloqueada até liberar. O histórico não muda." |
| Zero | "Com zero, a loja não envia notificação. Só publica na própria página." |

| Erro de validação | Mensagem (no campo, foco no primeiro) |
|---|---|
| Vazio, negativo, decimal | "Use um número inteiro de 0 a 999." |
| Dia > semana | "O limite por dia não pode ser maior que o da semana." |
| Semana > mês | "O limite por semana não pode ser maior que o do mês." |

**Vazios:** "Nenhuma loja ainda" + "Ver lojas para aprovar"; "Esta loja ainda não enviou avisos."; "Nenhuma alteração. A loja está com o padrão desde a aprovação."

## 2. Lojista: Novidades (WB-414, 418)

**Perfis:** só o dono (menu e rota somem para funcionário). Loja suspensa não envia.
**Abas com rota:** Enviar (`#/lojista/novidades`) · Quem ativou (`/inscritos`) · Enviadas (`/enviadas`).

### 2.1 Enviar
Três contadores lado a lado, também em 360 px: "Hoje", "Esta semana", "Este mês". Cada um: número usado + "de Y usados", barra proporcional ao **usado** (vazia = nada usado) e um texto de estado. Janelas em calendário de São Paulo (semana de segunda a domingo).

| Situação do contador | Texto de estado |
|---|---|
| Sobra envio | "1 envio livre" / "2 envios livres" |
| Cheio | "Limite de hoje atingido. Libera amanhã" (ou "da semana", "do mês", com a data) |
| Sobra, mas outra janela está cheia | "Parado: limite da semana atingido" |
| Admin, envio desligado / limite zero | "Envio desligado" / "Limite zero" (nunca "envio livre") |
Depois: "Texto da novidade" (até 120, sem link nem telefone; sem campo de título) · imagem opcional · prévia do push (nome da loja + texto) e da página (7 dias) · botão.

| Estado | O que aparece | Botão |
|---|---|---|
| Liberado, 9h às 20h | "Envios das 9h às 20h. Cada envio conta 1, seja para quantas pessoas for." | "Enviar para 38 clientes" |
| Fora do horário | idem | "Agendar para hoje às 9h" / "amanhã" |
| Ninguém ativou | idem | "Publicar na página da loja" (não consome) |
| Limite atingido | Contador em destaque + "Limite de hoje atingido (1 de 1). Libera amanhã. Seu texto fica guardado." Se mais de um, a mensagem cita o que libera mais tarde | desabilitado |
| Envio desligado ou limite zero | "A notificação no celular está desligada para sua loja." / "Você ainda pode publicar a novidade na página da loja. Ninguém recebe aviso no celular. Quem liga a notificação é a Webag." + "Falar com o suporte". Sem contadores e sem prévia do push | "Publicar só na página da loja" (ativo, sem confirmação, não consome) |
| 1º envio | caixa "O que eu anuncio é oferta e vou cumprir." | |

Confirmação: "Enviar para 38 clientes?" / "Conta 1 envio hoje, na semana e no mês. Depois de enviado, o aviso não volta." [Voltar] [Confirmar envio]. O servidor revalida: "Não foi enviado: o limite acabou ou o envio foi desligado."

| Erro (não consome limite, texto mantido) | Mensagem |
|---|---|
| Vazio / longo | "Escreva a novidade." / "O texto passou de 120 letras." |
| Link ou telefone | "Tire o link ou o telefone do texto." |
| Sem aceite | "Marque que vai cumprir o que anunciar." |
| Imagem | "Use JPG, PNG ou WebP." / "A imagem tem 7,2 MB. O máximo é 5 MB." |
| Falha de envio | "A novidade não foi enviada. Seu texto continua aqui." + "Tentar de novo" |

```mermaid
flowchart TD
  A[Escreve] --> B{Ligado pela Webag?}
  B -- não --> P[Publica só na página, sem notificação]
  B -- sim --> C{Há seguidor?}
  C -- não --> P[Publica só na página, não consome]
  C -- sim --> D{Sobra em dia, semana e mês?}
  D -- não --> L[Bloqueado: qual limite e quando libera]
  D -- sim --> E{Entre 9h e 20h?}
  E -- sim --> F[Confirma e envia: consome 1]
  E -- não --> G[Agenda para 9h: pode cancelar e devolve]
  F -- falha total --> H[Não consome, texto mantido]
```

### 2.2 Quem ativou (WB-418)
"38 pessoas ativaram os avisos" · "Só primeiro nome e bairro. Sem telefone, e-mail ou endereço, e sem exportar." · lista (Mariana · Jardim Alegria; sem endereço: "Bairro não informado"). Vazio: "Ninguém ativou os avisos ainda". Erro: "Não conseguimos carregar a lista" + "Tentar de novo", nunca lista parcial.

### 2.3 Enviadas
Texto, data, autor, situação ("Recebida por 37", "Agendada · 38 clientes", "Só na página da loja", "Cancelada, não contou"). Ações: "Cancelar envio" (só agendada) ou "Apagar da loja" (continua contando). Vazio: "Você ainda não enviou novidades".

## 3. Lojista: pedido no teste (WB-402, DEC-151)

Sem "Cobrar", sem "Recebi/Não recebi", sem registro de recebimento e sem "Pago no app".

| Onde | Conteúdo |
|---|---|
| Cartão do pedido | Selo "Pedido de teste: não cobrar" · "Entrega pela loja" ou "Retirada na loja" · total · quadro de comissão (§4) |
| Aceite | Contagem de 30 min |
| Entrega | Em preparo: "Saiu para entrega" → "Confirmar entrega" (código de 4 números) ou "Cliente ausente" (confirma; conta contra o cliente) |
| Retirada | "Marcar pronto para retirar" → "Entregar ao cliente" (código) |
| Abas | Novos · Em preparo · A entregar · Histórico |
| Comanda | "PEDIDO DE TESTE: NÃO COBRAR", tipo, itens, entrega, "Total (não cobrar)". **Sem comissão**: o papel vai para o cliente (WB-417 C2) |
| Erro | "Código errado. Peça o código que aparece no app do cliente." |

## 4. Comissão simulada (WB-417, DEC-154)

Padrão **10%**, sobre os produtos. Selo fixo **"Simulada, não cobrada"** (ícone + texto). Congelada na criação do pedido. Nunca no app do cliente nem na comanda. Recusado, sem resposta e cliente ausente não mostram nem somam.

`Resultado da loja (simulado) = produtos - comissão + entrega da loja`

| Tela | Como aparece |
|---|---|
| Pedido do lojista | Produtos · Entrega da loja · Comissão Webag (10%) · Resultado da loja (simulado) + selo |
| Produtos (lojista) | "Resultado simulado" no lugar de "Você recebe" |
| Financeiro do lojista | Destaque: resultado simulado; vendas, comissão, entrega; extrato por pedido com "Simulado"; sem "A receber", "Pago" ou Mercado Pago. Vazio: "Sem comissão no período" e R$ 0,00 |
| Admin, `#/admin/financeiro` (Super admin, Financeiro) | Dois quadros separados, nunca somados: "Comissão no período" (simulada) e "Comissão real (cobrada)" R$ 0,00. Tabela por loja, "Ver pedidos", "Exportar CSV" (cada linha diz simulada ou real) |

## 5. Admin: Clientes bloqueados (WB-404 C5)

**Rota:** `#/admin/clientes`, menu Operação. **Perfis:** Super admin e Operação desbloqueiam; Suporte só vê, sem o botão, com "Você pode ver. Só Operação e Super admin desbloqueiam." (DEC-156). A API também recusa.
**Layout:** abas Bloqueados | Desbloqueados. Cartão: primeiro nome e inicial, telefone mascarado, bairro, ocorrências (tipo, data, pedido, loja), "Desbloquear".
**Ação:** "Desbloquear Diego M.?" / "As 2 ocorrências deixam de contar e a pessoa volta a pedir agora." Motivo obrigatório ("Escreva o motivo do desbloqueio.") [Manter bloqueado] [Desbloquear cliente]. Vai para a auditoria.
**Vazio:** "Nenhum cliente bloqueado" / "Nenhum desbloqueio ainda".

## 6. Acessibilidade, plataforma, eventos

- Alvos de 44 px ou mais; chaves com `role="switch"` e nome da loja no rótulo; contador lido como "0 de 1 usados, 1 envio livre" (barra oculta do leitor); situação nunca só por cor; erro com `aria-describedby`.
- Painéis web: iguais em Android e iOS (DEC-155).
- Eventos (com o PO): `store_notice_published {store_id}`, `store_notice_blocked {motivo: dia|semana|mes|desligado}`. Auditoria: liberação, limites, padrão e desbloqueio (quem, quando, antes e depois).

## 7. Admin: localização da loja (WB-421 C2, DEC-156)

**Onde:** detalhe da loja em `#/admin/aprovacao/<loja>` (pendente ou já decidida), cartão "Localização da loja" entre "Dados da loja" e "Checklist". Sem geocodificador pago.

| Item | Conteúdo |
|---|---|
| Selo | "Definida" ou "Sem localização" + origem ("Marcada pelo lojista, na loja" / "Informada pela Operação Webag") |
| Campos | "Latitude", "Longitude", "Motivo (fica na auditoria)". Aceita vírgula ou ponto; colar "lat, lon" num campo preenche os dois |
| Conferência | Link "Abrir no mapa para conferir" (OpenStreetMap, nova aba, leva só as coordenadas); some enquanto os números forem inválidos |
| Ação | "Salvar localização" → "Localização salva." Audita quem, loja e ponto |
| Erros | "Use só o número, como -23.281700." · "Esse ponto fica fora da região atendida. Confira os números e o sinal de menos." · "Escreva o motivo." |
| Perfis | Super admin e Operação editam; Suporte vê com campos desabilitados |

A caixa da região no protótipo é aproximada `[HIPÓTESE]`; quem decide é o servidor.
