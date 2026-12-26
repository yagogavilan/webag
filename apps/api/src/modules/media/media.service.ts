import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import type { Principal } from '../../platform/auth/decorators.js';
import { adminHasPermission, memberHasStorePermission, type StorePermissionName } from '../../platform/auth/permissions.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { OBJECT_STORAGE, PRIVATE_URL_TTL_SECONDS, type ObjectStorage } from '../../platform/storage/object-storage.js';
import { ParametersService } from '../admin/index.js';
import { PrincipalService } from '../identity/index.js';
import { ImageRejected, inspectImage, ratioWithin, renderVariant, renderVariants, VARIANT_WIDTHS } from './image.processor.js';
import { mediaAssets, type MediaPurpose } from './db/schema.js';
import { detectType, isImage, type DetectedType } from './sniff.js';

export type MediaAsset = typeof mediaAssets.$inferSelect;

const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
const UPLOAD_WINDOW_SECONDS = 900;
/** Lado maior do original recodificado da foto de produto (RN-Q3: 1.600 px). */
const ORIGINAL_MAX_WIDTH = 1600;
/** PRD de trocas: foto de até 5 MB. */
const EXCHANGE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** RN-T15: imagem da novidade da loja até 5 MB. */
const NOTICE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/**
 * SEC-246 / DT-128: teto de `complete` em processamento ou esperando vaga no sharp. Cada um segura o arquivo inteiro na memória, então a admissão é ANTES de
 * baixar (pior caso: 8 x `upload_max_mb`). O teto por conta impede que uma só ocupe tudo. Por processo, como o semáforo do sharp.
 */
export const MAX_COMPLETES_IN_FLIGHT = 8;
export const MAX_COMPLETES_PER_USER = 4;
/** Validade da reserva do asset no banco: só importa se o processo morrer no meio (depois disso outro `complete` retoma). */
const PROCESSING_LEASE_MS = 180_000;
const BUSY_RETRY_AFTER_SECONDS = 5;
/** DT-130: o aviso de ocupação é agregado, uma linha por motivo e janela, com a contagem (como `http.db_saturated`). */
const BUSY_LOG_WINDOW_MS = 10_000;
type BusyReason = 'process_limit' | 'user_limit' | 'asset_reserved';

/** 503 sem tocar no asset nem no objeto: repetir o mesmo `complete` conclui o envio. */
const busyError = () =>
  new AppError(503, 'SERVICE_UNAVAILABLE', 'Muitas imagens sendo processadas', {
    detail: 'O arquivo foi recebido. Tente de novo em instantes.',
    retryAfterSeconds: BUSY_RETRY_AFTER_SECONDS,
  });

const PURPOSE_MAX_BYTES: Partial<Record<MediaPurpose, number>> = { exchange_photo: EXCHANGE_PHOTO_MAX_BYTES, store_notice: NOTICE_IMAGE_MAX_BYTES };

/** Quem pode enviar o quê: a permissão da loja que a finalidade exige (RN-13). */
const PURPOSE_PERMISSION: Record<Exclude<MediaPurpose, 'banner' | 'exchange_photo'>, StorePermissionName> = {
  store_logo: 'settings',
  store_cover: 'settings',
  store_document: 'settings',
  product_image: 'catalog',
  // v1.2 (WB-414): imagem da novidade; só o dono (`settings` é exclusiva dele).
  store_notice: 'settings',
};

const PUBLIC_PURPOSES: readonly MediaPurpose[] = ['store_logo', 'store_cover', 'product_image', 'banner', 'store_notice'];

export class UploadRejectedError extends AppError {
  constructor(reason: string) {
    super(422, 'UPLOAD_REJECTED', 'Arquivo recusado', { detail: reason });
  }
}

/**
 * Upload em 2 passos (ADR-005, SEC-050): `create` devolve um POST pré-assinado com tamanho e tipo fixos e a chave
 * gerada pelo servidor; `complete` confere dono, tamanho e magic bytes, mede a imagem (<= 40 MP), recusa SVG/HTML/GIF
 * animado e gera as variantes WebP sem EXIF no bucket público. Documento fica só no privado.
 */
@Injectable()
export class MediaService {
  /** `complete` em andamento neste processo, por asset: a repetição espera o mesmo resultado em vez de processar de novo (BUG-067). */
  private readonly completing = new Map<string, { userId: string; result: Promise<MediaAsset> }>();
  private readonly logger = new Logger('Media');
  private readonly busyLog = new Map<BusyReason, { pending: number; loggedAt: number }>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    @Inject(OBJECT_STORAGE) readonly storage: ObjectStorage,
    private readonly params: ParametersService,
    private readonly principals: PrincipalService,
  ) {}

  async maxBytes(): Promise<number> {
    return (await this.params.getNumber('upload_max_mb')) * 1024 * 1024;
  }

  async create(principal: Principal, input: { purpose: MediaPurpose; contentType: string; sizeBytes: number; storeId?: string | undefined }) {
    let owner: string | null = null;
    if (input.purpose === 'exchange_photo') {
      // Foto de troca (WB-170): do CLIENTE, sem loja, privada. Quem lê é o dono, a loja do pedido e o admin (URL assinada curta).
      if (input.storeId !== undefined) throw errors.validation([{ field: 'storeId', message: 'Foto de troca não pertence a uma loja.' }]);
    } else if (input.purpose === 'banner') {
      // Banner da home (WB-115): sem loja; só admin com a permissão e o segundo fator concluído.
      if (input.storeId !== undefined) throw errors.validation([{ field: 'storeId', message: 'Banner não pertence a uma loja.' }]);
      if (!principal.adminProfile || !principal.mfaVerified || !adminHasPermission(principal.adminProfile, 'banners:write')) throw errors.forbidden();
    } else {
      if (input.storeId === undefined) throw errors.validation([{ field: 'storeId', message: 'Informe a loja.' }]);
      owner = input.storeId;
      const member = await this.principals.storeMembership(principal.userId, owner);
      // 404 também para quem não é membro (SEC-020): não revela que a loja existe.
      if (!member) throw errors.notFound();
      if (!memberHasStorePermission(member, PURPOSE_PERMISSION[input.purpose])) throw errors.forbidden();
    }

    const allowed = input.purpose === 'store_document' ? [...IMAGE_TYPES, 'application/pdf'] : IMAGE_TYPES;
    if (!allowed.includes(input.contentType)) throw new UploadRejectedError('Formato não aceito. Envie JPG, PNG ou WebP' + (input.purpose === 'store_document' ? ' ou PDF.' : '.'));
    const max = Math.min(await this.maxBytes(), PURPOSE_MAX_BYTES[input.purpose] ?? Number.MAX_SAFE_INTEGER);
    if (input.sizeBytes < 1 || input.sizeBytes > max) throw new UploadRejectedError(`O arquivo passa do limite de ${max / 1024 / 1024} MB.`);

    const id = randomUUID();
    const objectKey = `uploads/${owner ?? (input.purpose === 'exchange_photo' ? 'exchange' : 'banners')}/${id}`;
    const post = await this.storage.presignedPost('private', objectKey, { contentType: input.contentType, maxBytes: max, expiresSeconds: UPLOAD_WINDOW_SECONDS });
    await this.db.insert(mediaAssets).values({
      id,
      ownerUserId: principal.userId,
      storeId: owner,
      purpose: input.purpose,
      objectKey,
      declaredContentType: input.contentType,
      declaredSizeBytes: input.sizeBytes,
      expiresAt: post.expiresAt,
    });
    return { id, upload: { url: post.url, fields: post.fields, expiresAt: post.expiresAt } };
  }

  /** Dono do upload, e só ele; qualquer outro recebe 404 (SEC-050, O2-DOC-05). */
  private async ownedAsset(principal: Principal, id: string): Promise<MediaAsset> {
    const [asset] = await this.db.select().from(mediaAssets).where(and(eq(mediaAssets.id, id), eq(mediaAssets.ownerUserId, principal.userId)));
    if (!asset) throw errors.notFound();
    return asset;
  }

  async get(principal: Principal, id: string): Promise<MediaAsset> {
    return this.ownedAsset(principal, id);
  }

  async complete(principal: Principal, id: string): Promise<MediaAsset> {
    const asset = await this.ownedAsset(principal, id);
    if (asset.status !== 'pending') return asset; // idempotente: repetir devolve o resultado já registrado

    // Sem `await` entre a consulta ao mapa e o `set`: a checagem e a entrada são atômicas no processo.
    const running = this.completing.get(id);
    if (running) return running.result;
    const mine = [...this.completing.values()].filter((entry) => entry.userId === principal.userId).length;
    if (this.completing.size >= MAX_COMPLETES_IN_FLIGHT) throw this.busy('process_limit', principal.userId);
    if (mine >= MAX_COMPLETES_PER_USER) throw this.busy('user_limit', principal.userId);
    const result = this.reserveAndProcess(asset).finally(() => this.completing.delete(id));
    this.completing.set(id, { userId: principal.userId, result });
    return result;
  }

  /**
   * Reserva o asset no banco ANTES de ler o objeto (vale entre processos; o status público continua `pending`). Quem não reserva recebe o resultado final, se já houver,
   * ou 503. `ready` e `reject` só gravam se a reserva ainda for desta chamada.
   */
  private async reserveAndProcess(asset: MediaAsset): Promise<MediaAsset> {
    const lease = new Date(Date.now() + PROCESSING_LEASE_MS);
    const [claimed] = await this.db
      .update(mediaAssets)
      .set({ processingUntil: lease })
      .where(and(eq(mediaAssets.id, asset.id), eq(mediaAssets.status, 'pending'), or(isNull(mediaAssets.processingUntil), lt(mediaAssets.processingUntil, new Date()))))
      .returning();
    if (!claimed) {
      const current = await this.current(asset.id);
      if (current.status !== 'pending') return current;
      throw this.busy('asset_reserved', asset.ownerUserId);
    }
    try {
      return await this.process(claimed, lease);
    } catch (error) {
      // Falha passageira (arquivo ainda não chegou, storage, banco): solta a reserva para a repetição não esperar o prazo. Recusado já não está `pending`.
      await this.db.update(mediaAssets).set({ processingUntil: null }).where(this.reserved(asset.id, lease)).catch(() => undefined);
      throw error;
    }
  }

  /** Registra a ocupação (só motivo, contagens e id interno de quem pediu) e devolve o 503. */
  private busy(reason: BusyReason, userId: string): AppError {
    const window = this.busyLog.get(reason) ?? { pending: 0, loggedAt: 0 };
    this.busyLog.set(reason, window);
    window.pending += 1;
    const now = Date.now();
    if (now - window.loggedAt >= BUSY_LOG_WINDOW_MS) {
      this.logger.warn({ event: 'media.complete_busy', reason, userId, inFlight: this.completing.size, count: window.pending, windowMs: BUSY_LOG_WINDOW_MS }, 'complete recusado por ocupação: 503');
      window.pending = 0;
      window.loggedAt = now;
    }
    return busyError();
  }

  private reserved(id: string, lease: Date) {
    return and(eq(mediaAssets.id, id), eq(mediaAssets.status, 'pending'), eq(mediaAssets.processingUntil, lease));
  }

  private async current(id: string): Promise<MediaAsset> {
    const [row] = await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, id));
    if (!row) throw errors.notFound();
    return row;
  }

  private async process(asset: MediaAsset, lease: Date): Promise<MediaAsset> {
    if (asset.expiresAt.getTime() < Date.now()) return this.reject(asset, lease, 'O envio demorou demais. Envie de novo.');

    const max = Math.min(await this.maxBytes(), PURPOSE_MAX_BYTES[asset.purpose] ?? Number.MAX_SAFE_INTEGER);
    const body = await this.storage.getObject('private', asset.objectKey, { maxBytes: max });
    if (!body) throw errors.conflict('UPLOAD_NOT_RECEIVED', 'Arquivo ainda não recebido', 'Envie o arquivo antes de concluir.');
    if (body.length > max) return this.reject(asset, lease, `O arquivo passa do limite de ${max / 1024 / 1024} MB.`);

    const detected = detectType(body);
    if (!detected) return this.reject(asset, lease, 'Formato não reconhecido. Envie JPG, PNG, WebP ou PDF.');
    if (detected !== asset.declaredContentType) return this.reject(asset, lease, 'O conteúdo do arquivo não corresponde ao tipo informado.');
    if (detected === 'application/pdf' && asset.purpose !== 'store_document') return this.reject(asset, lease, 'PDF só vale para documentos.');

    if (!isImage(detected)) return this.ready(asset, lease, detected, body.length, null, null);

    try {
      const info = await inspectImage(body);
      if (asset.purpose === 'store_logo' && !ratioWithin(info, 1, 0.02)) throw new ImageRejected('A logo precisa ser quadrada (1:1).');
      if (asset.purpose === 'store_cover' && !ratioWithin(info, 16 / 9, 0.03)) throw new ImageRejected('A capa precisa ter proporção 16:9.');
      if (asset.purpose === 'banner' && !ratioWithin(info, 2, 0.03)) throw new ImageRejected('O banner precisa ter proporção 2:1.');
      if (asset.purpose === 'exchange_photo') {
        // LGPD: foto de troca fica PRIVADA e sai re-codificada (WebP, sem EXIF/GPS); o original é substituído.
        const clean = await renderVariant(body, 1600);
        await this.storage.putObject('private', asset.objectKey, clean, 'image/webp');
        return this.ready(asset, lease, 'image/webp', clean.length, info, null);
      }
      // SEC-195 (C-CAD-02, ADR-018 D5): a foto de PRODUTO vem de câmera de celular (EXIF com GPS). O ORIGINAL guardado (bucket privado) também é substituído pela versão
      // recodificada em WebP sem metadados, como na foto de troca, e as variantes saem DELA (uma decodificação só). Nenhum objeto do storage mantém a tag.
      let source = body;
      let contentType: DetectedType = detected;
      let storedBytes = body.length;
      // A novidade da loja também vem da câmera do celular: o original guardado é substituído pela versão sem metadados.
      const sanitizeOriginal = asset.purpose === 'product_image' || asset.purpose === 'store_notice';
      if (sanitizeOriginal) {
        source = await renderVariant(body, ORIGINAL_MAX_WIDTH);
        contentType = 'image/webp';
        storedBytes = source.length;
      }
      let variants: Record<string, string> | null = null;
      if (PUBLIC_PURPOSES.includes(asset.purpose)) {
        variants = {};
        const widths = VARIANT_WIDTHS.filter((width) => width <= Math.max(info.width, VARIANT_WIDTHS[0]));
        for (const [width, rendered] of await renderVariants(source, widths.length > 0 ? widths : [VARIANT_WIDTHS[0]])) {
          const key = `media/${asset.id}/${width}.webp`;
          await this.storage.putObject('public', key, rendered, 'image/webp');
          variants[String(width)] = key;
        }
      }
      // O original só é regravado DEPOIS das variantes (BUG-067): se algo falhar antes, a repetição ainda encontra o arquivo no tipo declarado.
      if (sanitizeOriginal) await this.storage.putObject('private', asset.objectKey, source, 'image/webp');
      return this.ready(asset, lease, contentType, storedBytes, info, variants);
    } catch (error) {
      if (error instanceof ImageRejected) return this.reject(asset, lease, error.message);
      throw error;
    }
  }

  private async ready(asset: MediaAsset, lease: Date, contentType: DetectedType, sizeBytes: number, info: { width: number; height: number } | null, variants: Record<string, string> | null): Promise<MediaAsset> {
    const [row] = await this.db
      .update(mediaAssets)
      .set({ status: 'ready', contentType, sizeBytes, width: info?.width ?? null, height: info?.height ?? null, variants, completedAt: new Date(), processingUntil: null })
      .where(this.reserved(asset.id, lease))
      .returning();
    return row ?? this.current(asset.id);
  }

  /** Recusa: apaga o objeto (não fica lixo nem arquivo suspeito no storage) e responde 422 com o motivo. Sem a reserva, não recusa nem apaga nada. */
  private async reject(asset: MediaAsset, lease: Date, reason: string): Promise<MediaAsset> {
    const [row] = await this.db
      .update(mediaAssets)
      .set({ status: 'rejected', rejectionReason: reason, completedAt: new Date(), processingUntil: null })
      .where(this.reserved(asset.id, lease))
      .returning();
    if (!row) return this.current(asset.id);
    await this.storage.deleteObject('private', asset.objectKey).catch(() => undefined);
    throw new UploadRejectedError(reason);
  }

  /** Asset pronto da loja, do tipo certo (usado por loja e catálogo ao anexar). 422 se não servir. */
  async requireReady(assetId: string, expected: { storeId: string; purposes: MediaPurpose[] }): Promise<MediaAsset> {
    const [asset] = await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, assetId));
    if (!asset || asset.storeId !== expected.storeId) throw errors.notFound('Arquivo não encontrado.');
    if (asset.status !== 'ready' || !expected.purposes.includes(asset.purpose)) {
      throw errors.unprocessable('MEDIA_NOT_USABLE', 'Arquivo não pode ser usado aqui', { detail: 'Conclua o envio do arquivo certo antes.' });
    }
    return asset;
  }

  /** Fotos da troca (1 a 5): do próprio cliente, prontas e da finalidade certa. 404 para foto alheia (não revela existência). */
  async requireExchangePhotos(userId: string, ids: readonly string[]): Promise<MediaAsset[]> {
    if (ids.length === 0) return [];
    const rows = await this.db.select().from(mediaAssets).where(and(inArray(mediaAssets.id, [...ids]), eq(mediaAssets.ownerUserId, userId), eq(mediaAssets.purpose, 'exchange_photo')));
    if (rows.length !== new Set(ids).size) throw errors.notFound('Foto não encontrada.');
    if (rows.some((a) => a.status !== 'ready')) throw errors.unprocessable('MEDIA_NOT_USABLE', 'Arquivo não pode ser usado aqui', { detail: 'Conclua o envio da foto antes.' });
    return rows;
  }

  /** URL assinada e curta (SEC-051) de uma foto privada de troca. */
  async privatePhotoUrl(assetId: string): Promise<string | null> {
    const [asset] = await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, assetId));
    if (!asset || asset.status !== 'ready' || !asset.contentType) return null;
    return this.storage.presignedGetUrl('private', asset.objectKey, { expiresSeconds: PRIVATE_URL_TTL_SECONDS, contentType: asset.contentType });
  }

  /** Banner pronto (WB-115): imagem 2:1 enviada por admin, sem loja. */
  async requireReadyBanner(assetId: string): Promise<MediaAsset> {
    const [asset] = await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, assetId));
    if (!asset || asset.purpose !== 'banner') throw errors.notFound('Arquivo não encontrado.');
    if (asset.status !== 'ready') throw errors.unprocessable('MEDIA_NOT_USABLE', 'Arquivo não pode ser usado aqui', { detail: 'Conclua o envio da imagem antes.' });
    return asset;
  }

  /** URLs públicas das variantes (nunca a chave do original). */
  publicVariants(asset: Pick<MediaAsset, 'variants'> | null): Record<string, string> | null {
    if (!asset?.variants) return null;
    return Object.fromEntries(Object.entries(asset.variants).map(([w, key]) => [w, this.storage.publicUrl(key)]));
  }
}
