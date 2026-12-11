import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

import { PaginationDto } from '@/reports/dto/pagination.dto';

export class ListPropertyTenantsDto extends PaginationDto {
  @ApiProperty({
    required: false,
    description:
      'Case-insensitive partial match against tenant first name, last name, or phone number',
    example: 'grace',
  })
  @IsOptional()
  @IsString()
  search?: string;
}
