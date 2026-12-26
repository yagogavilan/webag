import { Body, Controller, Get, Header, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Ctx, Public, RequireReauth, type RequestContext } from '../../platform/auth/decorators.js';
import { errors } from '../../platform/http/app-error.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { RateLimit } from '../../platform/ratelimit/rate-limit.guard.js';
import { AppVersionService } from './app-version.service.js';
import { APP_PLATFORMS, type AppPlatform } from './domain/version.js';

const statusQuery = z.strictObject({ platform: z.enum(APP_PLATFORMS), version: z.string().max(20).optional() });
const version = z.string().regex(/^\d{1,4}(\.\d{1,4}){0,2}$/, 'Use o formato 1.2.3.').nullable();
const releaseSchema = z.strictObject({
  minVersion: version,
  latestVersion: version,
  downloadUrl: z.url({ protocol: /^https$/ }).max(300).nullable(),
  reason: z.string().trim().min(5).max(300),
});

/** "Atualize o app" (WB-406 C5): o app pergunta ao abrir; o super admin define a versão mínima e o link. */
@Controller('v1')
export class AppVersionController {
  constructor(private readonly versions: AppVersionService) {}

  @Public()
  @RateLimit({ name: 'app-version', limit: 240, windowSeconds: 60 })
  @Get('config/app-version')
  @Header('Cache-Control', 'public, max-age=60')
  status(@Query(new ZodPipe(statusQuery)) query: z.infer<typeof statusQuery>) {
    return this.versions.status(query.platform, query.version);
  }

  @AdminOnly('maintenance:read')
  @Get('admin/app-version')
  list() {
    return this.versions.list();
  }

  /** SEC-236: o link vai para todos os aparelhos; exige segundo fator recente (`POST /v1/auth/reauth`) e só aceita links dentro dos prefixos de `APP_DOWNLOAD_HOSTS`. */
  @AdminOnly('maintenance:write')
  @RequireReauth()
  @Put('admin/app-version/:platform')
  set(@Param('platform') platform: string, @Body(new ZodPipe(releaseSchema)) body: z.infer<typeof releaseSchema>, @Ctx() ctx: RequestContext) {
    if (!(APP_PLATFORMS as readonly string[]).includes(platform)) throw errors.notFound('Plataforma desconhecida.');
    return this.versions.set(platform as AppPlatform, body, ctx);
  }
}
