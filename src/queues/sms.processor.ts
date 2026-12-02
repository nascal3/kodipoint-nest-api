import { Injectable, Logger } from '@nestjs/common';
import { Ctx, RmqContext, Payload } from '@nestjs/microservices';
import { SmsService } from '@/documents/sms/sms.service';
import { DeadLetterService } from './dead-letter.service';

const MAX_SMS_RETRIES = 3;
const RETRY_COUNT_HEADER = 'x-retry-count';

interface SmsPayload {
  to: string;
  message: string;
  from?: string;
}

@Injectable()
export class SmsProcessor {
  private readonly logger = new Logger(SmsProcessor.name);

  constructor(
    private readonly smsService: SmsService,
    private readonly deadLetterService: DeadLetterService,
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
        const attempts = this.getRetryCount(originalMsg);

        if (result.retryable && attempts < MAX_SMS_RETRIES) {
          this.logger.warn(
            `SMS to ${data.to} failed temporarily, retry ${attempts + 1}/${MAX_SMS_RETRIES}: ${errorMessage}`,
          );
          this.retryMessage(channel, originalMsg, deliveryTag, attempts + 1);
          return;
        }

        try {
          await this.deadLetterService.publishSmsDeadLetter(data, errorMessage);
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

  private getRetryCount(message: ReturnType<RmqContext['getMessage']>): number {
    const count = Number(message.properties?.headers?.[RETRY_COUNT_HEADER]);
    return Number.isInteger(count) && count > 0 ? count : 0;
  }

  /*
   * Republish a copy with an incremented retry header and acknowledge the
   * original, so temporary provider failures are retried a bounded number of
   * times. Falls back to a plain requeue if republishing fails.
   */
  private retryMessage(
    channel: ReturnType<RmqContext['getChannelRef']>,
    message: ReturnType<RmqContext['getMessage']>,
    deliveryTag: number,
    attempt: number,
  ): void {
    const { properties, fields, content } = message;

    try {
      channel.sendToQueue(fields.routingKey, content, {
        contentType: properties.contentType,
        contentEncoding: properties.contentEncoding,
        correlationId: properties.correlationId,
        messageId: properties.messageId,
        persistent: true,
        headers: { ...properties.headers, [RETRY_COUNT_HEADER]: attempt },
      });
    } catch (publishError) {
      const publishMessage =
        publishError instanceof Error
          ? publishError.message
          : String(publishError);
      this.logger.error(
        `Failed to republish SMS delivery tag ${deliveryTag} for retry: ${publishMessage}`,
      );
      this.rejectMessage(channel, message, deliveryTag, true);
      return;
    }

    this.ackMessage(channel, message, deliveryTag);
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
