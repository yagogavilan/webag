import { Module } from '@nestjs/common';
import {
  CategoriesController,
  ConfigController,
  LegalController,
  RegionsController,
} from './admin.controllers.js';
import { AppVersionController } from './app-version.controller.js';
import { AppVersionService } from './app-version.service.js';
import { AuditService } from './audit.service.js';
import { CategoriesService } from './categories.service.js';
import { FeatureFlagsService } from './feature-flags.service.js';
import { LegalService } from './legal.service.js';
import { MaintenanceService } from './maintenance.service.js';
import { ParametersService } from './parameters.service.js';
import { RegionsService } from './regions.service.js';
import { TestGuestsController } from './test-access.controller.js';
import { TestAccessService } from './test-access.service.js';

@Module({
  controllers: [RegionsController, CategoriesController, ConfigController, LegalController, AppVersionController, TestGuestsController],
  providers: [TestAccessService, AppVersionService, AuditService, ParametersService, FeatureFlagsService, MaintenanceService, LegalService, RegionsService, CategoriesService],
  exports: [TestAccessService, AuditService, ParametersService, FeatureFlagsService, MaintenanceService, LegalService, RegionsService, CategoriesService],
})
export class AdminModule {}
