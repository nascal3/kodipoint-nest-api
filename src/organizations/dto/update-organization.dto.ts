import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class UpdateOrganizationDto {
    @ApiPropertyOptional({ example: 'Acme Properties' })
    @IsOptional()
    @IsString()
    name?: string;

    @ApiPropertyOptional({
        example: 'Nairobi, Kenya',
        nullable: true,
        description: 'Physical office address of the organization',
    })
    @IsOptional()
    @IsString()
    officeAddress?: string | null;

    @ApiPropertyOptional({ example: '+254700000000' })
    @IsOptional()
    @IsString()
    billingPhone?: string;

    @ApiPropertyOptional({ example: 'billing@example.com' })
    @IsOptional()
    @IsEmail()
    billingEmail?: string;

    @ApiPropertyOptional({ example: 'P.O Box 12345 00400 Kiambu' })
    @IsOptional()
    @IsString()
    billingAddress?: string;
}
