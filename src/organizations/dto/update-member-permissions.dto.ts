import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsIn } from 'class-validator';

import { ALL_PERMISSIONS, Permission } from '@/common/constants/permissions';

export class UpdateMemberPermissionsDto {
    @ApiProperty({
        example: ['properties:read', 'invoices:read', 'invoices:write'],
        enum: ALL_PERMISSIONS,
        isArray: true,
    })
    @IsArray()
    @ArrayUnique()
    @IsIn(ALL_PERMISSIONS, { each: true })
    permissions: Permission[];
}
