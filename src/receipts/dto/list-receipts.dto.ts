import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class ListReceiptsDto {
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
