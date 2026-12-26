import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Ctx, Public, type RequestContext } from '../../platform/auth/decorators.js';
import { limitQuery } from '../../platform/http/pagination.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { RateLimit } from '../../platform/ratelimit/rate-limit.guard.js';
import { uuidParam } from '../stores/index.js';
import { PromoPagesService } from './promo-pages.service.js';

const date = z.iso.datetime().transform((v) => new Date(v));
const items = z.array(z.strictObject({ type: z.enum(['store', 'product']), id: z.uuid() })).min(1, 'Escolha pelo menos 1 produto ou loja.').max(70);
const shape = {
  title: z.string().trim().min(1, 'Escreva o título da página.').max(40),
  text: z.string().trim().max(200).optional(),
  imageAssetId: z.uuid(),
  cityId: z.uuid().nullish(),
  startsAt: date,
  endsAt: date.nullish(),
  active: z.boolean().optional(),
  items,
};
const createSchema = z.strictObject(shape);
const updateSchema = z.strictObject(Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.optional()])) as { [K in keyof typeof shape]: z.ZodOptional<(typeof shape)[K]> });
const listQuery = z.strictObject({ cursor: z.string().max(300).optional(), limit: limitQuery });

/** WB-412: mesma permissão dos banners; a loja não cria nem edita. */
@Controller('v1')
export class PromoPagesController {
  constructor(private readonly pages: PromoPagesService) {}

  @Public()
  @RateLimit({ name: 'promo-public', limit: 120, windowSeconds: 60 })
  @Get('promo-pages/:pageId')
  @Header('Cache-Control', 'public, max-age=60')
  page(@Param('pageId') pageId: string) {
    return this.pages.publicPage(uuidParam(pageId));
  }

  @AdminOnly('banners:read')
  @Get('admin/promo-pages')
  list(@Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.pages.listAdmin(query);
  }

  @AdminOnly('banners:read')
  @Get('admin/promo-pages/:pageId')
  get(@Param('pageId') pageId: string) {
    return this.pages.getAdmin(uuidParam(pageId));
  }

  @AdminOnly('banners:write')
  @Post('admin/promo-pages')
  create(@Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>, @Ctx() ctx: RequestContext) {
    return this.pages.create(body, ctx);
  }

  @AdminOnly('banners:write')
  @Patch('admin/promo-pages/:pageId')
  update(@Param('pageId') pageId: string, @Body(new ZodPipe(updateSchema)) body: z.infer<typeof updateSchema>, @Ctx() ctx: RequestContext) {
    return this.pages.update(uuidParam(pageId), body, ctx);
  }

  @AdminOnly('banners:write')
  @HttpCode(204)
  @Delete('admin/promo-pages/:pageId')
  async remove(@Param('pageId') pageId: string, @Ctx() ctx: RequestContext): Promise<void> {
    await this.pages.remove(uuidParam(pageId), ctx);
  }
}
