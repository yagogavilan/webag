import { Body, Controller, Get, Param, Patch, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Ctx, type RequestContext } from '../../platform/auth/decorators.js';
import { limitQuery } from '../../platform/http/pagination.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { uuidParam } from '../stores/index.js';
import { NoticeLimitsService } from './limits.service.js';

const value = z.number().int('Use um número inteiro de 0 a 999.').min(0, 'Use um número inteiro de 0 a 999.').max(999, 'Use um número inteiro de 0 a 999.');
const patchSchema = z
  .strictObject({ enabled: z.boolean().optional(), perDay: value.optional(), perWeek: value.optional(), perMonth: value.optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Informe o que mudar.' });
const defaultsSchema = z.strictObject({ perDay: value, perWeek: value, perMonth: value });
const listQuery = z.strictObject({ cursor: z.string().max(300).optional(), limit: limitQuery });

/** WB-419 / DEC-149: "Notificações das lojas". Operação vê; só o Super admin liga, desliga e altera limites. */
@Controller('v1/admin/store-notices')
export class AdminStoreNoticesController {
  constructor(private readonly limits: NoticeLimitsService) {}

  @AdminOnly('store-notices:read')
  @Get('defaults')
  defaults() {
    return this.limits.defaultsView();
  }

  @AdminOnly('store-notices:write')
  @Put('defaults')
  setDefaults(@Body(new ZodPipe(defaultsSchema)) body: z.infer<typeof defaultsSchema>, @Ctx() ctx: RequestContext) {
    return this.limits.setDefaults(body, ctx);
  }

  @AdminOnly('store-notices:read')
  @Get('stores')
  list(@Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.limits.list(query);
  }

  @AdminOnly('store-notices:read')
  @Get('stores/:storeId')
  detail(@Param('storeId') storeId: string) {
    return this.limits.detail(uuidParam(storeId));
  }

  @AdminOnly('store-notices:write')
  @Patch('stores/:storeId')
  update(@Param('storeId') storeId: string, @Body(new ZodPipe(patchSchema)) body: z.infer<typeof patchSchema>, @Ctx() ctx: RequestContext) {
    return this.limits.update(uuidParam(storeId), body, ctx);
  }
}
