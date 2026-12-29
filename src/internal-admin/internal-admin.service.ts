import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '@/database/database.service';
import type {
  UpdateOrganizationStatusDto,
  UpdateUserStatusDto,
} from './dto/update-status.dto';
import { DashboardEventEmitterService } from '@/common/services/dashboard-event-emitter.service';

@Injectable()
export class InternalAdminService {
  private readonly logger = new Logger(InternalAdminService.name);

  constructor(
    private readonly prisma: DatabaseService,
    private readonly eventEmitter: DashboardEventEmitterService,
  ) {}

  async updateOrganizationStatus(
    orgId: string,
    dto: UpdateOrganizationStatusDto,
    actorAdminId?: string,
  ) {
    const existing = await this.prisma.db.orm.public.Organization.where({
      id: orgId,
    }).first();

    if (!existing) {
      throw new NotFoundException('Organization not found');
    }

    const updated = await this.prisma.db.orm.public.Organization.where({
      id: orgId,
    }).update({
      status: dto.status,
    });

    this.logger.warn(
      `Admin ${actorAdminId ?? 'unknown'} set organization ${orgId} status -> ${dto.status} (${dto.reason})`,
    );

    void this.eventEmitter.emit({
      source: 'kodipoint-nest-api',
      eventType: 'organization.status_changed',
      level: 'WARN',
      orgId,
      message: `Organization status changed to ${dto.status}: ${dto.reason}`,
      metadata: {
        actorAdminId,
        previousStatus: existing.status,
        newStatus: dto.status,
      },
    });

    return {
      id: orgId,
      previousStatus: existing.status,
      status: updated?.status ?? dto.status,
      reason: dto.reason,
    };
  }

  async updateUserStatus(
    userId: string,
    dto: UpdateUserStatusDto,
    actorAdminId?: string,
  ) {
    const existing = await this.prisma.db.orm.public.User.where({
      id: userId,
    }).first();

    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.db.orm.public.User.where({
      id: userId,
    }).update({
      status: dto.status,
    });

    this.logger.warn(
      `Admin ${actorAdminId ?? 'unknown'} set user ${userId} status -> ${dto.status} (${dto.reason})`,
    );

    void this.eventEmitter.emit({
      source: 'kodipoint-nest-api',
      eventType: 'user.status_changed',
      level: 'WARN',
      userId,
      message: `User status changed to ${dto.status}: ${dto.reason}`,
      metadata: {
        actorAdminId,
        previousStatus: existing.status,
        newStatus: dto.status,
      },
    });

    return {
      id: userId,
      previousStatus: existing.status,
      status: updated?.status ?? dto.status,
      reason: dto.reason,
    };
  }
}
