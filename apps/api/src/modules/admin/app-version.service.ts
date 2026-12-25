import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import type { Env } from '../../platform/config/env.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { matchesDownloadPrefix } from '../../platform/config/download-links.js';
import { errors } from '../../platform/http/app-error.js';
import { AuditService } from './audit.service.js';
import { appReleases } from './db/schema.js';
import { APP_PLATFORMS, compareVersions, parseVersion, type AppPlatform } from './domain/version.js';

export interface AppReleaseInput {
  minVersion: string | null;
  latestVersion: string | null;
  downloadUrl: string | null;
  reason: string;
}

/** WB-406 C5: versão mínima e link de atualização por plataforma ("Atualize o app"). Sem configuração nada é bloqueado. */
@Injectable()
export class AppVersionService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** SEC-236 / SEC-242: só https, sem usuário, senha nem porta, e dentro de um prefixo de `APP_DOWNLOAD_HOSTS`. */
  private allowedLink(url: string): boolean {
    return matchesDownloadPrefix(url, this.config.get('APP_DOWNLOAD_HOSTS', { infer: true }));
  }

  private present(platform: AppPlatform, row: typeof appReleases.$inferSelect | undefined) {
    return { platform, minVersion: row?.minVersion ?? null, latestVersion: row?.latestVersion ?? null, downloadUrl: row?.downloadUrl ?? null, updatedAt: row?.updatedAt.toISOString() ?? null };
  }

  async list() {
    const rows = await this.db.select().from(appReleases);
    return { data: APP_PLATFORMS.map((platform) => this.present(platform, rows.find((r) => r.platform === platform))) };
  }

  /** Público. Versão ilegível nunca bloqueia: um erro nosso de formato não pode deixar o app inutilizável. */
  async status(platform: AppPlatform, version: string | undefined) {
    const [row] = await this.db.select().from(appReleases).where(eq(appReleases.platform, platform));
    const current = version === undefined ? null : parseVersion(version);
    const older = (target: string | null | undefined): boolean => {
      const parsed = target ? parseVersion(target) : null;
      return current !== null && parsed !== null && compareVersions(current, parsed) < 0;
    };
    return {
      platform,
      minVersion: row?.minVersion ?? null,
      latestVersion: row?.latestVersion ?? null,
      // Defesa em profundidade: um link gravado que saiu da lista nunca chega aos aparelhos.
      downloadUrl: row?.downloadUrl && this.allowedLink(row.downloadUrl) ? row.downloadUrl : null,
      updateRequired: older(row?.minVersion),
      updateAvailable: older(row?.latestVersion),
    };
  }

  async set(platform: AppPlatform, input: AppReleaseInput, ctx: RequestContext) {
    const min = input.minVersion === null ? null : parseVersion(input.minVersion);
    const latest = input.latestVersion === null ? null : parseVersion(input.latestVersion);
    if (min && latest && compareVersions(min, latest) > 0) throw errors.validation([{ field: 'minVersion', message: 'A versão mínima não pode passar da última.' }]);
    // Sem link, a tela "Atualize o app" não teria saída.
    if (min && !input.downloadUrl) throw errors.validation([{ field: 'downloadUrl', message: 'Informe o link para atualizar.' }]);
    if (input.downloadUrl && !this.allowedLink(input.downloadUrl)) {
      throw errors.validation([{ field: 'downloadUrl', message: `Use um link que comece por: ${this.config.get('APP_DOWNLOAD_HOSTS', { infer: true }).join(', ')}.` }]);
    }
    // Grava a forma normalizada: o que foi conferido é exatamente o que o aparelho abre.
    const downloadUrl = input.downloadUrl ? new URL(input.downloadUrl).href : null;
    const row = await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(appReleases).where(eq(appReleases.platform, platform)).for('update');
      const values = { minVersion: input.minVersion, latestVersion: input.latestVersion, downloadUrl, updatedAt: new Date(), updatedBy: ctx.principal?.userId ?? null };
      const [after] = await tx.insert(appReleases).values({ platform, ...values }).onConflictDoUpdate({ target: appReleases.platform, set: values }).returning();
      await this.audit.record(tx, ctx, {
        action: 'app_release.set',
        targetType: 'platform',
        targetId: `app:${platform}`,
        before: before ? { minVersion: before.minVersion, latestVersion: before.latestVersion, downloadUrl: before.downloadUrl } : null,
        after: { minVersion: input.minVersion, latestVersion: input.latestVersion, downloadUrl },
        reason: input.reason,
      });
      return after!;
    });
    return this.present(platform, row);
  }
}
