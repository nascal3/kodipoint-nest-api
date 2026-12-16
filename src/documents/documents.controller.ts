import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { Permission } from '@/common/constants/permissions';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermissions } from '@/common/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import * as authenticatedUserType from '@/common/types/authenticated-user.type';

import { DocumentsService } from './documents.service';
import { SendDocumentDto } from './dto/send-document.dto';
import { SendTenantMessageDto } from './dto/send-tenant-message.dto';
import { BulkSendTenantMessageDto } from './dto/bulk-send-tenant-message.dto';
import { BulkSendDocumentsDto } from './dto/bulk-send-documents.dto';

@ApiTags('Documents')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'documents',
  version: '1',
})
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  /* ========================== INVOICES ============================ */

  @Get('invoices/:invoiceId/pdf')
  @RequirePermissions(Permission.DOCUMENTS_READ)
  @ApiOperation({ summary: 'Download an invoice PDF' })
  @ApiParam({ name: 'invoiceId', example: 'invoice-uuid' })
  async downloadInvoicePdf(
    @CurrentUser()
    user: authenticatedUserType.AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
    @Res() res: Response,
  ): Promise<void> {
    const doc = await this.documentsService.generateInvoicePdf(
      user.organizationId,
      invoiceId,
    );

    res.set({
      'Content-Type': doc.contentType,
      'Content-Disposition': `attachment; filename="${doc.filename}"`,
      'Content-Length': String(doc.buffer.length),
    });
    res.end(doc.buffer);
  }

  @Post('invoices/:invoiceId/pdf/email')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({ summary: 'Email an invoice PDF to the tenant' })
  @ApiParam({ name: 'invoiceId', example: 'invoice-uuid' })
  emailInvoicePdf(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: SendDocumentDto,
  ) {
    return this.documentsService.emailInvoicePdf(user.organizationId, invoiceId, dto);
  }

  @Post('invoices/:invoiceId/pdf/sms')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({
    summary: 'Send SMS notification about an invoice PDF to the tenant',
  })
  @ApiParam({ name: 'invoiceId', example: 'invoice-uuid' })
  smsInvoicePdf(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: SendDocumentDto,
  ) {
    return this.documentsService.smsInvoicePdf(user.organizationId, invoiceId, dto);
  }

  @Post('invoices/bulk-send')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({
    summary: 'Queue bulk invoice PDF delivery by email and/or SMS',
  })
  bulkSendInvoices(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: BulkSendDocumentsDto,
  ) {
    return this.documentsService.bulkSendInvoices(user.organizationId, dto);
  }

  /* ========================== RECEIPTS ============================ */

  @Get('receipts/:receiptId/pdf')
  @RequirePermissions(Permission.DOCUMENTS_READ)
  @ApiOperation({ summary: 'Download a receipt PDF' })
  @ApiParam({ name: 'receiptId', example: 'receipt-uuid' })
  async downloadReceiptPdf(
    @CurrentUser()
    user: authenticatedUserType.AuthenticatedUser,
    @Param('receiptId') receiptId: string,
    @Res() res: Response,
  ): Promise<void> {
    const doc = await this.documentsService.generateReceiptPdf(
      user.organizationId,
      receiptId,
    );

    res.set({
      'Content-Type': doc.contentType,
      'Content-Disposition': `attachment; filename="${doc.filename}"`,
      'Content-Length': String(doc.buffer.length),
    });
    res.end(doc.buffer);
  }

  @Post('receipts/:receiptId/pdf/email')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({ summary: 'Email a receipt PDF to the tenant' })
  @ApiParam({ name: 'receiptId', example: 'receipt-uuid' })
  emailReceiptPdf(
    @CurrentUser()
    user: authenticatedUserType.AuthenticatedUser,
    @Param('receiptId') receiptId: string,
    @Body() dto: SendDocumentDto,
  ) {
    return this.documentsService.emailReceiptPdf(user.organizationId, receiptId, dto);
  }

  @Post('receipts/:receiptId/pdf/sms')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({
    summary: 'Send SMS notification about a receipt PDF to the tenant',
  })
  @ApiParam({ name: 'receiptId', example: 'receipt-uuid' })
  smsReceiptPdf(
    @CurrentUser()
    user: authenticatedUserType.AuthenticatedUser,
    @Param('receiptId') receiptId: string,
    @Body() dto: SendDocumentDto,
  ) {
    return this.documentsService.smsReceiptPdf(user.organizationId, receiptId, dto);
  }

  @Post('receipts/bulk-send')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({
    summary: 'Queue bulk receipt PDF delivery by email and/or SMS',
  })
  bulkSendReceipts(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: BulkSendDocumentsDto,
  ) {
    return this.documentsService.bulkSendReceipts(user.organizationId, dto);
  }

  /* ========================== TENANT MESSAGES ============================ */

  @Post('send-tenant-message')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({ summary: 'Send a message to a tenant via email, SMS, or both' })
  sendTenantMessage(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Body() dto: SendTenantMessageDto,
  ) {
    return this.documentsService.sendTenantMessage(dto);
  }

  @Post('send-tenant-message/bulk')
  @RequirePermissions(Permission.DOCUMENTS_WRITE)
  @ApiOperation({
    summary: 'Send a message to multiple recipients via email, SMS, or both',
  })
  sendBulkTenantMessage(@Body() dto: BulkSendTenantMessageDto) {
    return this.documentsService.sendBulkTenantMessage(dto);
  }
}
