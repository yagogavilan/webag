# ADR-021: modo direto (pedido sem pagamento no app) e comissão simulada

- **Status:** Aceita (2026-12-25; revisão do tech-lead em `../reviews/v1-2-leva-a-2026-12-25.md` e do security no threat model §21)
- **Data:** 2026-12-25
- **Autor:** backend-dev
- **Revisores:** tech-lead, security-engineer (pedido sem cobrança, antiabuso, dado pessoal)
- **Custo mensal:** R$ 0 (nenhum serviço novo)

## Contexto
O teste real fechado (DEC-147/148) roda sem provedor de pagamento e sem credencial. A regra "pagamento é sempre via Mercado Pago" tem exceção registrada (DEC-150). Ao plugar o pagamento, não pode haver migração, script nem app novo (WB-417 C8).

## Opções consideradas
| Opção | Prós | Contras | Custo |
|---|---|---|---|
| Provedor `fake` em produção aprovando sozinho | quase nada de código | grava venda, razão e repasse falsos; fere SEC-036 | baixo, inaceitável |
| Estado novo no pedido ("a pagar na entrega") | explícito | muda máquina de estados, app e painéis | alto |
| Atributo por pedido (`settlement`), sem estado novo | fluxo da loja e eventos reaproveitados; virada por configuração | consultas de dinheiro precisam filtrar o atributo | médio |

## Decisão
Atributo por pedido. Flag `pagamento_no_app` (ligada por padrão) E `PAYMENT_PROVIDER` diferente de `none` definem o modo; cada pedido grava `settlement` (`in_app`, `direct`) e `delivery_by` (`webag`, `store`) e não muda depois.

| Ponto | Regra |
|---|---|
| Criação | `awaiting_payment` -> `received` na mesma transação (estoque baixado, sacola vazia); sem PaymentProvider, sem `payment_attempts`, sem ledger |
| Comissão | Calculada e congelada como no pago (`orders.commission_cents`); devolução concluída soma em `commission_returned_cents`; relatórios separam simulada de real e nunca somam |
| Zerados | `application_fee`, taxa de serviço, cupons, frete grátis, compensação por atraso (constraint `orders_settlement_chk`) |
| Entrega | Da própria loja, com código do cliente; horário e pausa do motoboy da Webag não se aplicam |
| Visibilidade | Conta de recebimento só é exigida no modo com pagamento (`paymentReady`, fonte única) |
| Provedor `none` | Implementação que recusa tudo; escolha por `switch` exaustivo (`selectByPaymentProvider`), nunca "else fake"; `fake` segue recusado em produção |
| Antiabuso | E-mail confirmado; teto de abertos por conta, endereço e aparelho sob travas; teto de valor; bloqueio por não comparecimento |

## Consequências
- Positivas: virar para pagamento real é ligar a flag (com `PAYMENT_PROVIDER=mercadopago` e lojas conectadas); pedidos antigos continuam simulados; o app decide a tela por `Cart.paymentOptions`.
- Negativas / dívida: `paid_at` passa a significar "recebido" no modo direto (DT-117); `X-Device-Id` é forjável (aceito no teste fechado); toda consulta nova de dinheiro precisa considerar `settlement`.
- Rever se: houver cobrança "pagar na entrega" de verdade (hoje `direct` = teste, nada é cobrado) ou o motoboy da Webag entrar no modo direto (J8).
