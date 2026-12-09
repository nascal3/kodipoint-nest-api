import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class BulkMessageRecipientDto {
  @ApiProperty({
    example: 'tenant@example.com',
    required: false,
    description: 'Recipient email address (required when sendEmail is true)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  email?: string;

  @ApiProperty({
    example: '+254711XXXYYY',
    required: false,
    description: 'Recipient phone number (required when sendSms is true)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class BulkSendTenantMessageDto {
  @ApiProperty({
    type: [BulkMessageRecipientDto],
    description: 'Recipients to send the message to',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BulkMessageRecipientDto)
  recipients: BulkMessageRecipientDto[];

  @ApiProperty({
    example: true,
    description: 'Send message via SMS',
  })
  @IsBoolean()
  sendSms: boolean;

  @ApiProperty({
    example: true,
    description: 'Send message via email',
  })
  @IsBoolean()
  sendEmail: boolean;

  @ApiProperty({
    example: 'Tenant Notice - Golang Heights A12',
    description: 'Subject line for the email',
  })
  @IsString()
  @MaxLength(200)
  subject: string;

  @ApiProperty({
    example: 'Dear Jane Doe, This is a notice about your tenancy...',
    description: 'Message content',
  })
  @IsString()
  @MaxLength(5000)
  message: string;
}
