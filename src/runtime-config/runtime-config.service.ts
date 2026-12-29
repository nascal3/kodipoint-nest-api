import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

const GLOBAL_CONFIG_KEY = 'kodipoint:config:global';
const GLOBAL_FLAGS_KEY = 'kodipoint:flags:global';
const CONFIG_UPDATED_CHANNEL = 'kodipoint:config:updated';
const FLAGS_UPDATED_CHANNEL = 'kodipoint:flags:updated';

@Injectable()
export class RuntimeConfigService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RuntimeConfigService.name);
  private reader?: Redis;
  private subscriber?: Redis;
  private globalConfig: Record<string, unknown> = {};
  private globalFlags: Record<string, boolean> = {};

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const redisUrl =
      this.configService.get<string>('REDIS_URL') ?? 'redis://localhost:6379';

    try {
      this.reader = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      });
      this.subscriber = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      });

      this.reader.on('error', (err: Error) => {
        this.logger.warn(`RuntimeConfig reader error: ${err.message}`);
      });
      this.subscriber.on('error', (err: Error) => {
        this.logger.warn(`RuntimeConfig subscriber error: ${err.message}`);
      });

      await Promise.all([this.reader.connect(), this.subscriber.connect()]);
      await this.refreshAll();

      await this.subscriber.subscribe(
        CONFIG_UPDATED_CHANNEL,
        FLAGS_UPDATED_CHANNEL,
      );
      this.subscriber.on('message', (channel: string) => {
        if (
          channel === CONFIG_UPDATED_CHANNEL ||
          channel === FLAGS_UPDATED_CHANNEL
        ) {
          void this.refreshAll();
        }
      });

      this.logger.log('RuntimeConfigService synced with Redis Pub/Sub');
    } catch (error) {
      this.logger.warn(
        `RuntimeConfigService starting with .env defaults (Redis unavailable): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  get<T = unknown>(key: string, fallback: T): T {
    if (key in this.globalConfig) {
      return this.globalConfig[key] as T;
    }
    return fallback;
  }

  isFeatureEnabled(key: string, fallback = false): boolean {
    if (key in this.globalFlags) {
      return Boolean(this.globalFlags[key]);
    }
    return fallback;
  }

  isMaintenanceMode(): boolean {
    return Boolean(this.globalConfig['maintenance.enabled'] ?? false);
  }

  async refreshAll(): Promise<void> {
    if (!this.reader) {
      return;
    }

    try {
      const [rawConfig, rawFlags] = await Promise.all([
        this.reader.get(GLOBAL_CONFIG_KEY),
        this.reader.get(GLOBAL_FLAGS_KEY),
      ]);

      if (rawConfig) {
        this.globalConfig = JSON.parse(rawConfig) as Record<string, unknown>;
      }
      if (rawFlags) {
        this.globalFlags = JSON.parse(rawFlags) as Record<string, boolean>;
      }
    } catch (error) {
      this.logger.warn(
        `Failed to refresh runtime config from Redis: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined);
    await this.reader?.quit().catch(() => undefined);
  }
}
