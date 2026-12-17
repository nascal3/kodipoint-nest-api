import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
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
                        Organization: {
                            where: vi.fn(),
                        },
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
                            where: () => ({ deleteAll: deleteMock }),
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

    it('updates organization fields including officeAddress', async () => {
        const updateMock = vi.fn().mockResolvedValue({ id: 'org-1' });
        prisma.db.orm.public.Organization.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'org-1',
                ownerId: 'owner-1',
            }),
            update: updateMock,
        });

        await service.updateOrganization('org-1', 'owner-1', {
            name: '  Acme Properties ',
            officeAddress: '  Nairobi, Kenya ',
            billingEmail: ' Billing@Example.com ',
        });

        expect(updateMock).toHaveBeenCalledWith({
            name: 'Acme Properties',
            officeAddress: 'Nairobi, Kenya',
            billingEmail: 'billing@example.com',
        });
    });

    it('clears officeAddress when null or blank is provided', async () => {
        const updateMock = vi.fn().mockResolvedValue({ id: 'org-1' });
        prisma.db.orm.public.Organization.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'org-1',
                ownerId: 'owner-1',
            }),
            update: updateMock,
        });

        await service.updateOrganization('org-1', 'owner-1', {
            officeAddress: null,
        });
        await service.updateOrganization('org-1', 'owner-1', {
            officeAddress: '   ',
        });

        expect(updateMock).toHaveBeenNthCalledWith(1, {
            officeAddress: null,
        });
        expect(updateMock).toHaveBeenNthCalledWith(2, {
            officeAddress: null,
        });
    });

    it('throws BadRequestException when no organization fields are provided', async () => {
        prisma.db.orm.public.Organization.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'org-1',
                ownerId: 'owner-1',
            }),
        });

        await expect(
            service.updateOrganization('org-1', 'owner-1', {}),
        ).rejects.toThrow(BadRequestException);
    });

    it('throws ForbiddenException when a non-owner tries to update organization details', async () => {
        const updateMock = vi.fn();
        prisma.db.orm.public.Organization.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'org-1',
                ownerId: 'owner-1',
            }),
            update: updateMock,
        });

        await expect(
            service.updateOrganization('org-1', 'member-2', {
                name: 'Unauthorized Rename',
            }),
        ).rejects.toThrow(ForbiddenException);
        expect(updateMock).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when updating an unknown organization', async () => {
        prisma.db.orm.public.Organization.where.mockReturnValue({
            first: vi.fn().mockResolvedValue(null),
        });

        await expect(
            service.updateOrganization('org-missing', 'owner-1', {
                officeAddress: 'Nairobi, Kenya',
            }),
        ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when removing an unknown member', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue(null),
        });

        await expect(
            service.removeMember('org-1', 'user-admin', 'member-missing'),
        ).rejects.toThrow(NotFoundException);
    });

    it('prevents removing an organization owner', async () => {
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
            service.removeMember('org-1', 'user-admin', 'member-owner'),
        ).rejects.toThrow(ForbiddenException);
    });

    it('prevents removing your own membership', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-self',
                organizationId: 'org-1',
                userId: 'user-self',
                isOwner: false,
                status: 'ACTIVE',
            }),
        });

        await expect(
            service.removeMember('org-1', 'user-self', 'member-self'),
        ).rejects.toThrow(BadRequestException);
    });

    it('removes a member, deletes their permissions, and invalidates cache', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-1',
                organizationId: 'org-1',
                userId: 'user-1',
                isOwner: false,
                status: 'ACTIVE',
            }),
        });

        const permissionDeleteAllMock = vi.fn().mockResolvedValue(undefined);
        const memberDeleteMock = vi.fn().mockResolvedValue(undefined);
        prisma.db.transaction.mockImplementation(async (cb: any) =>
            cb({
                orm: {
                    public: {
                        OrganizationMemberPermission: {
                            where: () => ({
                                deleteAll: permissionDeleteAllMock,
                            }),
                        },
                        OrganizationMember: {
                            where: () => ({ delete: memberDeleteMock }),
                        },
                    },
                },
            }),
        );

        const result = await service.removeMember(
            'org-1',
            'user-admin',
            'member-1',
        );

        expect(permissionDeleteAllMock).toHaveBeenCalledTimes(1);
        expect(memberDeleteMock).toHaveBeenCalledTimes(1);
        expect(permissionCache.invalidate).toHaveBeenCalledWith(
            'org-1',
            'user-1',
        );
        expect(result).toEqual({
            id: 'member-1',
            organizationId: 'org-1',
            userId: 'user-1',
        });
    });

    it('prevents changing your own membership status', async () => {
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-self',
                organizationId: 'org-1',
                userId: 'user-self',
                isOwner: false,
                status: 'ACTIVE',
            }),
        });

        await expect(
            service.updateMemberStatus('org-1', 'user-self', 'member-self', {
                status: 'INACTIVE',
            }),
        ).rejects.toThrow(BadRequestException);
    });

    it('changes another member status and invalidates cache', async () => {
        const updateMock = vi.fn().mockResolvedValue({
            id: 'member-1',
            status: 'INACTIVE',
        });
        prisma.db.orm.public.OrganizationMember.where.mockReturnValue({
            first: vi.fn().mockResolvedValue({
                id: 'member-1',
                organizationId: 'org-1',
                userId: 'user-1',
                isOwner: false,
                status: 'ACTIVE',
            }),
            update: updateMock,
        });

        const result = await service.updateMemberStatus(
            'org-1',
            'user-admin',
            'member-1',
            { status: 'INACTIVE' },
        );

        expect(updateMock).toHaveBeenCalledWith({ status: 'INACTIVE' });
        expect(permissionCache.invalidate).toHaveBeenCalledWith(
            'org-1',
            'user-1',
        );
        expect(result.status).toBe('INACTIVE');
    });

    it('creates an organization and sets the creator as owner', async () => {
        const createdOrg = {
            id: 'org-new',
            name: 'Acme Properties',
            ownerId: 'user-1',
            officeAddress: 'Nairobi, Kenya',
            billingPhone: '+254700000000',
            billingEmail: 'billing@example.com',
            billingAddress: 'P.O Box 12345 00400 Kiambu',
            status: 'ACTIVE',
        };
        const orgCreateMock = vi.fn().mockResolvedValue(createdOrg);
        const memberCreateMock = vi.fn().mockResolvedValue({
            id: 'member-1',
            organizationId: 'org-new',
            userId: 'user-1',
            isOwner: true,
            status: 'ACTIVE',
        });

        prisma.db.transaction.mockImplementation(
            async (cb: (tx: any) => Promise<any>) =>
                cb({
                    orm: {
                        public: {
                            Organization: { create: orgCreateMock },
                            OrganizationMember: { create: memberCreateMock },
                        },
                    },
                }),
        );

        const result = await service.createOrganization('user-1', {
            name: '  Acme Properties  ',
            officeAddress: '  Nairobi, Kenya  ',
            billingPhone: '  +254700000000  ',
            billingEmail: '  Billing@Example.com  ',
            billingAddress: '  P.O Box 12345 00400 Kiambu  ',
        });

        expect(orgCreateMock).toHaveBeenCalledWith({
            name: 'Acme Properties',
            ownerId: 'user-1',
            officeAddress: 'Nairobi, Kenya',
            billingPhone: '+254700000000',
            billingEmail: 'billing@example.com',
            billingAddress: 'P.O Box 12345 00400 Kiambu',
            status: 'ACTIVE',
        });
        expect(memberCreateMock).toHaveBeenCalledWith({
            organizationId: 'org-new',
            userId: 'user-1',
            isOwner: true,
            status: 'ACTIVE',
        });
        expect(result).toEqual(createdOrg);
    });

    it('sets officeAddress to null when omitted or blank on create', async () => {
        const orgCreateMock = vi
            .fn()
            .mockResolvedValue({ id: 'org-new', officeAddress: null });
        const memberCreateMock = vi.fn().mockResolvedValue({ id: 'member-1' });

        prisma.db.transaction.mockImplementation(
            async (cb: (tx: any) => Promise<any>) =>
                cb({
                    orm: {
                        public: {
                            Organization: { create: orgCreateMock },
                            OrganizationMember: { create: memberCreateMock },
                        },
                    },
                }),
        );

        await service.createOrganization('user-1', {
            name: 'Acme Properties',
            officeAddress: '   ',
            billingPhone: '+254700000000',
            billingEmail: 'billing@example.com',
            billingAddress: 'P.O Box 12345 00400 Kiambu',
        });

        expect(orgCreateMock).toHaveBeenCalledWith(
            expect.objectContaining({ officeAddress: null }),
        );
    });
});
