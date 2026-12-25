# v1.2, rodada 2: notificações das lojas, pedido de teste, comissão simulada e desbloqueio

> Autor: product-designer. Data: 2026-12-25. Base: DEC-149 a DEC-155; PRD `produto/prd/v1-2-teste-real-app-cliente.md` (RN-T04, T14 a T19; WB-402, 404, 413 a 419). Protótipo: `docs/prototipo/paineis-v3.html`, botão "Telas".
> Substitui as seções L1 e L2 de `v1-2-admin-banners-promocoes.md`. Ajustado pela DEC-156.
> Atualizado em 2026-12-25 — DEC-161 a DEC-167 (§4, §5, §7 e §8), alinhado ao que foi construído. **O QA testa contra este texto**; onde ele divergir do protótipo, vale o texto.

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

*Atualizado em 2026-12-25 — DEC-161, DEC-163, DEC-165*

Padrão **10%**, sobre os produtos. Selo fixo **"Simulada, não cobrada"** (ícone + texto). Congelada na criação do pedido. Nunca no app do cliente nem na comanda. Recusado, sem resposta e cliente ausente não mostram comissão nem somam (no extrato, ver §4.1).

`Resultado da loja (simulado) = produtos + entrega da loja - devolvido pela loja - comissão que sobrou`

**Vendas do teste e Vendas reais nunca são somadas** (resumo, extrato, CSV e relatórios). **Desistência total** do cliente zera o resultado simulado daquele pedido (resumo, extrato, CSV e detalhe).

| Tela | Como aparece |
|---|---|
| Pedido do lojista | Produtos · Entrega da loja · Comissão Webag (10%) · Resultado da loja (simulado) + selo |
| Produtos (lojista) | "Resultado simulado" no lugar de "Você recebe" |
| Financeiro do lojista | §4.1 |
| Admin, `#/admin/financeiro` (Super admin, Financeiro) | Dois quadros separados, nunca somados: "Comissão no período" (simulada) e "Comissão real (cobrada)" R$ 0,00. Tabela por loja, "Ver pedidos", "Exportar CSV" (cada linha diz simulada ou real) |
| Admin, Relatórios | "Teste (sem pagamento)" e "Vendas reais" lado a lado, mesmo filtro, sem total somado. CSV de faturamento: §4.2 |

### 4.1 Financeiro do lojista (só o dono)

*Atualizado em 2026-12-25 — DEC-161, DEC-163, DEC-165, DEC-168 (BUG-054, BUG-055)*

No teste, o subtítulo é "Vendas e comissão do Webag no período de teste. Nada é cobrado." Abas "Resumo" e "Extrato" (sem "Recebimentos"). Sem "A receber", "Pago", "Você recebe" ou Mercado Pago no quadro do teste.

**Resumo**

| Situação da loja | O que aparece |
|---|---|
| No teste, sem venda real | Só o quadro "Vendas do teste" |
| No teste, com venda real no período | Quadro "Vendas do teste", depois o bloco "Vendas reais" |
| Depois da virada, com pedido de teste no período | Bloco "Vendas reais" (se vazio: "Ainda sem vendas reais neste período. Elas aparecem quando um pedido for pago.") e o quadro "Vendas do teste" separado |
| Depois da virada, sem pedido de teste e sem venda | "Ainda sem vendas" / "Quando o primeiro pedido for pago, os números aparecem aqui." + "Ver meus pedidos" |

**Quadro "Vendas do teste":** selo "Simulada, não cobrada" · destaque "Resultado simulado" + "n pedidos entregues" · linhas "Vendas (produtos)", "Entrega da loja", "Devolvido pela loja" (só se houve), "Comissão Webag (simulada)", "Resultado simulado". Só pedidos entregues. Zerado: "Sem comissão no período: R$ 0,00. Ela aparece quando um pedido é entregue."

**Extrato:** seletor "Vendas do teste" | "Vendas reais" (abre no teste se a loja está no teste), uma lista por vez. Linha do teste: número · resultado · "data · Vendas R$ X · Entrega R$ Y · Devolvido R$ Z · Comissão R$ W (simulada)" · selo da situação. Desistência total (pedido entregue): resultado R$ 0,00, comissão R$ 0,00.

**Situação da linha do teste (modo direto).** Só pedido entregue tem valor (RN-T04). Nos demais, vendas, entrega, estornos (devolvido), comissão e líquido (resultado) saem R$ 0,00 na tela e no CSV; na tela, os quatro campos da linha aparecem, mesmo zerados.

| Pedido | Selo na tela | Dica na linha (texto visível) | `situacao` no CSV |
|---|---|---|---|
| Entregue | "Simulado" | sem dica | `sem repasse (simulado)` |
| Aberto (ainda não entregue) | "Ainda não conta" (ícone de relógio, neutro) | "Passa a contar quando o pedido for entregue." | `ainda não conta` |
| Recusado ou cancelado (inclui sem resposta e cliente ausente) | "Não conta" (neutro) | "Pedido recusado ou cancelado." | `não conta` |

A dica fica abaixo da linha, nunca só em tooltip, e é lida junto com o selo. Quando o pedido vira ENTREGUE, a mesma linha passa a mostrar os valores.

**CSV ("Exportar CSV"):** um arquivo por tipo, `extrato-teste-<de>-a-<ate>.csv` ou `extrato-vendas-reais-<de>-a-<ate>.csv`. UTF-8 com BOM, separador `;`, valores em reais com vírgula decimal. *(DEC-167)*

Colunas, nesta ordem (`finance/statement.csv`): `pedido`, `pago_em`, `status_pedido`, `vendas`, `comissao`, `taxa_provedor`, `estornos`, `liquido`, `situacao`, `comissao_tipo` (`simulada` ou `real`), `entrega`.

| Linha | Regra |
|---|---|
| Simulada (teste) | `vendas + entrega - estornos - comissao = liquido`, linha a linha e na soma das linhas |
| Simulada de pedido não entregue (aberto, cancelado ou recusado) | `vendas`, `entrega`, `estornos`, `comissao` e `liquido` 0,00; `situacao` conforme a tabela acima; não altera as somas |
| Real | `entrega` sai 0,00 (a taxa não fica com a loja); a fórmula acima é do teste; `situacao` como hoje |

`pago_em` mantém o nome; no modo direto é a data em que o pedido foi recebido, e a tela não a chama de pagamento.

**Coerência (mesmo período, por data de recebimento; só "Vendas do teste").** A soma das linhas, na tela (todas as páginas) e no CSV, é igual ao quadro do Resumo:

| Coluna do CSV | Linha do Resumo |
|---|---|
| `vendas` | "Vendas (produtos)" |
| `entrega` | "Entrega da loja" |
| `estornos` | "Devolvido pela loja" |
| `comissao` | "Comissão Webag (simulada)" |
| `liquido` | "Resultado simulado" |

Exemplo de aceite (WB-417 C5): 2 entregues e 2 recebidos, R$ 50,00 cada, sem entrega nem devolução: comissão R$ 10,00 e resultado R$ 90,00 no resumo, no extrato e no CSV. Período só com pedidos abertos: resumo zerado e linhas "Ainda não conta".

| Estado | Texto |
|---|---|
| Carregando | Skeleton ("Carregando os valores", "Carregando o extrato") |
| Extrato vazio | "Sem vendas do teste neste período." / "Sem vendas reais neste período." |
| Erro / sem conexão | Estado de erro padrão + "Tentar de novo"; exportar sem conexão: "Conecte-se para exportar." |
| Exportação | "Preparando…" · "Extrato exportado." · "Não foi possível exportar. Tente de novo." |
| Funcionário | Sem acesso |

### 4.2 Admin: CSV de faturamento (`reports/finance/revenue.csv`)

*Atualizado em 2026-12-25 — DEC-168 (BUG-054, BUG-055)*

Teste e real nunca no mesmo arquivo nem somados. Colunas atuais na mesma ordem, mais `situacao` no fim.

| Linha `simulada` | `bruto`, `taxa_entrega`, `estornos`, `comissao`, `liquido_lojista` | `total_pago` | `situacao` |
|---|---|---|---|
| Entregue | valores do pedido | 0,00 (nada foi pago no app) | `sem repasse (simulado)` |
| Aberto | 0,00 | 0,00 | `ainda não conta` |
| Recusado ou cancelado | 0,00 | 0,00 | `não conta` |

- Pedido nunca pago (todo pedido do modo direto, inclusive entregue) tem `total_pago` 0,00.
- Demais colunas de dinheiro das linhas simuladas: 0,00. Vale `bruto + taxa_entrega - estornos - comissao = liquido_lojista`.
- Linha `real`: valores como hoje, `situacao` vazia.
- Para o mesmo período, a soma de `comissao` das linhas simuladas é igual à comissão simulada do financeiro do admin. Para uma loja, `bruto`, `taxa_entrega`, `estornos`, `comissao` e `liquido_lojista` somam o mesmo que `vendas`, `entrega`, `estornos`, `comissao` e `liquido` do extrato do lojista.

## 5. Admin: Clientes bloqueados (WB-404 C5)

*Atualizado em 2026-12-25 — DEC-163, DEC-165, DEC-166*

**Rota:** `/admin/clientes`, menu Operação. **Perfis:** Super admin e Operação desbloqueiam; Suporte só vê, sem o botão, com "Você pode ver. Só Operação e Super admin desbloqueiam." (DEC-156). A API também recusa.
**Cabeçalho:** "Clientes bloqueados" / "Quem faltou na entrega ou na retirada vezes demais na mesma loja. O bloqueio vale só naquela loja."
**Abas:** "Bloqueados" | "Desbloqueados". "Ver mais" no fim da lista.

| Aba | Cartão (de cima para baixo) |
|---|---|
| Bloqueados | "Diego M." + selo "Pediu revisão" (se pediu) · "E-mail: d***@exemplo.com · Última falta em [data e hora]" (ou "E-mail não informado") · "Bloqueado em: Moda Morato (2 faltas)" · "Ver ocorrências" (abre a ficha do cliente) · "Desbloquear" |
| Desbloqueados | "Diego M." · "E-mail: d***@exemplo.com · Desbloqueado em [data e hora] por [admin]" · "Motivo: [texto] · 2 faltas deixaram de contar" · "Ver ocorrências" |

**Minimização (LGPD):** e-mail mascarado. **Sem telefone, sem bairro e sem lista de ocorrências no cartão** por enquanto.

**Desbloquear:** "Desbloquear Diego M.?" / "As faltas deixam de contar e a pessoa volta a pedir agora. O motivo vai para a auditoria." Campo "Motivo" (5 a 300 letras; erro "Escreva o motivo do desbloqueio (mínimo 5 caracteres)."), com a dica sempre visível abaixo: "Não escreva dados pessoais." (ligada ao campo por `aria-describedby`; vale também no desbloqueio pela ficha do cliente) · [Desbloquear cliente] [Cancelar]. Sucesso: "Cliente desbloqueado. Registrado na auditoria." Falhas: "Seu perfil não pode desbloquear clientes." / "Não foi possível desbloquear. Nada foi alterado."

| Estado | Bloqueados | Desbloqueados |
|---|---|---|
| Carregando | Skeleton "Carregando os clientes bloqueados" | Skeleton "Carregando os desbloqueios" |
| Vazio | "Nenhum cliente bloqueado" / "Quando alguém for bloqueado por não comparecer, aparece aqui." | "Nenhum desbloqueio ainda" / "Quando um cliente for desbloqueado, o registro aparece aqui." |
| Erro | "Não conseguimos carregar os clientes bloqueados" + "Tentar de novo" | "Não conseguimos carregar os desbloqueios" + "Tentar de novo" |
| Sem conexão | "Sem conexão. Nada foi alterado."; desbloquear desabilitado | Estado de erro sem conexão |
| Sem permissão | "Sem acesso" (Financeiro) | idem |

**Aba Desbloqueados:** vem de `GET /v1/admin/direct-orders/unblocked` (`users:read`). Todos os perfis da tela veem os desbloqueios de qualquer autor, com motivo e nome de quem desbloqueou, sem aviso de escopo (DEC-166). Sem o nome: "por admin"; sem o motivo: "Motivo: não informado"; o trecho "faltas deixaram de contar" some se for zero.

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

A caixa da região no protótipo é aproximada `[HIPÓTESE]`; quem decide é o servidor. Mover o ponto mais de 500 m gera alerta para o admin (DEC-165, `[HIPÓTESE]` revisável após o teste).

## 8. Admin: Convidados do teste (SEC-234, SEC-241)

*Atualizado em 2026-12-25 — DEC-164, DEC-165, DEC-166*

**Objetivo:** liberar, um a um, quem pode criar conta e pedir enquanto o teste é fechado.
**Rota:** `/admin/convidados`, menu Operação. **Perfis:** Super admin e Operação; os demais: "Sem acesso".
**Cabeçalho:** "Convidados do teste" / "Enquanto o teste é fechado, só quem está nesta lista cria conta e faz pedido, com o e-mail convidado e confirmado. Cadastre também os lojistas e a equipe das lojas."

**O convite é só por e-mail.** O celular é anotação e não libera nada. A comparação ignora maiúsculas, o trecho `+x` e, no Gmail, os pontos. Um convite vale para uma conta: a primeira que confirmar o e-mail. Trocar o e-mail da conta libera o convite antigo.

| Bloco | Conteúdo |
|---|---|
| "Novo convidado" | "Nome (opcional)" · "E-mail" · "Celular (opcional, só anotação)" · "Adicionar convidado" ("Adicionando…") |
| Linha | Nome (ou e-mail) + selo · e-mail (só quando há nome) · celular · "confirmou em [data e hora]" (só com o e-mail confirmado) · "Remover" |
| Selo | **"E-mail confirmado"** (o convite já está preso a uma conta) ou **"Ainda não confirmou"** (cobre quem não criou a conta e quem criou e não digitou o código). Texto sempre presente; a cor só reforça |

| Situação | Texto |
|---|---|
| Adicionado | "Convidado adicionado. Já pode criar a conta com esse e-mail." |
| E-mail vazio / inválido | "Informe o e-mail da pessoa." / "Confira o e-mail." |
| Celular inválido | "Confira o celular com DDD." |
| Já na lista | "Esse e-mail ou celular já está na lista." (recusa de duplicado; o celular segue sem dar acesso) |
| Remover | "Remover [nome]?" / "A pessoa deixa de poder fazer pedido enquanto o teste for fechado." [Remover convite] [Manter] · depois: "Convite removido." |
| Falha ao remover | "Não foi possível remover. Nada foi alterado." |
| Carregando | Skeleton "Carregando os convidados" |
| Vazio | "Nenhum convidado ainda" / "Sem convidados, ninguém consegue criar conta no teste." |
| Erro / sem conexão | Erro padrão + "Tentar de novo" · "Sem conexão. Nada foi alterado." (adicionar e remover desabilitados) |
| Teste fechado desligado | "O teste fechado está desligado em Feature flags: hoje qualquer pessoa cria conta." |

O que o cliente vê no app: `v1-2-app-cliente-teste.md` §6.5.
