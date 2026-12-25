import { Body, Controller, Delete, Get, Header, HttpCode, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentPrincipal, Public, type Principal } from '../../platform/auth/decorators.js';
import { limitQuery } from '../../platform/http/pagination.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { RateLimit } from '../../platform/ratelimit/rate-limit.guard.js';
import { uuidParam } from '../stores/index.js';
import { FollowsService } from './follows.service.js';
import { NoticesService } from './notices.service.js';

const followSchema = z.strictObject({ acceptedTextVersion: z.string().min(1).max(10) });
const listQuery = z.strictObject({ cursor: z.string().max(300).optional(), limit: limitQuery });

/** WB-413: o opt-in por loja, sempre da conta logada. */
@Controller('v1/me')
export class MeFollowsController {
  constructor(private readonly follows: FollowsService) {}

  @Get('follows')
  list(@CurrentPrincipal() principal: Principal, @Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.follows.mine(principal.userId, query);
  }

  @Get('stores/:storeId/follow')
  state(@CurrentPrincipal() principal: Principal, @Param('storeId') storeId: string) {
    return this.follows.state(principal.userId, uuidParam(storeId));
  }

  @RateLimit({ name: 'follow-write', limit: 120, windowSeconds: 3600 })
  @Put('stores/:storeId/follow')
  follow(@CurrentPrincipal() principal: Principal, @Param('storeId') storeId: string, @Body(new ZodPipe(followSchema)) body: z.infer<typeof followSchema>) {
    return this.follows.follow(principal.userId, uuidParam(storeId), body.acceptedTextVersion);
  }

  @HttpCode(204)
  @Delete('stores/:storeId/follow')
  async unfollow(@CurrentPrincipal() principal: Principal, @Param('storeId') storeId: string): Promise<void> {
    await this.follows.unfollow(principal.userId, uuidParam(storeId));
  }
}

/** Novidades na página da loja (sem login, como o resto da vitrine). Sem cache: o aviso removido some na hora. */
@Controller('v1/browse')
export class BrowseNoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Public()
  @RateLimit({ name: 'notices-public', limit: 240, windowSeconds: 60 })
  @Get('stores/:storeId/notices')
  @Header('Cache-Control', 'no-store')
  forStore(@Param('storeId') storeId: string) {
    return this.notices.forStore(uuidParam(storeId));
  }

  @Public()
  @RateLimit({ name: 'notices-public', limit: 240, windowSeconds: 60 })
  @Get('notices/:noticeId')
  @Header('Cache-Control', 'no-store')
  one(@Param('noticeId') noticeId: string) {
    return this.notices.one(uuidParam(noticeId));
  }
}
