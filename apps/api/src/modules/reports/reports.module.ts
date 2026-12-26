import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/index.js';
import { AdminOverviewController, CommissionReportController, ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({ imports: [AdminModule], controllers: [ReportsController, CommissionReportController, AdminOverviewController], providers: [ReportsService] })
export class ReportsModule {}
