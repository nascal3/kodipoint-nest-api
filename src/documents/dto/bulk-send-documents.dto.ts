import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsString,
} from 'class-validator';

import { InvoiceDeliveryChannel } from '@/invoices/dto/send-invoice.dto';

export class BulkSendDocumentsDto {
  @ApiProperty({
    example: ['invoice-uuid-1', 'invoice-uuid-2'],
    type: [String],
    description:
      'IDs of the documents to send (invoice IDs for the invoices endpoint, receipt IDs for the receipts endpoint)',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  documentIds: string[];

  @ApiProperty({
    example: ['EMAIL', 'SMS'],
    description: 'Delivery channels',
    enum: InvoiceDeliveryChannel,
    isArray: true,
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(InvoiceDeliveryChannel, {
    each: true,
  })
  channels: InvoiceDeliveryChannel[];
}
