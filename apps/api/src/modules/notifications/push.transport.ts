import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../platform/config/env.js';
import { safeErrorMessage } from '../../platform/logging/mask.js';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
}
/** `invalidToken`: o provedor disse que o aparelho não existe mais (`DeviceNotRegistered`): o token é desligado. */
export interface PushResult {
  ok: boolean;
  invalidToken: boolean;
  /** Falha passageira em que o provedor com certeza NÃO aceitou a mensagem: pode tentar de novo sem risco de entregar duas vezes. */
  retryable?: boolean;
}

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
/** O Expo aceita até 100 mensagens por requisição. */
const CHUNK = 100;
export const RETRY_DELAY_MS = 500;
/** Erros de conexão em que a requisição não chegou a sair. Tempo esgotado NÃO entra: o Expo pode ter aceitado (nunca repetir às cegas). */
const NOT_SENT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);
const neverSent = (error: unknown): boolean => NOT_SENT_CODES.has((error as { cause?: { code?: string } }).cause?.code ?? '');

/**
 * Entrega de push. `log` (padrão) só guarda em memória e registra sem o corpo (dev, teste e ambiente sem credencial); `expo` envia
 * pelo Expo Push Service (FCM v1 e APNs ficam no EAS: credenciais do fundador). Falha do provedor nunca derruba o fluxo do pedido.
 */
@Injectable()
export class PushTransport {
  private readonly logger = new Logger(PushTransport.name);
  /** Só no modo `log`: o que seria enviado (teste e depuração). */
  readonly sent: PushMessage[] = [];

  constructor(private readonly config: ConfigService<Env, true>) {}

  get mode(): 'log' | 'expo' {
    return this.config.get('PUSH_PROVIDER', { infer: true });
  }

  async send(messages: PushMessage[]): Promise<PushResult[]> {
    if (messages.length === 0) return [];
    if (this.mode === 'log') {
      this.sent.push(...messages);
      if (this.sent.length > 500) this.sent.splice(0, this.sent.length - 500);
      this.logger.debug(`push (log): ${messages.length} mensagem(ns)`);
      return messages.map(() => ({ ok: true, invalidToken: false }));
    }
    const results = await this.sendAll(messages);
    // DEC-162: UMA nova tentativa, só das mensagens que o provedor com certeza não recebeu.
    const again = results.flatMap((r, i) => (r.retryable ? [i] : []));
    if (again.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      const second = await this.sendAll(again.map((i) => messages[i]!));
      again.forEach((index, i) => (results[index] = second[i]!));
    }
    return results.map(({ ok, invalidToken }) => ({ ok, invalidToken }));
  }

  private async sendAll(messages: PushMessage[]): Promise<PushResult[]> {
    const results: PushResult[] = [];
    for (let i = 0; i < messages.length; i += CHUNK) results.push(...(await this.sendChunk(messages.slice(i, i + CHUNK))));
    return results;
  }

  private async sendChunk(chunk: PushMessage[]): Promise<PushResult[]> {
    const token = this.config.get('EXPO_ACCESS_TOKEN', { infer: true });
    try {
      const res = await fetch(EXPO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(chunk.map((m) => ({ to: m.to, title: m.title, body: m.body, data: m.data, sound: 'default', priority: 'high', channelId: 'default' }))),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        this.logger.warn(`falha ao enviar push: Expo respondeu ${res.status}`);
        return chunk.map(() => ({ ok: false, invalidToken: false, retryable: res.status === 429 || res.status >= 500 }));
      }
      const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
      return chunk.map((_, index) => {
        const ticket = json.data?.[index];
        return { ok: ticket?.status === 'ok', invalidToken: ticket?.details?.error === 'DeviceNotRegistered', retryable: ticket?.details?.error === 'MessageRateExceeded' };
      });
    } catch (error) {
      this.logger.warn(`falha ao enviar push: ${safeErrorMessage(error)}`);
      return chunk.map(() => ({ ok: false, invalidToken: false, retryable: neverSent(error) }));
    }
  }
}
