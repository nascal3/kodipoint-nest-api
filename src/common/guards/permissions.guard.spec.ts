import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Permission } from '../constants/permissions';
import { PermissionsGuard } from './permissions.guard';
import { PermissionCacheService } from '../services/permission-cache.service';

describe('PermissionsGuard', () => {
    let guard: PermissionsGuard;
    let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
    let permissionCache: { getMemberAccess: ReturnType<typeof vi.fn> };

    const createContext = (user?: Record<string, unknown>) =>
        ({
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({
                getRequest: () => ({ user }),
            }),
        }) as unknown as ExecutionContext;

    beforeEach(() => {
        reflector = {
            getAllAndOverride: vi.fn(),
        };
        permissionCache = {
            getMemberAccess: vi.fn(),
        };
        guard = new PermissionsGuard(
            reflector as unknown as Reflector,
            permissionCache as unknown as PermissionCacheService,
        );
    });

    it('allows public routes without checking permissions', async () => {
        reflector.getAllAndOverride.mockReturnValueOnce(true);

        const result = await guard.canActivate(createContext());
        expect(result).toBe(true);
        expect(permissionCache.getMemberAccess).not.toHaveBeenCalled();
    });

    it('allows routes with no required permissions', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce(undefined);

        const result = await guard.canActivate(
            createContext({ id: 'u1', organizationId: 'org1' }),
        );
        expect(result).toBe(true);
    });

    it('throws ForbiddenException when organization context is missing', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce([Permission.PROPERTIES_READ]);

        await expect(
            guard.canActivate(createContext({ id: 'u1' })),
        ).rejects.toThrow(ForbiddenException);
    });

    it('allows organization owners regardless of explicit permissions', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce([Permission.MEMBERS_MANAGE]);
        permissionCache.getMemberAccess.mockResolvedValue({
            memberId: 'm1',
            isOwner: true,
            status: 'ACTIVE',
            permissions: [],
        });

        const result = await guard.canActivate(
            createContext({ id: 'u1', organizationId: 'org1' }),
        );
        expect(result).toBe(true);
    });

    it('denies inactive members', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce([Permission.PROPERTIES_READ]);
        permissionCache.getMemberAccess.mockResolvedValue({
            memberId: 'm1',
            isOwner: false,
            status: 'INACTIVE',
            permissions: [Permission.PROPERTIES_READ],
        });

        await expect(
            guard.canActivate(
                createContext({ id: 'u1', organizationId: 'org1' }),
            ),
        ).rejects.toThrow(ForbiddenException);
    });

    it('allows active member with all required permissions', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce([
                Permission.PROPERTIES_READ,
                Permission.TENANTS_READ,
            ]);
        permissionCache.getMemberAccess.mockResolvedValue({
            memberId: 'm1',
            isOwner: false,
            status: 'ACTIVE',
            permissions: [
                Permission.PROPERTIES_READ,
                Permission.TENANTS_READ,
                Permission.INVOICES_READ,
            ],
        });

        const result = await guard.canActivate(
            createContext({ id: 'u1', organizationId: 'org1' }),
        );
        expect(result).toBe(true);
    });

    it('denies active member missing one of the required permissions', async () => {
        reflector.getAllAndOverride
            .mockReturnValueOnce(false)
            .mockReturnValueOnce([
                Permission.PROPERTIES_READ,
                Permission.PROPERTIES_WRITE,
            ]);
        permissionCache.getMemberAccess.mockResolvedValue({
            memberId: 'm1',
            isOwner: false,
            status: 'ACTIVE',
            permissions: [Permission.PROPERTIES_READ],
        });

        await expect(
            guard.canActivate(
                createContext({ id: 'u1', organizationId: 'org1' }),
            ),
        ).rejects.toThrow(ForbiddenException);
    });
});
