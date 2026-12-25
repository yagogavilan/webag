import { ApiError, isServerFailure } from './errors';

export const AUDIT_FAILURE = 'Não foi possível registrar na auditoria. Por segurança, nada foi alterado.';

/**
 * Mensagem de erro de uma ação de escrita. Falha do servidor vira o texto de "falha fechada" (WB-123 C4): a auditoria
 * é gravada na mesma transação, então um 5xx significa que NADA mudou.
 */
export function saveErrorMessage(error: unknown, fallback = 'Não foi possível salvar. O que você digitou continua aqui.'): string {
  if (error instanceof ApiError) {
    if (error.isNetwork) return 'Conecte-se para salvar. O que você digitou continua aqui.';
    if (isServerFailure(error)) return AUDIT_FAILURE;
    if (error.status === 403) return 'Você não tem permissão para esta ação.';
    if (error.status === 429) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
    if (error.status === 401) return 'Sua sessão terminou. Entre de novo para continuar.';
  }
  return fallback;
}

/**
 * 429 de envio de código (`auth/email/correct` e `auth/email/resend`): 60 s entre envios e 5 por hora. O `code` é o mesmo,
 * quem separa os dois é o `Retry-After`. A recusa 403 `NOT_INVITED` também gasta o intervalo de 60 s (DEC-167).
 */
export function codeLimitMessage(retryAfterSeconds: number | null, prefix = 'Muitas tentativas.'): string {
  if (!retryAfterSeconds || retryAfterSeconds <= 60) return 'Aguarde 1 minuto e tente de novo.';
  if (retryAfterSeconds <= 3600) return `${prefix} Tente de novo em ${Math.ceil(retryAfterSeconds / 60)} minutos.`;
  return `${prefix} Tente de novo mais tarde.`;
}
