import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export enum InvoiceType {
  RENTAL = 'RENTAL',
  DEPOSIT = 'DEPOSIT',
}

export class CreateInvoiceItemDto {
  @ApiProperty({
    example: 'Agency fees',
    description: 'Invoice item description',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Item quantity',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  quantity?: number;

  @ApiProperty({
    example: 3000,
    description: 'Amount charged per item quantity',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  unitAmount: number;
}

export class CreateInvoiceDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Tenancy ID',
  })
  @IsUUID()
  tenancyId: string;

  @ApiProperty({
    example: '2023-07-01',
    description: 'Invoice issue date',
  })
  @IsDateString()
  issueDate: string;

  @ApiProperty({
    example: '2023-07-15',
    description: 'Invoice due date',
  })
  @IsDateString()
  dueDate: string;

  @ApiProperty({
    example: 'Notes about the invoice',
    description: 'Invoice notes',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    enum: InvoiceType,
    default: InvoiceType.RENTAL,
    description: 'Invoice type',
  })
  @IsOptional()
  @IsEnum(InvoiceType)
  type?: InvoiceType;

  @ApiPropertyOptional({
    type: [CreateInvoiceItemDto],
    description:
      'Custom invoice items. Required when type is DEPOSIT; only supported for deposit invoices',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items?: CreateInvoiceItemDto[];
}
