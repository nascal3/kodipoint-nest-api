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
import { PropertiesService } from './properties.service';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { ListPropertiesDto } from './dto/list-properties.dto';
import { ListPropertyTenantsDto } from './dto/list-property-tenants.dto';
import * as authenticatedUserType from '../common/types/authenticated-user.type';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Properties')
@ApiBearerAuth('access-token')
@Controller({
  path: 'properties',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class PropertiesController {
  constructor(private readonly propertiesService: PropertiesService) {}

  @Post()
  @RequirePermissions(Permission.PROPERTIES_WRITE)
  @ApiOperation({ summary: 'Create a new property' })
  create(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: CreatePropertyDto,
  ) {
    return this.propertiesService.create(user.organizationId, dto);
  }

  @Get()
  @RequirePermissions(Permission.PROPERTIES_READ)
  @ApiOperation({
    summary:
      'List properties for the authenticated manager with optional filters',
  })
  findAll(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: ListPropertiesDto,
  ) {
    return this.propertiesService.findAll(user.organizationId, query);
  }

  @Get('portfolio-occupancy')
  @RequirePermissions(Permission.PROPERTIES_READ)
  @ApiOperation({ summary: 'Get portfolio occupancy statistics' })
  getPortfolioOccupancy(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
  ) {
    return this.propertiesService.getPortfolioOccupancy(user.organizationId);
  }

  @Get(':id/tenants')
  @RequirePermissions(Permission.PROPERTIES_READ, Permission.TENANTS_READ)
  @ApiOperation({
    summary: 'List active tenants for a property with pagination and search',
  })
  @ApiParam({ name: 'id', example: 'property-uuid' })
  findTenants(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') propertyId: string,
    @Query() query: ListPropertyTenantsDto,
  ) {
    return this.propertiesService.findTenants(
      user.organizationId,
      propertyId,
      query,
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.PROPERTIES_READ)
  @ApiOperation({ summary: 'Get a single property by ID' })
  @ApiParam({ name: 'id', example: 'property-uuid' })
  findOne(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') propertyId: string,
  ) {
    return this.propertiesService.findOne(user.organizationId, propertyId);
  }

  @Patch(':id')
  @RequirePermissions(Permission.PROPERTIES_WRITE)
  @ApiOperation({ summary: 'Update a property' })
  @ApiParam({ name: 'id', example: 'property-uuid' })
  update(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') propertyId: string,
    @Body() dto: UpdatePropertyDto,
  ) {
    return this.propertiesService.update(user.organizationId, propertyId, dto);
  }

  @Delete(':id')
  @RequirePermissions(Permission.PROPERTIES_WRITE)
  @ApiOperation({ summary: 'Archive a property' })
  @ApiParam({ name: 'id', example: 'property-uuid' })
  archive(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') propertyId: string,
  ) {
    return this.propertiesService.archive(user.organizationId, propertyId);
  }
}
