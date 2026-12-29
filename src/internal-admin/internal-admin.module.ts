import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DashboardEventEmitterService } from '@/common/services/dashboard-event-emitter.service';
import { InternalServiceKeyGuard } from './guards/internal-service-key.guard';
import { InternalAdminController } from './internal-admin.controller';
import { InternalAdminService } from './internal-admin.service';

@Module({
  imports: [ConfigModule],
  controllers: [InternalAdminController],
  providers: [
    InternalAdminService,
    InternalServiceKeyGuard,
    DashboardEventEmitterService,
  ],
  exports: [DashboardEventEmitterService],
})
export class InternalAdminModule {}
