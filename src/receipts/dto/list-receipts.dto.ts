import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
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
