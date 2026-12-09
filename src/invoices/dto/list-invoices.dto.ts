import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationDto } from '@/reports/dto/pagination.dto';
import { InvoiceType } from './create-invoice.dto';

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  CANCELLED = 'CANCELLED',
}

export class ListInvoicesDto extends PaginationDto {
  @ApiProperty({
    example: 'ISSUED',
    description: 'Invoice status',
    required: false,
  })
  @IsOptional()
  @IsString()
  status?: InvoiceStatus;

  @ApiProperty({
    example: 'DEPOSIT',
    description: 'Invoice type',
    required: false,
    enum: InvoiceType,
  })
  @IsOptional()
  @IsEnum(InvoiceType)
  type?: InvoiceType;

  @ApiProperty({
    example: 'INV-2026',
    description:
      'Search by invoice number or tenant first/last name (partial match)',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Property ID',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Tenant ID',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiProperty({
    example: '2023-01-01',
    description: 'Invoice date from',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiProperty({
    example: '2023-01-01',
    description: 'Invoice date to',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

}
