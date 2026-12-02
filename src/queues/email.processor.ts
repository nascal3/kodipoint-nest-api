import { Injectable, Logger } from '@nestjs/common';
import { Ctx, RmqContext, Payload } from '@nestjs/microservices';
import {
  EmailSendResult,
  EmailService,
} from '@/documents/email/email.service';
import { DeadLetterService } from './dead-letter.service';

interface EmailPayload {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  attachment?: {
    filename: string;
    content: Buffer;
    contentType?: string;
  };
}

@Injectable()
export class EmailProcessor {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly deadLetterService: DeadLetterService,
  ) {}

  async sendEmail(@Payload() data: EmailPayload, @Ctx() context: RmqContext) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();
    const deliveryTag = originalMsg.fields.deliveryTag;
    let result: EmailSendResult;

    try {
      this.logger.log(
        `Processing email to ${data.to} (deliveryTag=${deliveryTag}, redelivered=${originalMsg.fields.redelivered})`,
      );

      if (data.attachment) {
        result = await this.emailService.sendWithAttachment({
          to: data.to,
          subject: data.subject,
          text: data.text,
          html: data.html,
          from: data.from,
          attachment: this.reviveAttachment(data.attachment),
        });
      } else {
        result = await this.emailService.send({
          from: data.from,
          to: data.to,
          subject: data.subject,
          text: data.text,
          html: data.html,
        });
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send email to ${data.to}: ${errorMessage}`);

      this.rejectMessage(channel, originalMsg, deliveryTag, true);
      return;
    }

    if (!result.success) {
      const errorMessage = result.error ?? 'Email delivery failed';

      if (result.retryable === false) {
        try {
          await this.deadLetterService.publishEmailDeadLetter(
            data,
            errorMessage,
          );
          this.logger.warn(
            `Email to ${data.to} dead-lettered: ${errorMessage}`,
          );
          this.ackMessage(channel, originalMsg, deliveryTag);
        } catch (dlqError) {
          const dlqMessage =
            dlqError instanceof Error ? dlqError.message : String(dlqError);
          this.logger.error(
            `Failed to dead-letter email to ${data.to}: ${dlqMessage}`,
          );
          this.rejectMessage(channel, originalMsg, deliveryTag, true);
        }
        return;
      }

      this.logger.error(`Failed to send email to ${data.to}: ${errorMessage}`);
      this.rejectMessage(channel, originalMsg, deliveryTag, true);
      return;
    }

    this.logger.log(`Email sent successfully to ${data.to}`);
    this.ackMessage(channel, originalMsg, deliveryTag);
  }

  /*
   * Attachment content crosses the queue as JSON, so a Buffer arrives
   * as { type: 'Buffer', data: number[] } — revive it before sending.
   */
  private reviveAttachment(
    attachment: NonNullable<EmailPayload['attachment']>,
  ): NonNullable<EmailPayload['attachment']> {
    const content = attachment.content as unknown;
    if (Buffer.isBuffer(content)) {
      return attachment;
    }

    const serialized = content as { data?: number[] };
    return {
      ...attachment,
      content: Array.isArray(serialized?.data)
        ? Buffer.from(serialized.data)
        : Buffer.from(content as string),
    };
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
        `Failed to acknowledge email delivery tag ${deliveryTag}: ${settlementMessage}`,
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
        `Failed to reject email delivery tag ${deliveryTag}: ${settlementMessage}`,
      );
      throw settlementError;
    }
  }
}
