import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MinLength } from 'class-validator';

export const ORG_STATUS_VALUES = ['ACTIVE', 'INACTIVE'] as const;
export type OrgStatusValue = (typeof ORG_STATUS_VALUES)[number];

export const USER_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'BANNED'] as const;
export type UserStatusValue = (typeof USER_STATUS_VALUES)[number];

export class UpdateOrganizationStatusDto {
  @ApiProperty({ enum: ORG_STATUS_VALUES })
  @IsIn(ORG_STATUS_VALUES)
  status: OrgStatusValue;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  reason: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: USER_STATUS_VALUES })
  @IsIn(USER_STATUS_VALUES)
  status: UserStatusValue;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  reason: string;
}
