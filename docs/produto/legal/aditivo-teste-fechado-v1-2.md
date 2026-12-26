# Aditivo do teste fechado (v1.2): termos e privacidade

**RASCUNHO — revisão jurídica obrigatória antes de publicar.** Não é parecer. Não afirma conformidade com o CDC, o Decreto 7.962/2013, a LGPD ou o Marco Civil.

| Campo | Valor |
|---|---|
| Dono | product-owner; revisão: advogado do fundador |
| Data | 2026-12-26 |
| Vale para | teste fechado da v1.2 (~10 lojas, ~30 clientes convidados, iPhone e Android) |
| Base | DEC-148 a DEC-173; `../prd/v1-2-teste-real-app-cliente.md` (RN-T01 a T19); ADR-021; `../../deploy/guia-go-live-teste-v1-2.md` §0, §6, §7; `../../seguranca/threat-model-v1-1.md` §21 |
| Marcadores | `[REVISAR JURÍDICO Tn]` = dúvida do advogado (§8); `[DECIDIR: ...]` = escolha do fundador (§1); `[PREENCHER: ...]` = dado do fundador (lista abaixo). Nenhum dos três pode ir ao ar |

## Campos para preencher (lista única)

Fundador: responda P1 a P4 (§1) e preencha **só a coluna Valor**. Quem monta os 4 textos finais troca cada campo em todos os lugares, inclusive nos textos base.

**O repositório é público.** Se algum valor for pessoal (endereço de casa, celular pessoal), não grave aqui: preencha numa cópia sua e envie ao time. Prefira e-mail e WhatsApp criados só para o suporte.

| Campo no texto | O que escrever | Variável nos textos base | Valor |
|---|---|---|---|
| `[PREENCHER: nome de quem opera]` | Razão social ou, sem empresa, seu nome completo (P2) | COMPANY_NAME | |
| `[PREENCHER: CNPJ]` | CNPJ; sem CNPJ, escreva "não há" (ver §6) | COMPANY_CNPJ | |
| `[PREENCHER: endereço]` | Sede ou endereço para contato [REVISAR JURÍDICO T4] | COMPANY_ADDRESS | |
| `[PREENCHER: comarca]` | Comarca do foro (Termos do Lojista) | FORO_COMARCA | |
| `[PREENCHER: nome do encarregado]` | Quem responde pelos dados | DPO_NAME | |
| `[PREENCHER: e-mail do encarregado]` | E-mail que alguém lê | DPO_EMAIL | |
| `[PREENCHER: e-mail de suporte]` | E-mail que alguém lê | SUPPORT_EMAIL | |
| `[PREENCHER: WhatsApp de suporte]` | Com DDD, ex.: (11) 9XXXX-XXXX | SUPPORT_WHATSAPP | |
| `[PREENCHER: empresa de hospedagem]` | A contratada (guia §1) | HOSTING_PROVIDER | |
| `[PREENCHER: empresa de envio de e-mail]` | A contratada (guia §1) | EMAIL_PROVIDER | |
| `[PREENCHER: dias de aviso ao lojista]` | Sugestão: 15 `[HIPÓTESE]`, advogado confirma (J20) | AVISO_MUDANCA_DIAS | |

Use os mesmos valores no `.env` (guia §3). `MP_LEGAL_NAME` não entra: os trechos do Mercado Pago saem na versão do teste (§6).

## 0. Como publicar

- O sistema só tem 4 tipos de documento (`customer_terms`, `merchant_terms`, `privacy`, `exchange_policy`). O aditivo **não é um quinto documento**.
- Cada documento ganha uma **versão do teste**: bloco novo no topo (§2 a §5) **mais** as trocas do §6. Só pôr o bloco no topo deixaria o resto do texto prometendo PIX, cartão, motoboy Webag, estorno e cupom.
- Depois do teste, publicar nova versão sem o bloco, marcada "mudança relevante" (pede novo aceite).
- Os blocos usam só o que o `markdown-lite` mostra (títulos, parágrafos, listas, negrito, links).
- O admin **não preenche variáveis**: recusa (422) qualquer chave dupla que não seja `{{SITE_URL}}`, `{{VERSAO}}` ou `{{VIGENCIA}}`. Os textos base têm as outras e precisam sair com o valor escrito.
- O admin **recusa** (422 `LEGAL_PENDING_MARKER`, com marcador e linha) texto com `[PREENCHER`, `[DECIDIR`, `[REVISAR` ou "RASCUNHO — revisão jurídica" (commit `fe7d55c`). Mesmo assim, antes de publicar, procure por "a definir" (DEC-174).

## 1. Decisões que travam o texto (fundador e CEO)

| # | Decidir | Por que trava | Recomendação do PO |
|---|---|---|---|
| P1 | O cliente **paga a loja** por fora (A) ou **ninguém paga nada** (B)? | O pedido desta tarefa e a DEC-147 dizem A. A DEC-148 diz "ninguém recebe dinheiro" e o app diz "nada será cobrado". Os textos abaixo estão na opção **A**; o texto da opção B está no §2.1 | Decidir antes de convidar. Se for A, o app precisa dizer "nada é cobrado **no app**; você paga à loja" (hoje a frase pode enganar, CDC art. 30) |
| P2 | Quem opera o Webag no teste: empresa (CNPJ) ou você, pessoa física? | Sem isso a política publica "a definir" como responsável pelos dados | Nome completo e contato reais, mesmo sem CNPJ |
| P3 | O que acontece com os dados no fim do teste e em quantos dias? | O texto promete um prazo e **não existe rotina pronta** para cumprir | 90 dias (cobre reclamação de defeito em produto durável) e a rotina criada pelo time antes do fim |
| P4 | Abrir o teste com o rótulo "versão para revisão", sem o advogado? | O advogado pode demorar mais que o teste | Só com o risco registrado em `decisoes.md`; preferir revisar ao menos P1, T1, T2 e T3 |

## 2. Bloco do cliente (entra no topo dos Termos de Uso)

<!-- TESTE-CLIENTE-INICIO -->

## 0. Período de teste: leia primeiro

O Webag está em **teste fechado**. Se algo desta parte for diferente do resto destes Termos, vale o que está aqui. Nada aqui tira os direitos que a lei dá a você. [REVISAR JURÍDICO T12]

### É um teste

- Só entra quem foi convidado, com o **e-mail** do convite. Para pedir, confirme esse e-mail com o código que enviamos. Se trocar o e-mail da conta, o novo também precisa estar convidado.
- Cada convite vale para uma conta. Não passe o convite adiante.
- O app pode ter falhas, ficar fora do ar, mudar ou pedir que você instale uma versão nova.
- O teste pode mudar, parar por um tempo ou acabar. Se acabar, avisamos. Pedidos já feitos continuam sendo tratados.
- Podemos tirar o acesso de quem usar mal o app, avisando o motivo.

### Pagamento

- **O Webag não cobra nada de você.** O app não pede cartão, CPF, chave Pix nem comprovante.
- Você paga **direto à loja**, na entrega ou na retirada, do jeito que vocês combinarem (por exemplo, dinheiro ou Pix). [DECIDIR: P1]
- Onde o app diz "nada será cobrado", quer dizer que o app e o Webag não cobram. [DECIDIR: P1]
- A loja não pode cobrar mais do que o total que aparece no seu pedido.
- O dinheiro não passa pelo Webag. Não recebemos, não guardamos e não repassamos.
- O Webag nunca pede pagamento por mensagem. Se alguém pedir em nome do Webag, não pague e avise o suporte.

### Entrega, troca e devolução

- Quem entrega é a **própria loja**. Você também pode retirar na loja, se ela oferecer. Não há entregador do Webag no teste.
- A loja responde pelo produto, pela entrega, pela troca, pela devolução do dinheiro que recebeu e pela nota fiscal. [REVISAR JURÍDICO T1]
- O Webag cuida do app, atende você e ajuda a resolver problemas com a loja.
- Você mantém o direito de desistir em 7 dias depois de receber e os direitos sobre produto com defeito (30 ou 90 dias). Peça pelo app.
- No teste não há coleta em casa pelo app. Você leva o item à loja ou combina a devolução com a loja e o suporte. Desistência e defeito não têm custo para você. [REVISAR JURÍDICO T2]
- Desistiu ou o produto veio com defeito e você pagou à loja: ela devolve o dinheiro, inclusive a taxa de entrega quando for desistência. O app registra a devolução, mas não move dinheiro. [REVISAR JURÍDICO T2]
- A loja tem, hoje, 30 minutos para aceitar o pedido. Sem resposta, o pedido é cancelado.
- O horário de chegada é uma estimativa. Se passar do fim da faixa mais 15 minutos, você pode cancelar sem custo. No teste não há cupom por atraso.

### O que não tem no teste

- Pagamento no app, cupons, frete grátis, taxa de serviço e compensação por atraso.

### Limites de pedidos

Como o pedido não é pago no app, há limites para proteger as lojas. Valores de hoje:

- confirmar o e-mail antes de pedir;
- até 3 pedidos em andamento por vez (contando os da mesma conta, do mesmo endereço ou do mesmo aparelho);
- até 5 pedidos em 24 horas por conta, contando os cancelados e os recusados;
- até R$ 1.000 por pedido e, em loja nova no Webag, até R$ 500. Vale o menor. No começo do teste, todas as lojas são novas.

### Se ninguém receber ou você não retirar

- A loja só pode registrar "não havia ninguém para receber" depois que o pedido saiu para entrega e passou um tempo de espera (hoje, 10 minutos).
- Pedido para retirada e não retirado em 48 horas é cancelado e também conta como falta.
- Cancelar o pedido dentro das regras destes Termos não conta como falta.
- **Duas faltas em 30 dias na mesma loja** bloqueiam novos pedidos **só naquela loja**. Nas outras você continua pedindo.
- Você recebe um aviso quando a falta é registrada.
- Não foi isso? Abra o pedido e toque em **Pedir revisão**. Uma pessoa da equipe analisa e pode desfazer a falta e o bloqueio. Você também pode escrever para [PREENCHER: e-mail de suporte].

### Novidades das lojas e favoritos

- **Favoritar** uma loja só guarda ela na sua lista. A loja não vê quem favoritou e isso não liga aviso nenhum.
- **Receber novidades** é outra coisa: vem desligado e você liga loja por loja. Ao ligar, a loja vê seu **primeiro nome** e seu **bairro** na lista dela.
- Você desliga quando quiser, com um toque. Tirar dos favoritos não desliga as novidades.

<!-- TESTE-CLIENTE-FIM -->

### 2.1 Se P1 for B (ninguém paga nada)

Trocar a parte "Pagamento" por:

> - **Ninguém paga nada neste teste**, nem no app, nem para a loja. O app não pede cartão, CPF, chave Pix nem comprovante.
> - Se alguém pedir pagamento, não pague e avise o suporte.

Retirar também as frases de devolução de dinheiro (clientes e lojas), os itens de "pagar a loja" no bloco do lojista (§3) e no de privacidade. Nesse caso, os três textos precisam dizer o que acontece com a mercadoria entregue (brinde, devolução à loja ou pedido simulado sem produto). [REVISAR JURÍDICO T3]

## 3. Bloco do lojista (entra no topo dos Termos do Lojista)

<!-- TESTE-LOJISTA-INICIO -->

## 0. Período de teste: leia primeiro

Sua loja participa de um **teste fechado**, por convite. Se algo desta parte for diferente do resto destes Termos, vale o que está aqui. [REVISAR JURÍDICO T12]

### O teste

- O Webag pode mudar, pausar ou encerrar o teste. Você também pode sair quando quiser, depois de resolver os pedidos, trocas e devoluções em aberto.
- O app e o painel podem falhar ou ficar fora do ar. O Webag não promete volume de vendas.
- Só entram donos e funcionários convidados, cada um com o próprio **e-mail** convidado e confirmado.

### Dinheiro

- O Webag **não cobra nada** e **não recebe, não guarda e não repassa** dinheiro. Você não precisa de conta no Mercado Pago.
- O cliente paga **direto a você**, na entrega ou retirada. Não cobre mais que o total do pedido no app. [DECIDIR: P1]
- O recebimento, o troco, a devolução, os impostos e a nota fiscal são seus. [REVISAR JURÍDICO T1]

### Comissão simulada de 10%

- O painel calcula a comissão (hoje **10%** sobre os produtos, sem a taxa de entrega) e mostra o resultado como **"simulado, não cobrada"**. O percentual da sua loja é o que aparece no painel.
- A conta só vale para pedido entregue. Pedido em aberto, cancelado ou recusado fica zerado, e devolução concluída reduz a comissão simulada.
- **Você não deve nada ao Webag por isso**, agora ou depois. O valor não vira cobrança, dívida nem desconto, mesmo quando o pagamento for ligado. O painel separa as vendas do teste das vendas reais.
- Antes de qualquer cobrança de verdade, você recebe novos termos e só participa se aceitar. [REVISAR JURÍDICO T6]

### Pedidos e entrega

- Aceite ou recuse em até 30 minutos (valor de hoje). Recusa e cancelamento precisam de motivo.
- **Sua loja entrega** com a própria equipe, ou o cliente retira. Você responde por quem faz a entrega. [REVISAR JURÍDICO T14]
- A entrega é concluída com o código que o cliente informa. Pedido "saiu para entrega" há 24 horas, sem aviso de "não recebi", é dado como entregue.
- A taxa de entrega segue a tabela do Webag por distância, aparece no total como valor da loja e é recebida por você. [DECIDIR: P1]
- "Cliente ausente" só pode ser usado se alguém foi mesmo até o endereço e ninguém recebeu, e depois do tempo de espera (hoje, 10 minutos). Uso falso pode suspender a loja.
- A falta não conta como cancelamento da sua loja. O cliente é avisado, pode pedir revisão e a equipe do Webag pode desfazer. O Webag acompanha quantas faltas cada loja registra.

### Trocas e devoluções

- Desistência em 7 dias e defeito (30 ou 90 dias) são direitos do cliente e a loja não pode recusar o que a lei garante.
- No teste não há coleta pelo Webag. O cliente leva à loja; se não puder, você combina como buscar, sem custo para ele nos casos de desistência e defeito. Se ele pagou, você devolve o dinheiro. [REVISAR JURÍDICO T2]
- Responda aos pedidos de troca em até 24 horas no painel. Sem resposta, são aprovados.

### Dados dos clientes

- Você vê o **primeiro nome**, o **telefone** e os itens. Na entrega, também o **endereço**. Telefone e endereço somem quando o pedido termina.
- Use só para aquele pedido. Não copie, não monte lista, não mande promoção por WhatsApp ou rede social, não repasse.
- De quem ligou as novidades da sua loja, você vê **só primeiro nome e bairro**. Não dá para exportar, e você não pode tentar descobrir ou procurar essas pessoas.

### Novidades da loja

- O envio começa **desligado**. O Webag liga loja por loja e define o limite (hoje: 1 por dia, 2 por semana, 8 por mês).
- Envios entre 9h e 20h; fora disso, o aviso fica para as 9h. Texto de até 120 letras, uma imagem opcional, sem link e sem telefone. Fica na página da loja por 7 dias.
- **O que você anuncia é oferta e precisa ser cumprido.**
- O Webag pode remover um aviso ou desligar o envio, com motivo.

### Localização da loja

- O ponto da loja no mapa serve para calcular distância, taxa e área de entrega. O **endereço da loja aparece para os clientes**. Se a loja for na sua casa, o endereço da sua casa vai aparecer.
- Se uma loja já aprovada mudar muito o ponto (hoje, mais de 500 metros), o Webag é avisado e pode conferir.

<!-- TESTE-LOJISTA-FIM -->

## 4. Bloco de privacidade (entra no topo da Política)

As bases legais abaixo são **[HIPÓTESE jurídica]** até o advogado confirmar.

<!-- TESTE-PRIVACIDADE-INICIO -->

## 0. Seus dados no período de teste

O Webag está em teste fechado. Esta parte diz o que muda nos seus dados. Se for diferente do resto da política, vale o que está aqui. Os seus direitos continuam os mesmos (item 7). [REVISAR JURÍDICO T7]

No teste **não** pedimos cartão nem CPF no pagamento, não usamos Mercado Pago e não temos entregador do Webag.

### Seu convite

- **Dados:** seu e-mail e, se a equipe do Webag anotar, seu nome e celular, registrados antes de você criar a conta.
- **Para quê:** deixar entrar só quem foi convidado. Só o e-mail, depois de confirmado, libera o acesso; nome e celular são anotações da equipe.
- **Base legal:** legítimo interesse. [REVISAR JURÍDICO T8]
- Para instalar o app de teste, seu e-mail também vai para o Google (Google Play) ou para a Apple (TestFlight).

### Seu pedido e o que a loja vê

- **Dados:** primeiro nome, telefone, itens e, na entrega, o endereço.
- **Para quê:** a loja preparar, falar com você (também por WhatsApp) e entregar.
- **Base legal:** execução do contrato, a seu pedido.
- A loja vê telefone e endereço **só com o pedido em andamento**. Na retirada, ela também vê o telefone. Ela não vê seu e-mail.

### Limites, faltas e bloqueio

- **Dados:** quantidade de pedidos; enquanto o pedido está aberto, um código feito do CEP, do número e do aparelho; registro de falta e seu pedido de revisão, com o texto que você escrever.
- **Para quê:** evitar pedido falso e prejuízo às lojas.
- **Base legal:** legítimo interesse. [REVISAR JURÍDICO T7]
- O bloqueio é automático: duas faltas em 30 dias na mesma loja. Você pode pedir que uma pessoa revise, no próprio pedido ou pelo e-mail [PREENCHER: e-mail do encarregado] (LGPD, art. 20).

### Novidades das lojas

- **Dados:** quais lojas você ligou, quando ligou e desligou, quais avisos recebeu e o identificador de notificação do celular.
- **Para quê:** mandar os avisos das lojas que você escolheu.
- **Base legal:** seu consentimento, separado, desligado até você ligar.
- **Por quanto tempo:** o registro de quais avisos você recebeu é apagado depois de 30 dias.
- A loja vê **só seu primeiro nome e bairro** na lista de quem ligou. Se você fizer um pedido nela, ela vê também os dados daquele pedido.
- **Como desligar:** na página da loja ou em "Lojas que eu sigo", com um toque. Você sai da lista da loja e não recebe mais. Também dá para bloquear os avisos nos ajustes do celular (isso bloqueia todos os avisos, inclusive os do pedido).
- No celular, você recebe no máximo 3 avisos de lojas por dia e 10 por semana, entre 9h e 20h.
- O aviso chega pelos serviços Expo, Google ou Apple.

### Favoritos

- **Dados:** as lojas que você marcou. **Para quê:** achar rápido. **Base legal:** legítimo interesse. As lojas não veem. Desmarque quando quiser.

### Localização

- Permitir a localização é opcional. O app usa a posição **aproximada**, só quando está aberto, para mostrar lojas perto. Não guardamos o seu caminho. [REVISAR JURÍDICO T13]
- Quando você salva um endereço, guardamos também o **ponto dele no mapa**, para calcular a entrega. Base legal: execução do contrato.
- **Lojas:** guardamos o ponto da loja, marcado pelo dono no local ou informado pelo Webag. O endereço da loja aparece para os clientes.

### Lojas: comissão simulada

- Para donos de loja: calculamos, a partir dos pedidos, uma comissão simulada que não é cobrada. Base legal: execução do contrato.

### Quando o teste acabar

- Você pode excluir a conta a qualquer momento, pelo app ou pelo site, depois de concluir pedidos em andamento.
- Em até **90 dias** depois do fim do teste, apagamos ou deixamos sem identificação os dados de convite, conta, endereço, pedidos, faltas, favoritos e avisos. [DECIDIR: P3] [REVISAR JURÍDICO T10]
- Se o Webag abrir de verdade, perguntamos antes se você quer manter a conta. Sem a sua resposta, ela é apagada. [DECIDIR: P3]
- Ficam, pelo tempo que a lei exige: registros de acesso (6 meses), prova de aceite dos termos (5 anos) e o que for preciso para uma reclamação ou processo. Cópias de segurança somem em até 30 dias.

<!-- TESTE-PRIVACIDADE-FIM -->

## 5. Bloco de trocas (entra no topo da Política de Trocas e Reembolsos)

<!-- TESTE-TROCAS-INICIO -->

## 0. Trocas no período de teste

- O Webag não cobra nem devolve dinheiro. Quem recebeu o pagamento foi a loja, e é ela que devolve. [DECIDIR: P1]
- Peça pelo app, em Meus pedidos. Desistência (7 dias) e defeito (30 ou 90 dias) continuam valendo.
- Não há coleta em casa pelo app. Leve o item à loja ou combine com a loja e o suporte, sem custo para você nos casos de desistência e defeito. [REVISAR JURÍDICO T2]
- Não há taxa de troca no teste. O app não cobra diferença de preço: se a peça nova tiver outro valor, combine com a loja antes de trocar. [DECIDIR: P1]
- O app registra o pedido e a situação da devolução, mas não move dinheiro. Problema? [PREENCHER: e-mail de suporte] ou WhatsApp [PREENCHER: WhatsApp de suporte].

<!-- TESTE-TROCAS-FIM -->

## 6. Alterações nos textos atuais (versão do teste)

Legenda: **SAI** = retirar só na versão do teste (volta depois); **ENTRA** = novo texto no lugar. "Ver bloco" = já coberto pelo §2, §3, §4 ou §5.

**Se P2 = pessoa física:** nos três textos que identificam o operador (Termos do Cliente §1, Termos do Lojista §1, Política §1), a frase com "CNPJ" e "sede" vira: "O Webag é operado neste teste por [PREENCHER: nome de quem opera], pessoa física, com endereço para contato em [PREENCHER: endereço]." [REVISAR JURÍDICO T4]

### 6.1 `termos-de-uso-cliente.md`

| § | SAI | ENTRA |
|---|---|---|
| 1 | Itens "cobra o pagamento", "faz a entrega, por entregadores parceiros" e "cuida das trocas, dos estornos" | "não cobra nada de você no teste;" / "mostra se a loja entrega ou se é para retirar;" / "atende você e ajuda nas trocas." |
| 3 | "Antes da confirmação, você pode fazer um primeiro pedido [...] até confirmar." | "No teste, só cria conta quem usa o e-mail convidado, e é preciso confirmá-lo antes de pedir." |
| 4 | "confere o resumo e paga"; "Você nunca é cobrado por valor diferente"; "10 minutos [...] estorno total"; "estorno do valor do item"; "estorno total" | "confere o resumo e confirma o pedido"; "Preços, estoque e horário são conferidos de novo ao confirmar"; "A loja tem 30 minutos para aceitar; sem resposta, o pedido é cancelado"; "Item que acabar é marcado pela loja e você não paga por ele" |
| 5 | Preço "já inclui o que a loja repassa"; taxa de entrega "cobrada pelo Webag"; entrega grátis; taxa de serviço; fórmula do total | "O preço é definido pela loja. A taxa de entrega é um valor da loja e aparece antes de confirmar. O total é: produtos mais taxa de entrega." |
| 6 | **Seção inteira** | "Pagamento: ver o item 0." |
| 7 | "Entrega Webag [...] entregador parceiro"; "O Webag assume essa faixa como compromisso"; item de nova tentativa paga e estorno | "Quem entrega é a loja"; "A faixa é uma estimativa" [REVISAR JURÍDICO T11]; "Faltas: ver o item 0". Trocar "entregador" por "pessoa da loja" no código de entrega |
| 8 | "incluindo a taxa de entrega", "estorno total", item do cupom de entrega grátis e parágrafo "Não há compensação quando" | "Passada a faixa mais 15 minutos, você pode cancelar sem custo." Manter o pedido de cancelamento em rota (resposta em 10 minutos) |
| 9 | Todas as menções a "pagamento" e "estorno" | "Até a loja começar a separar, você cancela no app. Depois, pede o cancelamento; a loja responde em 10 minutos, ou o suporte analisa. Depois de recebido, vale o item 10." |
| 10 | "recebe de volta todos os valores pagos [...] coleta do item é por conta do Webag" | Ver bloco (devolução pela loja, sem custo) |
| 11 | "A coleta é gratuita"; "reembolso" feito pelo Webag | "Peça pelo app. A devolução não tem custo para você. A loja troca, conserta ou devolve o dinheiro, conforme a lei." |
| 12 | Taxa de coleta e reentrega | "No teste, a troca de tamanho ou cor é feita levando o item à loja, sem taxa." |
| 13 | **Seção inteira** | "Devolução de dinheiro: é feita pela loja que recebeu o pagamento. Ver o item 0." |
| 14 | **Seção inteira** | "Não há cupons no teste." |
| 17 | "a cobrança por meio do Mercado Pago, a entrega"; "Mercado Pago, emissor do cartão" | "O Webag responde pelo funcionamento do app e pelo atendimento, sem afastar o que a lei garante." |
| 18 | "a loja e o entregador" | "a loja" |
| 21 | "pedidos já pagos" | "pedidos já feitos" |
| 2, 15, 16, 19, 20, 22, 23 | nada | Em 15, somar: "Você pode denunciar um aviso de loja." |

Em 7, manter a retirada em 48 horas, o "Não recebi" e a baixa automática em 24 horas.

### 6.2 `termos-do-lojista.md`

| § | SAI | ENTRA |
|---|---|---|
| 1 | "recebe o pedido e o pagamento, faz a entrega" | "mostra a loja e registra o pedido; você entrega ou o cliente retira" |
| 2 | "Cada loja liga a uma conta do Mercado Pago"; "e a conta do Mercado Pago conectada"; guarda de documentos "por 5 anos depois, por obrigação fiscal" | "Documentos do teste são apagados em até 90 dias depois do fim" [DECIDIR: P3] [REVISAR JURÍDICO T10]. Manter o limite de loja nova (R$ 500) |
| 3 | **Seção inteira** | nada |
| 4 | **Seção inteira** (inclui o exemplo com 15% e a tarifa do Mercado Pago) | "Comissão simulada e preço: ver o item 0." |
| 5 | "10 minutos", "lembrete aos 5 minutos", "estorno total", "reembolsado do item" | "30 minutos"; "sem resposta, o pedido é cancelado"; "item indisponível sai do pedido" (o momento do lembrete no teste não foi conferido: não citar) |
| 6 | **Seção inteira** (motoboy Webag) | Ver bloco ("Pedidos e entrega") |
| 7.1, 7.2 | Coleta organizada pelo Webag; reembolso pelo Webag; taxa de coleta; diferença cobrada pelo Webag; reposição reservada só após coleta | Ver bloco. Mantêm-se os prazos, o direito de recusar troca voluntária com motivo e a aprovação em 24 horas |
| 7.3 | **Seção inteira** (split, chargeback, teto de R$ 300, cobrança) | nada |
| 8 | **Seção inteira** | "O painel mostra cada pedido com o valor, a comissão simulada e o resultado simulado. Não há repasse." |
| 9 | "Você vê o nome do cliente"; "telefone e o endereço de entrega" | "primeiro nome"; "telefone (na entrega e na retirada) e endereço (na entrega)" |
| 12 | "Mercado Pago" na lista de terceiros | sem a menção |
| 13 | "ausência de entrega depois de receber o pagamento; saldo insuficiente [...]"; "o Webag pode estornar [...] item 7.3" | "não entregar pedido aceito; marcar falta falsa; uso indevido dos avisos"; "o Webag pode cancelar pedidos pendentes" |
| 10, 11, 14 a 17 | nada | Em 14, somar: "Antes de cobrar comissão, há nova versão e novo aceite." |

### 6.3 `politica-de-privacidade.md`

| § | SAI | ENTRA |
|---|---|---|
| 1 | "O pagamento é feito no Mercado Pago"; "e o entregador que leva o pedido" | "No teste não há pagamento no app"; "A loja recebe só o necessário para entregar" |
| 3.1 | Item do CPF | nada (o CPF de dono de loja segue no 3.4) |
| 3.2 | "forma de pagamento" como cartão ou PIX; "Cupons pessoais"; "a Webag não a guarda nos seus servidores" | Ver bloco (localização e faltas) |
| 3.3 | Item do Mercado Pago | nada |
| 3.4 | "Conta de recebimento" | "Ponto da loja no mapa e endereço, que aparece aos clientes" |
| 4 | "pagar", "estornar"; antifraude de cupom e CPF; "Promoções e novidades" só como marketing do Webag | Bases do bloco (limites, faltas, novidades das lojas, convite) |
| 5.1 | "Na retirada, a loja vê só o seu nome e o código de retirada"; "A loja vê o seu nome" | "A loja vê seu primeiro nome, telefone e itens; na entrega, o endereço. Só com o pedido em andamento." Somar a lista de quem ligou novidades (primeiro nome e bairro) |
| 5.2, 5.3 | **Seções inteiras** (entregador por WhatsApp; Mercado Pago) | nada |
| 5.4 | Monitoramento de erros, se não for ligado | "Google Play e Apple TestFlight (distribuição do app de teste)" |
| 6 | Código do CPF; contato na corrida; tokens do Mercado Pago; "Pedidos [...] 5 anos, para cumprir obrigações fiscais"; documentos de loja por 5 anos | Prazo do fim do teste (bloco) [REVISAR JURÍDICO T10] |
| 8 | "cupons pessoais"; "pedidos e pagamentos por 5 anos" | "pedidos sem identificação, pelo prazo do item 0" [REVISAR JURÍDICO T10] |
| 13 | Exemplo do cupom de primeira compra | "Bloqueio por faltas e limites de pedidos: ver o item 0." |

### 6.4 `politica-de-trocas-e-reembolsos.md`

| § | SAI | ENTRA |
|---|---|---|
| 1, 3, 4, 6 | "não paga a coleta" como coleta do Webag; "o Webag busca"; agendamento e reagendamento | Levar à loja ou combinar, sem custo na desistência e no defeito |
| 3, 7 | Meta de estorno em 3 dias úteis; prazos de PIX e cartão | "A loja devolve o dinheiro que recebeu." [REVISAR JURÍDICO T2] |
| 5 | Taxa de troca, pagamento em 48 horas, diferença cobrada pelo Webag | "Sem taxa; diferença combinada com a loja." |
| 9 | "estorno" | "o pedido é cancelado; o app não cobrou nada" |
| 2 | A frase sobre a coleta que atrasa por causa do Webag ou do cliente (cita entregador) | nada |
| 8, 10, 11 | nada | |

## 7. O que precisa estar pronto para o texto ser verdade

| # | Item | Dono |
|---|---|---|
| 1 | Admin: aceite em 30 min, compensação `nenhuma`, comissão 10, sem cupons (guia §6.2); envio de avisos desligado até a loja ser liberada | Fundador |
| 2 | Se P1 = A: trocar "nada será cobrado" no app e no painel (`checkout.testNotice`, `testTitle`, `testFooter`, `direct.totalNotice`, `direct.payment`, `paymentPickup`; descrição do financeiro e da entrega no web) | mobile-dev |
| 3 | Rotina de apagar ou anonimizar no fim do teste (não existe) e forma de perguntar quem quer manter a conta | backend-dev, após P3 |
| 4 | A tela de exclusão fala em guardar pedidos "por obrigação legal" por X anos; no teste isso não bate com o §4 | PO e mobile-dev, após T10 |
| 5 | Confirmar que os logs do servidor não guardam a posição (`lat`, `lng`) junto da conta; senão ajustar "Não guardamos o seu caminho" | security-engineer |
| 6 | Conferir no app, em aparelho: aviso de falta, "Pedir revisão", desligar novidades, devolução sem coleta | qa-engineer |
| 7 | Os valores do texto são parâmetros do admin (comissão 10%, aceite 30 min, espera 10 min, 3 abertos, 5 em 24 h, R$ 1.000, R$ 500, 2 faltas, avisos 1/2/8 por loja e 3/10 por cliente, registro de avisos 30 dias, ponto da loja 500 m). Mudou o parâmetro, muda o texto | Fundador avisa o PO |

## 8. Perguntas ao advogado

Numeração T (teste), para não colidir com as listas J já existentes. J7, J8, J10, J11, J17 e J18 continuam abertas e valem também no teste.

| # | Pergunta |
|---|---|
| T1 | Com entrega de mercadoria de verdade e pagamento direto à loja, há relação de consumo plena? A Webag responde em conjunto (CDC arts. 7º e 25) mesmo sem cobrar? A frase "a loja responde" é válida? |
| T2 | Sem coleta pelo app, "leve à loja ou combine, sem custo" atende os arts. 18 e 49? Quem devolve o dinheiro e em que prazo, se a Webag não o recebeu? |
| T3 | Mercadoria perdida, estragada ou não paga: precisa de acordo escrito com as lojas? Na opção B, a entrega sem pagamento é doação, amostra ou outra coisa, e como fica a nota fiscal? |
| T4 | Pode operar o teste como pessoa física, sem CNPJ? O que identificar (Decreto 7.962/2013 art. 2º; LGPD art. 9º)? |
| T5 | O aceite por clique basta para as lojas, ou convém termo assinado? |
| T6 | A comissão simulada cria alguma obrigação, expectativa ou efeito fiscal? A cláusula "não deve nada" é suficiente? |
| T7 | Legítimo interesse serve para limites, registro de falta e bloqueio? Precisa de teste de balanceamento escrito? A revisão humana atende o art. 20? Há prazo de resposta a prometer? |
| T8 | A equipe pode registrar o e-mail do convidado (e, como anotação, nome e celular) antes de ele aceitar? Com que base, como avisar, e a anotação deve ser dispensada (minimização)? |
| T9 | Em cidade pequena, primeiro nome e bairro identificam a pessoa: o opt-in atual basta? |
| T10 | No fim do teste, o que se apaga, o que se guarda e por quanto tempo (pedidos, documentos das lojas com CPF, aceite, registros)? Existe obrigação fiscal da Webag sobre pedidos não cobrados? |
| T11 | Faixa de horário descrita como estimativa, sem compensação, é aceitável (CDC arts. 30 e 35)? |
| T12 | A regra "vale o que está no item 0" é válida, ou é melhor reescrever cada seção? |
| T13 | Precisa dizer mais sobre localização e transferência internacional (Expo, Google, Apple), LGPD art. 33? |
| T14 | Entregador da própria loja: há algum risco para a Webag (trabalhista ou de consumo) a tratar no texto? |
| T15 | O teste pode começar com os textos marcados "versão para revisão"? Qual o mínimo que precisa estar aprovado antes? |
