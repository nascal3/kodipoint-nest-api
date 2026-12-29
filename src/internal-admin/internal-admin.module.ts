import { Module } from '@nestjs/common';
import { DashboardEventEmitterService } from '@/common/services/dashboard-event-emitter.service';
import { InternalServiceKeyGuard } from './guards/internal-service-key.guard';
import { InternalAdminController } from './internal-admin.controller';
import { InternalAdminService } from './internal-admin.service';

@Module({
  controllers: [InternalAdminController],
  providers: [
    InternalAdminService,
    InternalServiceKeyGuard,
    DashboardEventEmitterService,
  ],
  exports: [DashboardEventEmitterService],
})
export class InternalAdminModule {}
