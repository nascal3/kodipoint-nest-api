import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  connect,
  type AmqpConnectionManager,
  type ChannelWrapper,
} from 'amqp-connection-manager';
import type { Channel } from 'amqplib';

const DASHBOARD_EVENTS_QUEUE = 'dashboard_events';

export interface DashboardEventPayload {
  source: string;
  eventType: string;
  level?: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  orgId?: string;
  userId?: string;
  requestId?: string;
  httpMethod?: string;
  httpPath?: string;
  statusCode?: number;
  durationMs?: number;
  message: string;
  metadata?: Record<string, unknown>;
  occurredAt?: string;
}

@Injectable()
export class DashboardEventEmitterService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DashboardEventEmitterService.name);
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;

  onModuleInit(): void {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';

    try {
      this.connection = connect([url]);
      this.channel = this.connection.createChannel({
        json: true,
        setup: async (ch: Channel) => {
          await ch.assertQueue(DASHBOARD_EVENTS_QUEUE, { durable: true });
        },
      });
      this.channel.on('error', (error: Error) => {
        this.logger.warn(`dashboard_events channel error: ${error.message}`);
      });
    } catch (error) {
      this.logger.warn(
        `Failed to initialize DashboardEventEmitterService: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async emit(payload: DashboardEventPayload): Promise<void> {
    if (!this.channel) {
      return;
    }

    try {
      await this.channel.sendToQueue(
        DASHBOARD_EVENTS_QUEUE,
        {
          ...payload,
          level: payload.level ?? 'INFO',
          occurredAt: payload.occurredAt ?? new Date().toISOString(),
        },
        { persistent: true },
      );
    } catch (error) {
      this.logger.warn(
        `Failed to emit dashboard event (${payload.eventType}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.connection?.close().catch(() => undefined);
  }
}
