import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Permission } from '@/common/constants/permissions';
import { PermissionCacheService } from '@/common/services/permission-cache.service';
import { DatabaseService } from '@/database/database.service';

import { OrganizationsService } from './organizations.service';

describe('OrganizationsService', () => {
    let service: OrganizationsService;
    let prisma: any;
    let permissionCache: { invalidate: ReturnType<typeof vi.fn> };

    beforeEach(() => {
        prisma = {
            db: {
                orm: {
                    public: {
                        OrganizationMember: {
                            where: vi.fn(),
                        },
                        OrganizationMemberPermission: {
                            where: vi.fn(),
                        },
                    },
                },
                transaction: vi.fn(),
            },
        };
        permissionCache = {
            invalidate: vi.fn().mockResolvedValue(undefined),
        };
        service = new OrganizationsService(
            prisma as DatabaseService,
            permissionCache as unknown as PermissionCacheService,
        );
    });

    it('returns permissions catalog and templates', () => {
        const catalog = service.getPermissionsCatalog();
        expect(catalog.permissions.length).toBeGreaterThan(0);
        expect(catalog.templates.ADMIN).toContain(Permission.MEMBERS_MANAGE);
    });

    it('throws NotFoundException when updating permissions for unknown member', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue(null),
        });

        await expect(
            service.updateMemberPermissions('org-1', 'member-missing', {
                permissions: [Permission.PROPERTIES_READ],
            }),
        ).rejects.toThrow(NotFoundException);
    });

    it('prevents modifying permissions of an organization owner', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-owner',
                organizationId: 'org-1',
                userId: 'user-owner',
                isOwner: true,
                status: 'ACTIVE',
            }),
        });

        await expect(
            service.updateMemberPermissions('org-1', 'member-owner', {
                permissions: [Permission.PROPERTIES_READ],
            }),
        ).rejects.toThrow(ForbiddenException);
    });

    it('updates permissions and invalidates cache for a non-owner member', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-1',
                organizationId: 'org-1',
                userId: 'user-1',
                isOwner: false,
                status: 'ACTIVE',
            }),
        });

        const deleteMock = vi.fn().mockResolvedValue(undefined);
        const createMock = vi.fn().mockResolvedValue(undefined);
        prisma.db.transaction.mockImplementation(async (cb: any) =>
            cb({
                orm: {
                    public: {
                        OrganizationMemberPermission: {
                            where: () => ({ delete: deleteMock }),
                            create: createMock,
                        },
                    },
                },
            }),
        );

        const result = await service.updateMemberPermissions(
            'org-1',
            'member-1',
            {
                permissions: [Permission.PROPERTIES_READ, Permission.TENANTS_READ],
            },
        );

        expect(deleteMock).toHaveBeenCalledTimes(1);
        expect(createMock).toHaveBeenCalledTimes(2);
        expect(permissionCache.invalidate).toHaveBeenCalledWith(
            'org-1',
            'user-1',
        );
        expect(result.permissions).toEqual([
            Permission.PROPERTIES_READ,
            Permission.TENANTS_READ,
        ]);
    });
});
