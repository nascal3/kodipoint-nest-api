import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { SortOrder } from '@/reports/dto/pagination.dto';

export enum TenantDocumentType {
  ALL = 'ALL',
  INVOICE = 'INVOICE',
  RECEIPT = 'RECEIPT',
}

export enum TenantDocumentOrderBy {
  CREATED_AT = 'createdAt',
  ISSUED_AT = 'issuedAt',
  DOCUMENT_NUMBER = 'documentNumber',
}

export class ListTenantDocumentsDto {
  @ApiPropertyOptional({
    enum: TenantDocumentType,
    default: TenantDocumentType.ALL,
    description: 'Filter by document type',
  })
  @IsOptional()
  @IsEnum(TenantDocumentType)
  documentType?: TenantDocumentType = TenantDocumentType.ALL;

  @ApiPropertyOptional({
    example: 'INV-2026',
    description: 'Case-insensitive partial match against the document number',
  })
  @IsOptional()
  @IsString()
  documentNumber?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Filter by document issue date from (inclusive)',
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Filter by document issue date to (inclusive)',
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({
    enum: TenantDocumentOrderBy,
    default: TenantDocumentOrderBy.CREATED_AT,
    description: 'Field used to order the documents',
  })
  @IsOptional()
  @IsEnum(TenantDocumentOrderBy)
  orderBy: TenantDocumentOrderBy = TenantDocumentOrderBy.CREATED_AT;

  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.DESC,
    description: 'Document ordering direction',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder: SortOrder = SortOrder.DESC;

  @ApiProperty({ required: false, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiProperty({ required: false, default: 10, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;
}
