import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class ListReceiptsDto {
  @ApiProperty({
    example: '2026-12-01',
    description: 'Issued date from (inclusive)',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiProperty({
    example: '2026-12-07',
    description: 'Issued date to (inclusive)',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiProperty({
    example: 'QHX4910LK7',
    description:
      'Search by receipt number or tenant first/last name (partial match)',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({
    example: '0b8f7c1e-2d3a-4b5c-9d8e-7f6a5b4c3d2e',
    description:
      'Filter receipts by the invoice they are allocated to (allocation invoice, or the payment invoice for unallocated receipts)',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @ApiProperty({
    example: 1,
    description: 'Page number',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number;

  @ApiProperty({
    example: 10,
    description: 'Number of items per page',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number;
}
