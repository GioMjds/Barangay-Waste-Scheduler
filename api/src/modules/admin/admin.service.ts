import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  DomainException,
  conflict,
} from '../../common/exceptions/domain.exception.js';
import { addDays, todayInManila } from '../../common/utils/schedule.js';
import type { AuthUser } from '../auth/auth.types.js';
import {
  auditPageSchema,
  rangeExceptionsResultSchema,
  schedulePreviewSchema,
  type AuditPage,
  type RangeExceptionsInput,
  type RangeExceptionsResult,
  type SchedulePreview,
} from './admin.schema.js';

export type PublicOrm = PrismaService['db']['orm']['public'];

export interface AuditEntryInput {
  actorId: number;
  barangayId: number;
  action: string;
  entityType: string;
  entityId?: number | null;
  summary?: string | null;
}

function dateStringOf(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(orm: PublicOrm, entry: AuditEntryInput): Promise<void> {
    await orm.AuditLog.create({
      actorId: entry.actorId,
      barangayId: entry.barangayId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary ?? null,
    });
  }

  async listAudit(
    barangayId: number,
    { limit, offset }: { limit: number; offset: number },
  ): Promise<AuditPage> {
    const { AuditLog, User } = this.prisma.db.orm.public;
    const base = AuditLog.where({ barangayId });

    const [rows, { total }] = await Promise.all([
      base
        .orderBy([(log) => log.createdAt.desc(), (log) => log.id.desc()])
        .limit(limit)
        .offset(offset)
        .all(),
      base.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);

    const actorIds = [...new Set(rows.map((row) => row.actorId))];
    const actors =
      actorIds.length > 0
        ? await User.where((user) => user.id.in(actorIds)).all()
        : [];
    const actorById = new Map(actors.map((actor) => [actor.id, actor]));

    return auditPageSchema.parse({
      items: rows.map((row) => {
        const actor = actorById.get(row.actorId);
        return {
          ...row,
          actorEmail: actor?.email ?? 'Unknown user',
          actorRole: actor?.role ?? 'OFFICIAL',
        };
      }),
      total,
      limit,
      offset,
    });
  }

  async previewSchedule(
    barangayId: number,
    from: string,
    to: string,
  ): Promise<SchedulePreview> {
    const { Street, Pickup } = this.prisma.db.orm.public;
    const streets = await Street.where({ barangayId }).all();
    const streetIds = streets.map((street) => street.id);

    if (streetIds.length === 0) {
      return schedulePreviewSchema.parse({ from, to, total: 0, byDate: [] });
    }

    const rows = await Pickup.where((pickup) => pickup.streetId.in(streetIds))
      .where({ status: 'SCHEDULED' })
      .where((pickup) => pickup.date.gte(from))
      .where((pickup) => pickup.date.lte(to))
      .all();

    const counts = new Map<string, number>();
    for (const row of rows) {
      const day = dateStringOf(row.date);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }

    return schedulePreviewSchema.parse({
      from,
      to,
      total: rows.length,
      byDate: [...counts.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([day, count]) => ({ date: day, count })),
    });
  }

  async applyRangeExceptions(
    user: AuthUser,
    input: RangeExceptionsInput,
    now: Date = new Date(),
  ): Promise<RangeExceptionsResult> {
    if (input.fromDate < todayInManila(now)) {
      throw new DomainException(
        'PICKUP_DATE_IN_PAST',
        'Range must start today or later',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.prisma.db.transaction(async (tx) => {
      const { Street, Pickup, Notification, Barangay } = tx.orm.public;

      const streets = await Street.where({
        barangayId: user.barangayId,
      }).all();
      const streetIds = streets.map((street) => street.id);

      const candidates =
        streetIds.length === 0
          ? []
          : await Pickup.where((pickup) => pickup.streetId.in(streetIds))
              .where({ status: 'SCHEDULED' })
              .where((pickup) => pickup.date.gte(input.fromDate))
              .where((pickup) => pickup.date.lte(input.toDate))
              .orderBy([
                (pickup) => pickup.date.asc(),
                (pickup) => pickup.id.asc(),
              ])
              .all();

      if (input.action === 'MOVE') {
        const shiftDays = input.shiftDays!;
        const movingIds = new Set(candidates.map((pickup) => pickup.id));
        const shiftedFrom = addDays(input.fromDate, shiftDays);
        const shiftedTo = addDays(input.toDate, shiftDays);
        const onDestination = await Pickup.where((pickup) =>
          pickup.date.gte(shiftedFrom),
        )
          .where((pickup) => pickup.date.lte(shiftedTo))
          .all();
        const clash = onDestination.some(
          (other) =>
            !movingIds.has(other.id) &&
            other.status !== 'CANCELLED' &&
            candidates.some(
              (pickup) =>
                pickup.streetId === other.streetId &&
                pickup.wasteType === other.wasteType &&
                addDays(dateStringOf(pickup.date), shiftDays) ===
                  dateStringOf(other.date),
            ),
        );
        if (clash) {
          throw conflict(
            'PICKUP_DATE_CLASH',
            'A pickup already exists for that street, waste type and date',
          );
        }

        for (const pickup of candidates) {
          await Pickup.where({ id: pickup.id }).updateFirst({
            date: addDays(dateStringOf(pickup.date), shiftDays),
            changed: true,
            reason: input.reason,
          });
        }
      } else if (candidates.length > 0) {
        await Pickup.where((pickup) =>
          pickup.id.in(candidates.map((pickup) => pickup.id)),
        ).updateAll({
          status: 'CANCELLED',
          changed: true,
          reason: input.reason,
        });
      }

      if (candidates.length > 0) {
        // Free reminder claims so a moved pickup is re-reminded the day
        // before its new date (Notification is unique per user/pickup/kind).
        await Notification.where((notification) =>
          notification.pickupId.in(candidates.map((pickup) => pickup.id)),
        ).deleteAll();

        await Barangay.where({ id: user.barangayId }).updateFirst({
          scheduleUpdatedAt: new Date(),
        });

        await this.record(tx.orm.public, {
          actorId: user.id,
          barangayId: user.barangayId,
          action:
            input.action === 'MOVE'
              ? 'PICKUP_RANGE_MOVED'
              : 'PICKUP_RANGE_CANCELLED',
          entityType: 'PickupRange',
          entityId: null,
          summary:
            input.action === 'MOVE'
              ? `Moved ${candidates.length} pickup(s) from ${input.fromDate} to ${input.toDate} by ${input.shiftDays} day(s): ${input.reason}`
              : `Cancelled ${candidates.length} pickup(s) from ${input.fromDate} to ${input.toDate}: ${input.reason}`,
        });
      }

      this.logger.log(
        `Applied range ${input.action} to ${candidates.length} pickup(s) in barangay ${user.barangayId}`,
      );

      return rangeExceptionsResultSchema.parse({
        updated: candidates.length,
        action: input.action,
        fromDate: input.fromDate,
        toDate: input.toDate,
        shiftDays: input.shiftDays ?? null,
        reason: input.reason,
      });
    });
  }
}
