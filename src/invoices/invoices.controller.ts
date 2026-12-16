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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Permission } from '@/common/constants/permissions';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermissions } from '@/common/decorators/require-permissions.decorator';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { ListInvoicesDto } from './dto/list-invoices.dto';
import { SendInvoiceDto } from './dto/send-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { InvoicesService } from './invoices.service';
import * as authenticatedUserType from '@/common/types/authenticated-user.type';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';

@ApiTags('Invoices')
@ApiBearerAuth('access-token')
@Controller({
  path: 'invoices',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post('preview')
  @RequirePermissions(Permission.INVOICES_READ)
  @ApiOperation({
    summary: 'Preview the invoice calculation without creating it',
  })
  preview(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoicesService.preview(user.organizationId, dto);
  }

  @Post()
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Create an invoice for an active tenancy' })
  create(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoicesService.create(user.organizationId, dto);
  }

  @Get()
  @RequirePermissions(Permission.INVOICES_READ)
  @ApiOperation({ summary: 'List invoices owned by the authenticated manager' })
  findAll(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: ListInvoicesDto,
  ) {
    return this.invoicesService.findAll(user.organizationId, query);
  }

  @Get(':id')
  @RequirePermissions(Permission.INVOICES_READ)
  @ApiOperation({ summary: 'Get one invoice with line items and payments' })
  findOne(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') invoiceId: string,
  ) {
    return this.invoicesService.findOne(user.organizationId, invoiceId);
  }

  @Patch(':id')
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Edit a draft invoice' })
  update(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') invoiceId: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.invoicesService.update(user.organizationId, invoiceId, dto);
  }

  @Post(':id/cancel')
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Cancel an invoice' })
  cancel(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') invoiceId: string,
  ) {
    return this.invoicesService.cancel(user.organizationId, invoiceId);
  }

  @Post(':id/send')
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Queue invoice delivery by email and/or SMS' })
  send(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') invoiceId: string,
    @Body() dto: SendInvoiceDto,
  ) {
    return this.invoicesService.queueDelivery(
      user.organizationId,
      invoiceId,
      dto,
    );
  }
}
