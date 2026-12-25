import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Ctx, type RequestContext } from '../../platform/auth/decorators.js';
import { errors } from '../../platform/http/app-error.js';
import { limitQuery } from '../../platform/http/pagination.js';
import { ZodPipe } from '../../platform/http/zod.pipe.js';
import { TestAccessService } from './test-access.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listQuery = z.strictObject({ cursor: z.string().max(300).optional(), limit: limitQuery });
const addSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(80).optional(),
    email: z.string().trim().toLowerCase().max(254).pipe(z.email({ message: 'E-mail inválido.' })).optional(),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s().-]/g, '').replace(/^\+?55(?=\d{11}$)/, ''))
      .pipe(z.string().regex(/^[1-9]{2}9\d{8}$/, 'Celular inválido. Use DDD + 9 dígitos.'))
      .optional(),
  })
  .refine((v) => v.email !== undefined || v.phone !== undefined, { message: 'Informe o e-mail ou o celular.', path: ['email'] });

/** SEC-234: lista de convidados do teste fechado (dado pessoal: só quem já pode bloquear contas, operação e super admin). */
@Controller('v1/admin/test-guests')
export class TestGuestsController {
  constructor(private readonly access: TestAccessService) {}

  @AdminOnly('users:block')
  @Get()
  list(@Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>) {
    return this.access.list(query);
  }

  @AdminOnly('users:block')
  @Post()
  add(@Body(new ZodPipe(addSchema)) body: z.infer<typeof addSchema>, @Ctx() ctx: RequestContext) {
    return this.access.add(body, ctx);
  }

  @AdminOnly('users:block')
  @HttpCode(204)
  @Delete(':guestId')
  async remove(@Param('guestId') guestId: string, @Ctx() ctx: RequestContext): Promise<void> {
    if (!UUID.test(guestId)) throw errors.notFound('Convidado não encontrado.');
    await this.access.remove(guestId, ctx);
  }
}
