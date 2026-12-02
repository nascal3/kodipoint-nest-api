import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';

import { DatabaseModule } from '@/database/database.module';
import { InvoicesModule } from '@/invoices/invoices.module';
import { ReceiptsModule } from '@/receipts/receipts.module';

import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { PdfService } from './pdf/pdf.service';
import { EmailService } from './email/email.service';
import { SmsService } from './sms/sms.service';
import { AuthModule } from '@/auth/auth.module';
import { RabbitMqModule } from '@/queues/rabbitmq.module';

@Module({
  imports: [
    AuthModule,
    ConfigModule,
    DatabaseModule,
    InvoicesModule,
    ReceiptsModule,
    RabbitMqModule,
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const host = configService.get<string>('SMTP_HOST');
        const user = configService.get<string>('SMTP_USER');

        if (!host) {
          throw new Error('SMTP_HOST is not configured');
        }

        return {
          transport: {
            host,
            port: Number(configService.get<string>('SMTP_PORT') ?? 587),
            secure: configService.get<string>('SMTP_SECURE') === 'true',
            auth: user
              ? {
                  user,
                  pass: configService.get<string>('SMTP_PASS'),
                }
              : undefined,
            tls: {
              rejectUnauthorized: false, // Disables strict certificate checking for testing
            },
            requireTLS: true,
          },
        };
      },
    }),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, PdfService, EmailService, SmsService],
  exports: [DocumentsService, EmailService, SmsService],
})
export class DocumentsModule {}
