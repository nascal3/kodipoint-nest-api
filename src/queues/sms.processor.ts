import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ClientProxy,
  Ctx,
  RmqContext,
  Payload,
} from '@nestjs/microservices';
import { SmsService } from '@/documents/sms/sms.service';
import { DeadLetterService } from './dead-letter.service';

const MAX_SMS_ATTEMPTS = 3;

interface SmsPayload {
  to: string;
  message: string;
  from?: string;
  attempts?: number;
}

@Injectable()
export class SmsProcessor {
  private readonly logger = new Logger(SmsProcessor.name);

  constructor(
    private readonly smsService: SmsService,
    private readonly deadLetterService: DeadLetterService,
    @Inject('RABBITMQ') private readonly client: ClientProxy,
  ) {}

  async sendSms(@Payload() data: SmsPayload, @Ctx() context: RmqContext) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();
    const deliveryTag = originalMsg.fields.deliveryTag;

    try {
      this.logger.log(
        `Processing SMS to ${data.to} (deliveryTag=${deliveryTag}, redelivered=${originalMsg.fields.redelivered})`,
      );

      const result = await this.smsService.sendSms({
        to: data.to,
        message: data.message,
        from: data.from,
      });

      if (!result.success) {
        const errorMessage = result.error ?? 'SMS delivery failed';
        const attempts = (data.attempts ?? 0) + 1;

        if (result.retryable !== false && attempts < MAX_SMS_ATTEMPTS) {
          try {
            await this.client
              .emit('sms_queue', { ...data, attempts })
              .toPromise();
            this.logger.warn(
              `SMS to ${data.to} retryable failure (attempt ${attempts}/${MAX_SMS_ATTEMPTS}): ${errorMessage}`,
            );
            this.ackMessage(channel, originalMsg, deliveryTag);
          } catch (publishError) {
            const publishMessage =
              publishError instanceof Error
                ? publishError.message
                : String(publishError);
            this.logger.error(
              `Failed to requeue SMS to ${data.to}: ${publishMessage}`,
            );
            this.rejectMessage(channel, originalMsg, deliveryTag, true);
          }
          return;
        }

        try {
          await this.deadLetterService.publishSmsDeadLetter(
            data,
            errorMessage,
          );
          this.logger.warn(`SMS to ${data.to} dead-lettered: ${errorMessage}`);
          this.ackMessage(channel, originalMsg, deliveryTag);
        } catch (dlqError) {
          const dlqMessage =
            dlqError instanceof Error ? dlqError.message : String(dlqError);
          this.logger.error(
            `Failed to dead-letter SMS to ${data.to}: ${dlqMessage}`,
          );
          this.rejectMessage(channel, originalMsg, deliveryTag, true);
        }
        return;
      }

      this.logger.log(`SMS sent successfully to ${data.to}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send SMS to ${data.to}: ${errorMessage}`);

      // Negative acknowledge with requeue
      this.rejectMessage(channel, originalMsg, deliveryTag, true);
      return;
    }

    this.ackMessage(channel, originalMsg, deliveryTag);
  }

  private ackMessage(
    channel: ReturnType<RmqContext['getChannelRef']>,
    message: ReturnType<RmqContext['getMessage']>,
    deliveryTag: number,
  ): void {
    try {
      channel.ack(message);
    } catch (settlementError) {
      const settlementMessage =
        settlementError instanceof Error
          ? settlementError.message
          : String(settlementError);
      this.logger.error(
        `Failed to acknowledge SMS delivery tag ${deliveryTag}: ${settlementMessage}`,
      );
      throw settlementError;
    }
  }

  private rejectMessage(
    channel: ReturnType<RmqContext['getChannelRef']>,
    message: ReturnType<RmqContext['getMessage']>,
    deliveryTag: number,
    requeue: boolean,
  ): void {
    try {
      channel.nack(message, false, requeue);
    } catch (settlementError) {
      const settlementMessage =
        settlementError instanceof Error
          ? settlementError.message
          : String(settlementError);
      this.logger.error(
        `Failed to reject SMS delivery tag ${deliveryTag}: ${settlementMessage}`,
      );
      throw settlementError;
    }
  }
}
