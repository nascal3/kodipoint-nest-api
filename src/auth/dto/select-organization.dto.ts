import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID } from 'class-validator';

export class SelectOrganizationDto {
  @ApiProperty({
    description: 'Short-lived token returned when organization selection is required',
  })
  @IsString()
  selectionToken: string;

  @ApiProperty({
    description: 'ID of the organization to sign in to',
    example: 'org-uuid',
  })
  @IsUUID()
  organizationId: string;
}
