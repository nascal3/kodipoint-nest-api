import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { Permission } from '../constants/permissions';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';
import { PermissionCacheService } from '../services/permission-cache.service';
import { AuthenticatedUser } from '../types/authenticated-user.type';

@Injectable()
export class PermissionsGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly permissionCache: PermissionCacheService,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const isPublic = this.reflector.getAllAndOverride<boolean>(
            IS_PUBLIC_KEY,
            [context.getHandler(), context.getClass()],
        );

        if (isPublic) {
            return true;
        }

        const requiredPermissions = this.reflector.getAllAndOverride<
            Permission[] | undefined
        >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

        if (!requiredPermissions || requiredPermissions.length === 0) {
            return true;
        }

        const request = context.switchToHttp().getRequest<{
            user?: AuthenticatedUser;
        }>();
        const user = request.user;

        if (!user?.id || !user?.organizationId) {
            throw new ForbiddenException(
                'Organization context is required to access this resource',
            );
        }

        const access = await this.permissionCache.getMemberAccess(
            user.organizationId,
            user.id,
        );

        if (!access || access.status !== 'ACTIVE') {
            throw new ForbiddenException(
                'You do not have an active membership in this organization',
            );
        }

        if (access.isOwner) {
            return true;
        }

        const granted = new Set(access.permissions);
        const hasAllPermissions = requiredPermissions.every((permission) =>
            granted.has(permission),
        );

        if (!hasAllPermissions) {
            throw new ForbiddenException(
                'You do not have permission to perform this action',
            );
        }

        return true;
    }
}
