import { Injectable, Logger } from '@nestjs/common';
import AfricasTalking, { SMS, SMSRecipient } from 'africastalking';

export interface SendSmsOptions {
  to: string;
  message: string;
  from?: string;
}

export interface SmsSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  retryable?: boolean;
}

// Connection errors raised before the request reaches the provider.
const NOT_SENT_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly sms: SMS;

  constructor() {
    const username = process.env.AFRICASTALKING_USERNAME;
    const apiKey = process.env.AFRICASTALKING_API_KEY;

    if (!username || !apiKey) {
      throw new Error(
        'AFRICASTALKING_USERNAME and AFRICASTALKING_API_KEY are not configured',
      );
    }

    const africasTalking = AfricasTalking({
      username,
      apiKey,
    });

    this.sms = africasTalking.SMS;
  }

  async sendSms(options: SendSmsOptions): Promise<SmsSendResult> {
    try {
      const result = await this.sms.send({
        to: [options.to],
        message: options.message,
        from: options.from,
      });

      const recipient = result.SMSMessageData?.Recipients?.[0];

      if (!recipient || !this.isAcceptedRecipient(recipient)) {
        const reason =
          recipient?.status ?? result.SMSMessageData?.Message ?? 'No recipient';
        const errorMessage = `SMS rejected by provider: ${reason}`;

        this.logger.error(
          `Failed to send SMS to ${options.to}: ${errorMessage}`,
        );

        return {
          success: false,
          error: errorMessage,
          // Recipient 5xx codes are explicit provider-side rejections, so
          // the message was not accepted and is safe to resend.
          ...(recipient && recipient.statusCode >= 500
            ? { retryable: true }
            : {}),
        };
      }

      this.logger.log(
        `Sent SMS to ${options.to} (messageId: ${recipient.messageId}, status: ${recipient.status})`,
      );

      return {
        success: true,
        messageId: recipient.messageId,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      this.logger.error(`Failed to send SMS to ${options.to}: ${errorMessage}`);

      return {
        success: false,
        error: this.isOutcomeUnknown(error)
          ? `${errorMessage} (delivery outcome unknown; not retried to avoid a duplicate send)`
          : errorMessage,
        retryable: this.isRetryableError(error),
      };
    }
  }

  /*
   * Africa's Talking has no idempotency key for SMS sends, so only retry
   * failures where the provider definitely did not accept the message.
   * Timeouts, connection resets and other 5xx responses may follow an
   * accepted send and are dead-lettered for reconciliation instead.
   */
  private isRetryableError(error: unknown): boolean {
    const status = (error as { response?: { status?: number } })?.response
      ?.status;

    if (typeof status === 'number') {
      return status === 429 || status === 503;
    }

    const code = (error as { code?: string })?.code;

    return code !== undefined && NOT_SENT_ERROR_CODES.has(code);
  }

  private isOutcomeUnknown(error: unknown): boolean {
    if (this.isRetryableError(error)) {
      return false;
    }

    const status = (error as { response?: { status?: number } })?.response
      ?.status;

    if (typeof status === 'number') {
      return status >= 500;
    }

    return Boolean((error as { request?: unknown })?.request);
  }

  /*
   * Africa's Talking resolves HTTP 201 even when a recipient is rejected;
   * status codes 100-102 (Processed, Sent, Queued) mean the message was accepted.
   */
  private isAcceptedRecipient(recipient: SMSRecipient): boolean {
    return recipient.statusCode >= 100 && recipient.statusCode <= 102;
  }

  async sendDocumentNotification(
    to: string,
    documentType: 'invoice' | 'receipt',
    documentNumber: string,
    managerName: string,
  ): Promise<SmsSendResult> {
    const message = `Your ${documentType} ${documentNumber} from ${managerName} has been sent to your email. Please check your inbox.`;

    return this.sendSms({
      to,
      message,
    });
  }
}
