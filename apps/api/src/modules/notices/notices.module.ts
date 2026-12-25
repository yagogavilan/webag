import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/index.js';
import { IdempotencyModule } from '../idempotency/index.js';
import { MediaModule } from '../media/index.js';
import { NotificationsModule } from '../notifications/index.js';
import { AdminStoreNoticesController } from './admin-notices.controller.js';
import { NoticeDispatchService } from './dispatch.service.js';
import { FollowsService } from './follows.service.js';
import { NoticeLimitsService } from './limits.service.js';
import { NoticesService } from './notices.service.js';
import { BrowseNoticesController, MeFollowsController } from './public-notices.controller.js';
import { StoreNoticesController } from './store-notices.controller.js';

/** v1.2 leva B (WB-413 a 419): novidades das lojas, opt-in do cliente, limites por loja e envio de push (ADR-022). */
@Module({
  imports: [AdminModule, IdempotencyModule, MediaModule, NotificationsModule],
  controllers: [StoreNoticesController, MeFollowsController, BrowseNoticesController, AdminStoreNoticesController],
  providers: [FollowsService, NoticeLimitsService, NoticeDispatchService, NoticesService],
  exports: [NoticesService, NoticeDispatchService],
})
export class NoticesModule {}
