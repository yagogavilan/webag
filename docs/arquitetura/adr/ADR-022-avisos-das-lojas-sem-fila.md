# ADR-022: avisos das lojas (limites por loja e envio de push sem fila externa)

- **Status:** Aceita (tech-lead, 2026-12-25; Security aprovou a leva B com ressalvas, DEC-164)
- **Data:** 2026-12-25
- **Autor:** backend-dev
- **Revisores:** tech-lead, security-engineer (dado pessoal, consentimento, push)
- **Custo mensal:** R$ 0 (nenhum serviço novo; Expo Push já escolhido no ADR-004)

## Contexto
Lojas publicam novidades e avisam quem ativou (WB-413 a 419). Limites por loja (dia, semana, mês) definidos pelo admin, teto por cliente, janela 9h-20h. Volume do teste: 10 lojas, 30 clientes (DEC-148). DEC-150 (4): sem BullMQ agora.

## Opções consideradas
| Opção | Prós | Contras |
|---|---|---|
| Fila BullMQ com worker | retry e escala prontos | processo e operação a mais para 30 destinatários |
| Envio na requisição, sem registro | simples | repete push em retry; não retoma depois de queda |
| **Registro por destinatário no Postgres + varredura** | idempotente, retomável, também serve ao teto por cliente | escala limitada por lotes e por uma trava global |

## Decisão
| Ponto | Regra |
|---|---|
| Limite | 1 envio = 1 unidade; contagem por `push_day` (calendário de São Paulo, semana de segunda a domingo) sob trava da linha de limite da loja |
| Envio | Na própria requisição (até 5 lotes de 100) e varredura a cada 30 s para agendados e interrompidos; posse por `lease_until` |
| No máximo uma vez | Destinatário marcado `sent` antes de chamar o provedor: queda no meio perde o lote, nunca repete |
| Teto por cliente | Calculado no lote, sob `pg_advisory_xact_lock` global do envio |
| Sem push | Loja desligada, limite zero, sem seguidor, sem aparelho ou só falha: vai para a página e não consome |
| Chamada externa | Sempre fora de transação (timeout de 8 s do transporte) |

## Consequências
- Positivas: repetição e queda não duplicam push; desligar ou desativar vale para o agendado.
- Negativas (dívida): sem retry de push que falhou; recibos do Expo não são conferidos; trava global serializa o envio. Rever ao passar de ~1.000 destinatários por aviso ou com mais de uma réplica ocupada com envio (mover para BullMQ com worker, custo estimado de 2 a 3 dias).

**Nota de 2026-12-25 (correção factual):** desde a DEC-162 o transporte repete uma vez o push que o Expo com certeza não recebeu (conexão recusada, 429, 5xx); tempo esgotado não repete. Continua sem retry posterior e sem conferir recibos. Envio dentro da requisição: DT-127.
