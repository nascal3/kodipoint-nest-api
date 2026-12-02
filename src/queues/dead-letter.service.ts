import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  AmqpConnectionManager,
  ChannelWrapper,
  connect,
} from 'amqp-connection-manager';
import type { Channel } from 'amqplib';

const DLX_EXCHANGE = 'kodipoint_dlx';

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

  async onModuleInit(): Promise<void> {
    const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';

    this.connection = connect([url]);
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
    await this.channel.waitForConnect();
    this.logger.log('Dead-letter queues ready: email_dlq, sms_dlq');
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

    const message: DeadLetterMessage = {
      original: this.serializePayload(payload),
      error,
      failedAt: new Date().toISOString(),
    };

    await this.channel.publish(DLX_EXCHANGE, type, message, {
      persistent: true,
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
