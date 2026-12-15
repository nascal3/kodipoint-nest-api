import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    ArrayUnique,
    IsArray,
    IsEmail,
    IsIn,
    IsOptional,
    IsString,
    MinLength,
} from 'class-validator';

import { ALL_PERMISSIONS, Permission } from '@/common/constants/permissions';

export class AddMemberDto {
    @ApiProperty({ example: 'staff@example.com' })
    @IsEmail()
    email: string;

    @ApiPropertyOptional({
        example: 'Jane',
        description: 'Required when creating a new user account',
    })
    @IsOptional()
    @IsString()
    firstName?: string;

    @ApiPropertyOptional({
        example: 'Doe',
        description: 'Required when creating a new user account',
    })
    @IsOptional()
    @IsString()
    lastName?: string;

    @ApiPropertyOptional({
        example: 'StrongPassword123!',
        minLength: 8,
        description: 'Required when creating a new user account',
    })
    @IsOptional()
    @IsString()
    @MinLength(8)
    password?: string;

    @ApiPropertyOptional({ example: '+254700000000' })
    @IsOptional()
    @IsString()
    phone?: string;

    @ApiPropertyOptional({ example: 'Nairobi, Kenya' })
    @IsOptional()
    @IsString()
    address?: string;

    @ApiProperty({
        example: ['properties:read', 'tenants:read'],
        enum: ALL_PERMISSIONS,
        isArray: true,
    })
    @IsArray()
    @ArrayUnique()
    @IsIn(ALL_PERMISSIONS, { each: true })
    permissions: Permission[];
}
