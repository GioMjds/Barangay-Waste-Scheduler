import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  todayInManila,
  addDays,
  pickupDates,
} from '../../common/utils/schedule.js';

const DAYS_AHEAD = 28;

export interface GenerationResult {
  rowsCreated: number;
  pickups: {
    ruleId: number;
    streetId: number;
    date: string;
    startTime: string;
    endTime: string;
    wasteType: string;
  }[];
}

@Injectable()
export class GenerationService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(
    ruleId: number,
    from: string,
    barangayId?: number,
  ): Promise<GenerationResult> {
    const today = todayInManila(new Date());
    const fromDate = from > today ? from : today;
    const toDate = addDays(fromDate, DAYS_AHEAD);

    return this.prisma.db.transaction(async (tx) => {
      const { ScheduleRule, Pickup, Notification, Street, Barangay } =
        tx.orm.public;

      const rule = await ScheduleRule.first({ id: ruleId });
      if (!rule) throw new NotFoundException(`Rule id ${ruleId} not found`);

      if (barangayId !== undefined) {
        const street = await Street.first({ id: rule.streetId });
        if (street?.barangayId !== barangayId) {
          throw new NotFoundException(
            `Rule id ${ruleId} not found in barangay id ${barangayId}`,
          );
        }
      }

      const weekdays = [...rule.weekdays];

      const existing = await Pickup.where({ ruleId })
        .where((pickup) => pickup.originalDate.gte(fromDate))
        .all();

      const untouched = existing.filter(
        (pickup) => pickup.status === 'SCHEDULED' && !pickup.changed,
      );

      const lastDate = existing.reduce(
        (latest, p) => (p.originalDate > latest ? p.originalDate : latest),
        toDate,
      );
      const valid = new Set(
        rule.active
          ? pickupDates(weekdays, fromDate, addDays(lastDate, 1))
          : [],
      );

      const staleIds = untouched
        .filter((pickup) => !valid.has(pickup.originalDate))
        .map((pickup) => pickup.id);

      if (staleIds.length > 0) {
        await Notification.where((n) => n.pickupId.in(staleIds)).deleteAll();
        await Pickup.where((p) => p.id.in(staleIds)).deleteAll();
      }

      const details = {
        wasteType: rule.wasteType,
        collectedBy: rule.collectedBy,
        startTime: rule.startTime,
        endTime: rule.endTime,
      };

      const outdatedIds = untouched
        .filter(
          (p) =>
            valid.has(p.originalDate) &&
            (p.wasteType !== details.wasteType ||
              p.collectedBy !== details.collectedBy ||
              p.startTime !== details.startTime ||
              p.endTime !== details.endTime),
        )
        .map((p) => p.id);

      if (outdatedIds.length > 0) {
        await Pickup.where((p) => p.id.in(outdatedIds)).updateAll(details);
      }

      const taken = new Set(existing.map((p) => p.originalDate));
      const missing = (
        rule.active ? pickupDates(weekdays, fromDate, toDate) : []
      ).filter((date) => !taken.has(date));

      const created =
        missing.length > 0
          ? await Pickup.createAll(
              missing.map((date) => ({
                ruleId,
                streetId: rule.streetId,
                originalDate: date,
                date,
                ...details,
              })),
              { onConflict: 'skip', conflictOn: ['ruleId', 'originalDate'] },
            )
          : [];

      if (staleIds.length + outdatedIds.length + created.length > 0) {
        const street = await Street.first({ id: rule.streetId });
        await Barangay.where({ id: street!.barangayId }).updateFirst({
          scheduleUpdatedAt: new Date(),
        });
      }

      return {
        rowsCreated: created.length,
        pickups: created.map((pickup) => ({
          ruleId: pickup.ruleId,
          streetId: pickup.streetId,
          date: pickup.date,
          startTime: pickup.startTime.slice(0, 5),
          endTime: pickup.endTime.slice(0, 5),
          wasteType: pickup.wasteType,
        })),
      };
    });
  }
}
