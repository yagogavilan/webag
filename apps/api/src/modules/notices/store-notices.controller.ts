import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentPrincipal, StorePermission, type Principal } from '../../platform/auth/decorators.js';
import { errors } from '../../platform/http/app-error.js';
import { limitQuery } from '../../platform/http/pagination.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { RateLimit } from '../../platform/ratelimit/rate-limit.guard.js';
import { parseIdempotencyKey } from '../idempotency/index.js';
import { uuidParam } from '../stores/index.js';
import { FollowsService } from './follows.service.js';
import { NoticesService } from './notices.service.js';

const publishSchema = z.strictObject({
  // O limite de 120 e a proibição de link e telefone são conferidos no serviço, com a mensagem da tela.
  text: z.string().max(500),
  imageAssetId: z.uuid().optional(),
  channel: z.enum(['push', 'page']),
  acceptOfferTerms: z.boolean().optional(),
});
const listQuery = z.strictObject({ cursor: z.string().max(300).optional(), limit: limitQuery });
const notice = (value: string): string => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw errors.notFound('Aviso não encontrado.');
  return value;
};

/** WB-414 e WB-418. Só o DONO (permissão `settings` é exclusiva dele); funcionário recebe 403 e outra loja, 404. */
@Controller('v1/stores/:storeId')
export class StoreNoticesController {
  constructor(
    private readonly notices: NoticesService,
    private readonly follows: FollowsService,
  ) {}

  @StorePermission('settings')
  @Get('notice-quota')
  quota(@Param('storeId') storeId: string) {
    return this.notices.quota(uuidParam(storeId));
  }

  @StorePermission('settings')
  @Get('followers')
  followers(@Param('storeId') storeId: string, @Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.follows.followers(uuidParam(storeId), query);
  }

  @StorePermission('settings')
  @Get('notices')
  history(@Param('storeId') storeId: string, @Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.notices.history(uuidParam(storeId), query);
  }

  @StorePermission('settings')
  @RateLimit({ name: 'store-notice-publish', limit: 30, windowSeconds: 3600 })
  @Post('notices')
  publish(@Param('storeId') storeId: string, @CurrentPrincipal() principal: Principal, @Body(new ZodPipe(publishSchema)) body: z.infer<typeof publishSchema>, @Headers('idempotency-key') key: string | undefined) {
    return this.notices.publish(uuidParam(storeId), principal.userId, body, parseIdempotencyKey(key, true)!);
  }

  @StorePermission('settings')
  @HttpCode(200)
  @Post('notices/:noticeId/cancel')
  cancel(@Param('storeId') storeId: string, @Param('noticeId') noticeId: string) {
    return this.notices.cancel(uuidParam(storeId), notice(noticeId));
  }

  @StorePermission('settings')
  @HttpCode(204)
  @Delete('notices/:noticeId')
  async remove(@Param('storeId') storeId: string, @Param('noticeId') noticeId: string): Promise<void> {
    await this.notices.removeByStore(uuidParam(storeId), notice(noticeId));
  }
}
