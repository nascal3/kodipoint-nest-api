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

// Africa's Talking per-recipient codes for temporary provider failures:
// 500 InternalServerError, 501 GatewayError.
const TRANSIENT_RECIPIENT_STATUS_CODES = new Set([500, 501]);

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
          retryable:
            recipient !== undefined &&
            TRANSIENT_RECIPIENT_STATUS_CODES.has(recipient.statusCode),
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
        error: errorMessage,
      };
    }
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
