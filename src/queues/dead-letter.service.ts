import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  AmqpConnectionManager,
  ChannelWrapper,
  connect,
} from 'amqp-connection-manager';
import type { Channel } from 'amqplib';

const DLX_EXCHANGE = 'kodipoint_dlx';
const PUBLISH_TIMEOUT_MS = 5000;

interface DeadLetterMessage {
  original: unknown;
  error: string;
  failedAt: string;
}

@Injectable()
export class DeadLetterService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeadLetterService.name);
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;
  private topologyReady = false;
  private topologyError?: string;

  /*
   * Startup does not wait for the dead-letter topology. If the broker user
   * cannot declare it, the API keeps serving and dead-letter publication
   * rejects promptly so processors requeue the original message.
   */
  onModuleInit(): void {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';

    this.connection = connect([url]);
    this.connection.on('disconnect', () => {
      this.topologyReady = false;
    });
    this.channel = this.connection.createChannel({
      json: true,
      setup: async (channel: Channel) => {
        await channel.assertExchange(DLX_EXCHANGE, 'direct', { durable: true });
        await channel.assertQueue('email_dlq', { durable: true });
        await channel.assertQueue('sms_dlq', { durable: true });
        await channel.bindQueue('email_dlq', DLX_EXCHANGE, 'email');
        await channel.bindQueue('sms_dlq', DLX_EXCHANGE, 'sms');
      },
    });
    this.channel.on('connect', () => {
      this.topologyReady = true;
      this.topologyError = undefined;
      this.logger.log('Dead-letter queues ready: email_dlq, sms_dlq');
    });
    this.channel.on('error', (error: Error) => {
      this.topologyReady = false;
      this.topologyError = error.message;
      this.logger.error(
        `Dead-letter topology setup failed (${DLX_EXCHANGE}, email_dlq, sms_dlq): ${error.message}`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.connection?.close();
  }

  async publishEmailDeadLetter(payload: unknown, error: string): Promise<void> {
    await this.publish('email', payload, error);
  }

  async publishSmsDeadLetter(payload: unknown, error: string): Promise<void> {
    await this.publish('sms', payload, error);
  }

  private async publish(
    type: 'email' | 'sms',
    payload: unknown,
    error: string,
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('Dead-letter channel is not initialized');
    }

    if (!this.topologyReady) {
      throw new Error(
        `Dead-letter topology is not ready${this.topologyError ? `: ${this.topologyError}` : ''}`,
      );
    }

    const message: DeadLetterMessage = {
      original: this.serializePayload(payload),
      error,
      failedAt: new Date().toISOString(),
    };

    await this.channel.publish(DLX_EXCHANGE, type, message, {
      persistent: true,
      timeout: PUBLISH_TIMEOUT_MS,
    });
    this.logger.warn(`Dead-lettered ${type} message: ${error}`);
  }

  private serializePayload(payload: unknown): unknown {
    const attachment = (
      payload as { attachment?: { content?: unknown } } | null
    )?.attachment;

    if (attachment?.content instanceof Buffer) {
      const { content, ...rest } = attachment;
      return {
        ...(payload as object),
        attachment: { ...rest, contentBase64: content.toString('base64') },
      };
    }

    return payload;
  }
}
