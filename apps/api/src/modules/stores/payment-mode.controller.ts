import { Controller, Get } from '@nestjs/common';
import { AdminOnly } from '../../platform/auth/decorators.js';
import { PaymentModeService } from './payment-mode.service.js';

/** ADR-021: modo de pagamento efetivo. A mudança é pela flag `pagamento_no_app` (super admin, com motivo, auditada). */
@Controller('v1/admin/payment-mode')
export class PaymentModeController {
  constructor(private readonly mode: PaymentModeService) {}

  @AdminOnly('flags:read')
  @Get()
  get() {
    return this.mode.view();
  }
}
