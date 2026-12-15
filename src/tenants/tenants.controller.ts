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
import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';
import { ListTenantDocumentsDto } from './dto/list-tenant-documents.dto';
import { SearchTenantsDto } from './dto/search-tenants.dto';
import * as authenticatedUserType from '@/common/types/authenticated-user.type';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Tenants')
@ApiBearerAuth('access-token')
@Controller({
  path: 'tenants',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post()
  @RequirePermissions(Permission.TENANTS_WRITE)
  @ApiOperation({ summary: 'Create a tenant for the authenticated manager' })
  create(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: CreateTenantDto,
  ) {
    return this.tenantsService.create(user.organizationId, dto);
  }

  @Get()
  @RequirePermissions(Permission.TENANTS_READ)
  @ApiOperation({
    summary: 'List all tenants belonging to the authenticated manager',
  })
  findAll(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: ListTenantsDto,
  ) {
    return this.tenantsService.findAll(user.organizationId, query);
  }

  @Get('search')
  @RequirePermissions(Permission.TENANTS_READ)
  @ApiOperation({
    summary:
      'Search tenants by first name, last name, or phone (case-insensitive partial match)',
  })
  search(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: SearchTenantsDto,
  ) {
    return this.tenantsService.search(user.organizationId, query);
  }

  @Get(':id/documents')
  @RequirePermissions(Permission.TENANTS_READ, Permission.DOCUMENTS_READ)
  @ApiOperation({
    summary: "List a tenant's invoices and receipts with document summaries",
  })
  @ApiParam({ name: 'id', example: 'tenant-uuid' })
  listDocuments(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenantId: string,
    @Query() query: ListTenantDocumentsDto,
  ) {
    return this.tenantsService.listDocuments(
      user.organizationId,
      tenantId,
      query,
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.TENANTS_READ)
  @ApiOperation({
    summary: 'Get one tenant belonging to the authenticated manager',
  })
  @ApiParam({ name: 'id', example: 'tenant-uuid' })
  findOne(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenantId: string,
  ) {
    return this.tenantsService.findOne(user.organizationId, tenantId);
  }

  @Patch(':id')
  @RequirePermissions(Permission.TENANTS_WRITE)
  @ApiOperation({ summary: 'Update tenant details' })
  @ApiParam({ name: 'id', example: 'tenant-uuid' })
  update(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenantId: string,
    @Body() dto: UpdateTenantDto,
  ) {
    return this.tenantsService.update(user.organizationId, tenantId, dto);
  }

  @Delete(':id')
  @RequirePermissions(Permission.TENANTS_WRITE)
  @ApiOperation({
    summary: 'Archive a tenant instead of physically deleting the record',
  })
  @ApiParam({ name: 'id', example: 'tenant-uuid' })
  archive(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') tenantId: string,
  ) {
    return this.tenantsService.archive(user.organizationId, tenantId);
  }
}
