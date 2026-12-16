import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateMemberStatusDto {
    @ApiProperty({ example: 'INACTIVE', enum: ['ACTIVE', 'INACTIVE'] })
    @IsIn(['ACTIVE', 'INACTIVE'])
    status: 'ACTIVE' | 'INACTIVE';
}
