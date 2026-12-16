import { Controller, Get, Param, UseGuards } from '@nestjs/common';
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
import * as authenticatedUserType from '@/common/types/authenticated-user.type';

import { PaymentAllocationsService } from './payment-allocations.service';

@ApiTags('Payment Allocations')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'payment-allocations',
  version: '1',
})
export class PaymentAllocationsController {
  constructor(private readonly allocationsService: PaymentAllocationsService) {}

  @Get('payment/:paymentId')
  @RequirePermissions(Permission.PAYMENT_ALLOCATIONS_READ)
  @ApiOperation({ summary: 'Get payment allocations for a specific payment' })
  @ApiParam({ name: 'paymentId', example: 'payment-uuid' })
  findByPayment(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.allocationsService.findByPayment(user.organizationId, paymentId);
  }

  @Get('invoice/:invoiceId')
  @RequirePermissions(Permission.PAYMENT_ALLOCATIONS_READ)
  @ApiOperation({ summary: 'Get payment allocations for a specific invoice' })
  @ApiParam({ name: 'invoiceId', example: 'invoice-uuid' })
  findByInvoice(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
  ) {
    return this.allocationsService.findByInvoice(user.organizationId, invoiceId);
  }
}
