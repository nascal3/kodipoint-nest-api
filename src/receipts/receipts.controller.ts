import {
  Controller,
  Get,
  Param,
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
import * as authenticatedUserType from '@/common/types/authenticated-user.type';

import { ListReceiptsDto } from './dto/list-receipts.dto';
import { ReceiptsService } from './receipts.service';

@ApiTags('Receipts')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'receipts',
  version: '1',
})
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Post('payment/:paymentId')
  @RequirePermissions(Permission.RECEIPTS_WRITE)
  @ApiOperation({
    summary: 'Create a receipt for a successful payment',
  })
  @ApiParam({
    name: 'paymentId',
    description: 'Payment ID',
    example: 'payment-uuid',
  })
  createForPayment(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.receiptsService.createForPayment(user.organizationId, paymentId);
  }

  @Get()
  @RequirePermissions(Permission.RECEIPTS_READ)
  @ApiOperation({
    summary: 'List manager receipts',
  })
  findAll(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Query() query: ListReceiptsDto,
  ) {
    return this.receiptsService.findAll(user.organizationId, query);
  }

  @Get('payment/:paymentId')
  @RequirePermissions(Permission.RECEIPTS_READ)
  @ApiOperation({
    summary: 'Get receipt by payment',
  })
  @ApiParam({
    name: 'paymentId',
    description: 'Payment ID',
    example: 'payment-uuid',
  })
  findByPayment(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.receiptsService.findByPayment(user.organizationId, paymentId);
  }

  @Get(':id')
  @RequirePermissions(Permission.RECEIPTS_READ)
  @ApiOperation({
    summary: 'Get one receipt',
  })
  @ApiParam({
    name: 'id',
    description: 'Receipt ID',
    example: 'receipt-uuid',
  })
  findOne(
    @CurrentUser() user: authenticatedUserType.AuthenticatedUser,
    @Param('id') receiptId: string,
  ) {
    return this.receiptsService.findOne(user.organizationId, receiptId);
  }
}
