import {
  Body,
  Controller,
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
import { TenanciesService } from './tenancies.service';
import { AssignTenantDto } from './dto/assign-tenant.dto';
import { ListTenanciesDto } from './dto/list-tenancies.dto';
import { UnassignTenantDto } from './dto/unassign-tenant.dto';
import { UpdateTenancyNotesDto } from './dto/update-tenancy-notes.dto';
import * as authenticatedUserType from '../common/types/authenticated-user.type';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Tenancies')
@ApiBearerAuth('access-token')
@Controller({
  path: 'tenancies',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class TenanciesController {
  constructor(private readonly tenanciesService: TenanciesService) {}

  @Post()
  @RequirePermissions(Permission.TENANCIES_WRITE)
  @ApiOperation({ summary: 'Assign a tenant to a property unit' })
  assign(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: AssignTenantDto,
  ) {
    return this.tenanciesService.assign(user.organizationId, dto);
  }

  @Get()
  @RequirePermissions(Permission.TENANCIES_READ)
  @ApiOperation({ summary: 'List active and historical tenancies' })
  findAll(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: ListTenanciesDto,
  ) {
    return this.tenanciesService.findAll(user.organizationId, query);
  }

  @Get(':id')
  @RequirePermissions(Permission.TENANCIES_READ)
  @ApiOperation({ summary: 'Get a single tenancy' })
  @ApiParam({ name: 'id', example: 'tenancy-uuid' })
  findOne(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenancyId: string,
  ) {
    return this.tenanciesService.findOne(user.organizationId, tenancyId);
  }

  @Patch(':id/notes')
  @RequirePermissions(Permission.TENANCIES_WRITE)
  @ApiOperation({ summary: 'Update the notes of a tenancy' })
  @ApiParam({ name: 'id', example: 'tenancy-uuid' })
  updateNotes(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenancyId: string,
    @Body() dto: UpdateTenancyNotesDto,
  ) {
    return this.tenanciesService.updateNotes(
      user.organizationId,
      tenancyId,
      dto.notes,
    );
  }

  @Patch(':id/unassign')
  @RequirePermissions(Permission.TENANCIES_WRITE)
  @ApiOperation({ summary: 'End an active tenancy' })
  @ApiParam({ name: 'id', example: 'tenancy-uuid' })
  unassign(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenancyId: string,
    @Body() dto: UnassignTenantDto,
  ) {
    return this.tenanciesService.unassign(
      user.organizationId,
      tenancyId,
      dto.endDate,
    );
  }
}
