import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { Temporal } from '@js-temporal/polyfill';
import { or } from '@prisma/orm-postgres/orm-client';
import * as argon2 from 'argon2';

import {
    ALL_PERMISSIONS,
    PERMISSION_CATALOG,
    PERMISSION_TEMPLATES,
} from '@/common/constants/permissions';
import { PermissionCacheService } from '@/common/services/permission-cache.service';
import { tenantNameSearchCondition } from '@/common/utils/tenant-name-search.util';
import { DatabaseService } from '@/database/database.service';

import { AddMemberDto } from './dto/add-member.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { ListMembersDto } from './dto/list-members.dto';
import { UpdateMemberPermissionsDto } from './dto/update-member-permissions.dto';
import { UpdateMemberStatusDto } from './dto/update-member-status.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';

@Injectable()
export class OrganizationsService {
    constructor(
        private readonly prisma: DatabaseService,
        private readonly permissionCache: PermissionCacheService,
    ) {}

    getPermissionsCatalog() {
        return {
            permissions: PERMISSION_CATALOG,
            templates: PERMISSION_TEMPLATES,
        };
    }

    async getCurrentMemberPermissions(
        organizationId: string,
        userId: string,
    ) {
        const access = await this.permissionCache.getMemberAccess(
            organizationId,
            userId,
        );

        if (!access || access.status !== 'ACTIVE') {
            throw new ForbiddenException(
                'You do not have an active membership in this organization',
            );
        }

        return {
            isOwner: access.isOwner,
            permissions: access.isOwner ? ALL_PERMISSIONS : access.permissions,
        };
    }

    async createOrganization(userId: string, dto: CreateOrganizationDto) {
        const officeAddress = dto.officeAddress?.trim();

        return this.prisma.db.transaction(async (tx) => {
            const organization = await tx.orm.public.Organization.create({
                name: dto.name.trim(),
                ownerId: userId,
                officeAddress: officeAddress ? officeAddress : null,
                billingPhone: dto.billingPhone.trim(),
                billingEmail: dto.billingEmail.trim().toLowerCase(),
                billingAddress: dto.billingAddress.trim(),
                status: 'ACTIVE',
            });

            await tx.orm.public.OrganizationMember.create({
                organizationId: organization.id,
                userId,
                isOwner: true,
                status: 'ACTIVE',
            });

            return organization;
        });
    }

    async getCurrentOrganization(organizationId: string) {
        const organization =
            await this.prisma.db.orm.public.Organization.where({
                id: organizationId,
            }).first();

        if (!organization) {
            throw new NotFoundException('Organization not found');
        }

        return organization;
    }

    async updateOrganization(
        organizationId: string,
        userId: string,
        dto: UpdateOrganizationDto,
    ) {
        const organization = await this.getCurrentOrganization(organizationId);

        if (organization.ownerId !== userId) {
            throw new ForbiddenException(
                'Only organization owners can update organization details',
            );
        }

        const data: {
            name?: string;
            officeAddress?: string | null;
            billingPhone?: string;
            billingEmail?: string;
            billingAddress?: string;
        } = {};

        if (dto.name !== undefined) {
            data.name = dto.name.trim();
        }

        if (dto.officeAddress !== undefined) {
            const officeAddress = dto.officeAddress?.trim();
            data.officeAddress = officeAddress ? officeAddress : null;
        }

        if (dto.billingPhone !== undefined) {
            data.billingPhone = dto.billingPhone.trim();
        }

        if (dto.billingEmail !== undefined) {
            data.billingEmail = dto.billingEmail.trim().toLowerCase();
        }

        if (dto.billingAddress !== undefined) {
            data.billingAddress = dto.billingAddress.trim();
        }

        if (Object.keys(data).length === 0) {
            throw new BadRequestException('No organization fields to update');
        }

        return this.prisma.db.orm.public.Organization.where({
            id: organization.id,
        }).update(data);
    }

    async listMembers(organizationId: string, query: ListMembersDto) {
        const { page = 1, limit = 10, search } = query;
        const offset = (page - 1) * limit;

        let membersQuery = this.prisma.db.orm.public.OrganizationMember.where(
            {
                organizationId,
            },
        );

        if (search?.trim()) {
            const term = search.trim();
            membersQuery = membersQuery.where((member) =>
                member.user.some((user) =>
                    or(
                        tenantNameSearchCondition(user, term),
                        user.phone.ilike(`%${term}%`),
                    ),
                ),
            );
        }

        const [members, total] = await Promise.all([
            membersQuery
                .orderBy((member) => member.createdAt.desc())
                .offset(offset)
                .limit(limit)
                .all(),
            membersQuery.aggregate((aggregate) => ({
                total: aggregate.count(),
            })),
        ]);

        const data = await Promise.all(
            members.map(async (member) => {
                const [user, permissionRows] = await Promise.all([
                    this.prisma.db.orm.public.User.where({
                        id: member.userId,
                    }).first(),
                    this.prisma.db.orm.public.OrganizationMemberPermission.where(
                        {
                            memberId: member.id,
                        },
                    ).all(),
                ]);

                return {
                    id: member.id,
                    organizationId: member.organizationId,
                    userId: member.userId,
                    isOwner: member.isOwner,
                    status: member.status,
                    createdAt: member.createdAt,
                    updatedAt: member.updatedAt,
                    user: user
                        ? {
                              id: user.id,
                              email: user.email,
                              firstName: user.firstName,
                              lastName: user.lastName,
                              phone: user.phone,
                              status: user.status,
                          }
                        : null,
                    permissions: permissionRows.map((p) => p.permission),
                };
            }),
        );

        const totalCount = Number(total.total);
        const totalPages = Math.ceil(totalCount / limit);

        return {
            data,
            pagination: {
                page,
                limit,
                total: totalCount,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        };
    }

    async addMember(organizationId: string, dto: AddMemberDto) {
        const email = dto.email.trim().toLowerCase();

        const organization = await this.getCurrentOrganization(organizationId);

        let existingUser = await this.prisma.db.orm.public.User.where({
            email,
        }).first();

        if (existingUser) {
            const existingMembership =
                await this.prisma.db.orm.public.OrganizationMember.where({
                    organizationId,
                    userId: existingUser.id,
                }).first();

            if (existingMembership) {
                throw new ConflictException(
                    'User is already a member of this organization',
                );
            }
        } else {
            if (!dto.password || !dto.firstName?.trim() || !dto.lastName?.trim()) {
                throw new BadRequestException(
                    'firstName, lastName, and password are required when creating a new user',
                );
            }
        }

        const passwordHash = existingUser
            ? null
            : await argon2.hash(dto.password!);

        const { member, user } = await this.prisma.db.transaction(
            async (tx) => {
                const memberUser =
                    existingUser ??
                    (await tx.orm.public.User.create({
                        email,
                        passwordHash: passwordHash!,
                        firstName: dto.firstName!.trim(),
                        lastName: dto.lastName!.trim(),
                        address: dto.address?.trim() ?? '',
                        phone: dto.phone?.trim() ?? '',
                        passwordUpdatedAt: Temporal.Now.instant(),
                    }));

                const createdMember =
                    await tx.orm.public.OrganizationMember.create({
                        organizationId,
                        userId: memberUser.id,
                        isOwner: false,
                        status: 'ACTIVE',
                    });

                for (const permission of dto.permissions) {
                    await tx.orm.public.OrganizationMemberPermission.create({
                        memberId: createdMember.id,
                        permission,
                    });
                }

                return { member: createdMember, user: memberUser };
            },
        );

        await this.permissionCache.invalidate(organizationId, user.id);

        return {
            id: member.id,
            organizationId: member.organizationId,
            userId: member.userId,
            isOwner: member.isOwner,
            status: member.status,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                phone: user.phone,
                status: user.status,
            },
            permissions: dto.permissions,
        };
    }

    async updateMemberPermissions(
        organizationId: string,
        memberId: string,
        dto: UpdateMemberPermissionsDto,
    ) {
        const member = await this.prisma.db.orm.public.OrganizationMember.where(
            {
                id: memberId,
                organizationId,
            },
        ).first();

        if (!member) {
            throw new NotFoundException('Organization member not found');
        }

        if (member.isOwner) {
            throw new ForbiddenException(
                'Cannot modify permissions of an organization owner',
            );
        }

        if (member.status !== 'ACTIVE') {
            throw new ForbiddenException(
                'Cannot modify permissions of an inactive member',
            );
        }

        await this.prisma.db.transaction(async (tx) => {
            await tx.orm.public.OrganizationMemberPermission.where({
                memberId: member.id,
            }).deleteAll();

            for (const permission of dto.permissions) {
                await tx.orm.public.OrganizationMemberPermission.create({
                    memberId: member.id,
                    permission,
                });
            }
        });

        await this.permissionCache.invalidate(organizationId, member.userId);

        return {
            id: member.id,
            organizationId: member.organizationId,
            userId: member.userId,
            isOwner: member.isOwner,
            status: member.status,
            permissions: dto.permissions,
        };
    }

    async updateMemberStatus(
        organizationId: string,
        actorUserId: string,
        memberId: string,
        dto: UpdateMemberStatusDto,
    ) {
        const member = await this.prisma.db.orm.public.OrganizationMember.where(
            {
                id: memberId,
                organizationId,
            },
        ).first();

        if (!member) {
            throw new NotFoundException('Organization member not found');
        }

        if (member.isOwner) {
            throw new ForbiddenException(
                'Cannot change status of an organization owner',
            );
        }

        if (member.userId === actorUserId) {
            throw new BadRequestException(
                'You cannot change your own membership status',
            );
        }

        const updated =
            await this.prisma.db.orm.public.OrganizationMember.where({
                id: member.id,
            }).update({
                status: dto.status,
            });

        await this.permissionCache.invalidate(organizationId, member.userId);

        return updated;
    }

    async removeMember(
        organizationId: string,
        actorUserId: string,
        memberId: string,
    ) {
        const member = await this.prisma.db.orm.public.OrganizationMember.where(
            {
                id: memberId,
                organizationId,
            },
        ).first();

        if (!member) {
            throw new NotFoundException('Organization member not found');
        }

        if (member.isOwner) {
            throw new ForbiddenException(
                'Cannot remove an organization owner',
            );
        }

        if (member.userId === actorUserId) {
            throw new BadRequestException(
                'You cannot remove your own membership',
            );
        }

        await this.prisma.db.transaction(async (tx) => {
            await tx.orm.public.OrganizationMemberPermission.where({
                memberId: member.id,
            }).deleteAll();

            await tx.orm.public.OrganizationMember.where({
                id: member.id,
            }).delete();
        });

        await this.permissionCache.invalidate(organizationId, member.userId);

        return {
            id: member.id,
            organizationId: member.organizationId,
            userId: member.userId,
        };
    }
}
