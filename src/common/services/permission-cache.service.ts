import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

import { DatabaseService } from '@/database/database.service';

export interface MemberAccessContext {
    memberId: string;
    isOwner: boolean;
    status: string;
    permissions: string[];
}

const CACHE_TTL_SECONDS = 60;

@Injectable()
export class PermissionCacheService implements OnModuleDestroy {
    private readonly logger = new Logger(PermissionCacheService.name);
    private readonly redis: Redis | null;

    constructor(private readonly prisma: DatabaseService) {
        const url = process.env.REDIS_URL;
        if (url || process.env.NODE_ENV !== 'test') {
            this.redis = new Redis(url ?? 'redis://localhost:6379', {
                lazyConnect: true,
                maxRetriesPerRequest: 1,
                enableOfflineQueue: false,
            });
            this.redis.on('error', (error) => {
                this.logger.debug(`Redis permission cache error: ${error.message}`);
            });
        } else {
            this.redis = null;
        }
    }

    private cacheKey(organizationId: string, userId: string): string {
        return `org_member_access:${organizationId}:${userId}`;
    }

    async getMemberAccess(
        organizationId: string,
        userId: string,
    ): Promise<MemberAccessContext | null> {
        const key = this.cacheKey(organizationId, userId);

        if (this.redis) {
            try {
                const cached = await this.redis.get(key);
                if (cached) {
                    return JSON.parse(cached) as MemberAccessContext;
                }
            } catch {
                // Fall back to database lookup when Redis is unavailable.
            }
        }

        const member = await this.prisma.db.orm.public.OrganizationMember
            .where({
                organizationId,
                userId,
            })
            .first();

        if (!member) {
            return null;
        }

        const permissionRows =
            await this.prisma.db.orm.public.OrganizationMemberPermission
                .where({ memberId: member.id })
                .all();

        const access: MemberAccessContext = {
            memberId: member.id,
            isOwner: member.isOwner,
            status: member.status,
            permissions: permissionRows.map((row) => row.permission),
        };

        if (this.redis) {
            try {
                await this.redis.setex(
                    key,
                    CACHE_TTL_SECONDS,
                    JSON.stringify(access),
                );
            } catch {
                // Ignore cache write errors.
            }
        }

        return access;
    }

    async invalidate(organizationId: string, userId: string): Promise<void> {
        if (!this.redis) {
            return;
        }

        try {
            await this.redis.del(this.cacheKey(organizationId, userId));
        } catch {
            // Ignore cache invalidation errors.
        }
    }

    async onModuleDestroy(): Promise<void> {
        if (this.redis) {
            await this.redis.quit().catch(() => undefined);
        }
    }
}
