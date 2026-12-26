import { sql, type SQL } from 'drizzle-orm';

/**
 * ADR-021 (B3): a única definição SQL de "a loja pode receber" usada por toda consulta de visibilidade. Com pagamento no app exige conta de
 * recebimento ativa; no modo direto não exige nada. `storeId` é a coluna da loja na consulta de quem chama.
 */
export function paymentReady(storeId: SQL, inApp: boolean): SQL {
  return inApp ? sql`exists (select 1 from payment_accounts pa where pa.store_id = ${storeId} and pa.status = 'active')` : sql`true`;
}
