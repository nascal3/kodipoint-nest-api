import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { HttpThrottlerGuard } from './common/guards/http-throttler.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { RedisThrottlerStorage } from './common/storages/redis-throttler.storage';

import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { UsersModule } from './users/users.module';
import { PropertiesModule } from './properties/properties.module';
import { LocationsModule } from './locations/locations.module';
import { TenantsModule } from './tenants/tenants.module';
import { TenanciesModule } from './tenancies/tenancies.module';
import { InvoicesModule } from './invoices/invoices.module';
import { PaymentAllocationsModule } from './payment-allocations/payment-allocations.module';
import { PaymentsModule } from './payments/payments.module';
import { ReceiptsModule } from './receipts/receipts.module';
import { DocumentsModule } from './documents/documents.module';
import { ReportsModule } from './reports/reports.module';
import { QueuesModule } from './queues/queues.module';
import { HealthModule } from './health/health.module.js';
import { InternalAdminModule } from './internal-admin/internal-admin.module';
import { RuntimeConfigModule } from './runtime-config/runtime-config.module';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: 60_000,
          limit: 100,
        },
      ],
      storage: new RedisThrottlerStorage(),
    }),
    DatabaseModule,
    AuthModule,
    OrganizationsModule,
    UsersModule,
    PropertiesModule,
    LocationsModule,
    TenantsModule,
    TenanciesModule,
    InvoicesModule,
    PaymentAllocationsModule,
    PaymentsModule,
    ReceiptsModule,
    DocumentsModule,
    ReportsModule,
    QueuesModule,
    HealthModule,
    RuntimeConfigModule,
    InternalAdminModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: HttpThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule {}
