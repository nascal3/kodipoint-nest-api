import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiTags,
} from '@nestjs/swagger';

import { Permission } from '@/common/constants/permissions';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermissions } from '@/common/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/common/guards/permissions.guard';
import * as authenticatedUserType from '@/common/types/authenticated-user.type';

import { AddMemberDto } from './dto/add-member.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { ListMembersDto } from './dto/list-members.dto';
import { UpdateMemberPermissionsDto } from './dto/update-member-permissions.dto';
import { UpdateMemberStatusDto } from './dto/update-member-status.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@ApiBearerAuth('access-token')
@Controller({
    path: 'organizations',
    version: '1',
})
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationsController {
    constructor(
        private readonly organizationsService: OrganizationsService,
    ) {}

    @Post()
    @ApiOperation({ summary: 'Create a new organization' })
    createOrganization(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Body() dto: CreateOrganizationDto,
    ) {
        return this.organizationsService.createOrganization(user.id, dto);
    }

    @Get('current')
    @ApiOperation({ summary: 'Get the current active organization' })
    getCurrentOrganization(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    ) {
        return this.organizationsService.getCurrentOrganization(
            user.organizationId,
        );
    }

    @Patch('current')
    @RequirePermissions(Permission.ORGANIZATIONS_MANAGE)
    @ApiOperation({
        summary:
            'Update the current organization profile, office address, and billing details (owner only)',
    })
    updateCurrentOrganization(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Body() dto: UpdateOrganizationDto,
    ) {
        return this.organizationsService.updateOrganization(
            user.organizationId,
            user.id,
            dto,
        );
    }

    @Get('permissions')
    @RequirePermissions(Permission.MEMBERS_READ)
    @ApiOperation({
        summary: 'List all available permissions and preset role templates',
    })
    getPermissionsCatalog() {
        return this.organizationsService.getPermissionsCatalog();
    }

    @Get('members/me')
    @ApiOperation({
        summary: 'Get the current member permissions in the active organization',
    })
    getCurrentMemberPermissions(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    ) {
        return this.organizationsService.getCurrentMemberPermissions(
            user.organizationId,
            user.id,
        );
    }

    @Get('members')
    @RequirePermissions(Permission.MEMBERS_READ)
    @ApiOperation({
        summary: 'List members in the active organization and their permissions',
    })
    listMembers(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Query() query: ListMembersDto,
    ) {
        return this.organizationsService.listMembers(user.organizationId, query);
    }

    @Post('members')
    @RequirePermissions(Permission.MEMBERS_MANAGE)
    @ApiOperation({
        summary:
            'Add an existing or new user to the organization with initial permissions',
    })
    addMember(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Body() dto: AddMemberDto,
    ) {
        return this.organizationsService.addMember(user.organizationId, dto);
    }

    @Patch('members/:memberId/permissions')
    @RequirePermissions(Permission.MEMBERS_MANAGE)
    @ApiOperation({ summary: 'Update a member permissions in the organization' })
    @ApiParam({ name: 'memberId', example: 'member-uuid' })
    updateMemberPermissions(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Param('memberId') memberId: string,
        @Body() dto: UpdateMemberPermissionsDto,
    ) {
        return this.organizationsService.updateMemberPermissions(
            user.organizationId,
            memberId,
            dto,
        );
    }

    @Patch('members/:memberId/status')
    @RequirePermissions(Permission.MEMBERS_MANAGE)
    @ApiOperation({ summary: 'Activate or deactivate an organization member' })
    @ApiParam({ name: 'memberId', example: 'member-uuid' })
    updateMemberStatus(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Param('memberId') memberId: string,
        @Body() dto: UpdateMemberStatusDto,
    ) {
        return this.organizationsService.updateMemberStatus(
            user.organizationId,
            user.id,
            memberId,
            dto,
        );
    }

    @Delete('members/:memberId')
    @RequirePermissions(Permission.MEMBERS_MANAGE)
    @ApiOperation({
        summary:
            'Remove a member from the organization and revoke all their permissions',
    })
    @ApiParam({ name: 'memberId', example: 'member-uuid' })
    removeMember(
        @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
        @Param('memberId') memberId: string,
    ) {
        return this.organizationsService.removeMember(
            user.organizationId,
            user.id,
            memberId,
        );
    }
}
