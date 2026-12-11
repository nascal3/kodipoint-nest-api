import {
    Injectable,
    Logger,
    OnModuleDestroy,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import Redis from 'ioredis';

@Injectable()
export class RedisThrottlerStorage
    implements ThrottlerStorage, OnModuleDestroy
{
    private readonly logger = new Logger(RedisThrottlerStorage.name);
    private readonly redis: Redis;

    constructor() {
        const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
        this.redis = new Redis(url, { maxRetriesPerRequest: 3 });
        this.redis.on('error', (error) => {
            this.logger.error(`Redis throttler storage error: ${error.message}`);
        });
    }

    async increment(
        key: string,
        ttl: number,
        limit: number,
        blockDuration: number,
        throttlerName: string,
    ): Promise<ThrottlerStorageRecord> {
        const recordKey = `throttle:${throttlerName}:${key}`;
        const blockKey = `throttle-block:${throttlerName}:${key}`;

        try {
            const results = await this.redis
                .multi()
                .incr(recordKey)
                .pttl(recordKey)
                .get(blockKey)
                .pttl(blockKey)
                .exec();

            const totalHits = Number(results?.[0]?.[1] ?? 0);
            const recordTtl = Number(results?.[1]?.[1] ?? -2);
            const blockValue = results?.[2]?.[1];
            const blockTtl = Number(results?.[3]?.[1] ?? -2);

            if (totalHits === 1) {
                await this.redis.pexpire(recordKey, ttl);
            }

            const isBlocked = blockValue !== null && blockValue !== undefined;

            if (!isBlocked && totalHits > limit) {
                await this.redis.set(blockKey, '1', 'PX', blockDuration);
                return {
                    totalHits,
                    timeToExpire: ttl,
                    isBlocked: true,
                    timeToBlockExpire: blockDuration,
                };
            }

            return {
                totalHits,
                timeToExpire: recordTtl > 0 ? recordTtl : ttl,
                isBlocked,
                timeToBlockExpire: isBlocked ? Math.max(0, blockTtl) : 0,
            };
        } catch (error) {
            this.logger.error(
                'Redis throttler storage is unavailable',
                error instanceof Error ? error.stack : undefined,
            );
            throw new ServiceUnavailableException(
                'Request throttling is temporarily unavailable',
            );
        }
    }

    async onModuleDestroy(): Promise<void> {
        await this.redis.quit();
    }
}
