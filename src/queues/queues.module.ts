import { Module } from '@nestjs/common';
import { SmsProcessor } from './sms.processor';
import { EmailProcessor } from './email.processor';
import { InvoiceDeliveryProcessor } from './invoice-delivery.processor';
import { QueuesController } from './queues.controller';
import { DeadLetterService } from './dead-letter.service';
import { DocumentsModule } from '@/documents/documents.module';
import { RabbitMqModule } from './rabbitmq.module';

@Module({
  imports: [DocumentsModule, RabbitMqModule],
  controllers: [QueuesController],
  providers: [
    SmsProcessor,
    EmailProcessor,
    InvoiceDeliveryProcessor,
    DeadLetterService,
  ],
  exports: [
    RabbitMqModule,
    SmsProcessor,
    EmailProcessor,
    InvoiceDeliveryProcessor,
    DeadLetterService,
  ],
})
export class QueuesModule {}
