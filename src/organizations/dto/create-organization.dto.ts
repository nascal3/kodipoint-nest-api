import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateOrganizationDto {
    @ApiProperty({ example: 'Acme Properties' })
    @IsString()
    @IsNotEmpty()
    name!: string;

    @ApiPropertyOptional({
        example: 'Nairobi, Kenya',
        nullable: true,
        description: 'Physical office address of the organization',
    })
    @IsOptional()
    @IsString()
    officeAddress?: string | null;

    @ApiProperty({ example: '+254700000000' })
    @IsString()
    @IsNotEmpty()
    billingPhone!: string;

    @ApiProperty({ example: 'billing@example.com' })
    @IsEmail()
    billingEmail!: string;

    @ApiProperty({ example: 'P.O Box 12345 00400 Kiambu' })
    @IsString()
    @IsNotEmpty()
    billingAddress!: string;
}
