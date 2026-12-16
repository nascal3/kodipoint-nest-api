import { Global, Module } from '@nestjs/common';

import { PermissionsGuard } from '@/common/guards/permissions.guard';
import { PermissionCacheService } from '@/common/services/permission-cache.service';

import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Global()
@Module({
    controllers: [OrganizationsController],
    providers: [
        OrganizationsService,
        PermissionCacheService,
        PermissionsGuard,
    ],
    exports: [
        OrganizationsService,
        PermissionCacheService,
        PermissionsGuard,
    ],
})
export class OrganizationsModule {}
