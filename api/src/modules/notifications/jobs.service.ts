import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  addDays,
  confirmDeadline,
  todayInManila,
} from '../../common/utils/schedule.js';
import { GenerationService } from '../pickups/generation.service.js';
import { PushSender, type PushMessage } from './push-sender.js';

const ALERT_WINDOW = 48 * 60 * 60 * 1000;

const deadlineOf = (p: { date: string; endTime: string }) =>
  confirmDeadline(p.date, p.endTime.slice(0, 5)).getTime();

type Kind = 'REMINDER' | 'UNCONFIRMED';
type PickupRef = { id: number; streetId: number };

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: PushSender,
    private readonly generation: GenerationService,
  ) {}

  async runGeneration(now: Date): Promise<void> {
    const { ScheduleRule } = this.prisma.db.orm.public;
    const rules = await ScheduleRule.where({ active: true }).all();
    const from = todayInManila(now);

    for (const rule of rules) {
      try {
        await this.generation.generate(rule.id, from);
      } catch (error) {
        this.logger.error(
          `Failed to generate pickups for rule ${rule.id}`,
          error,
        );
      }
    }
  }

  async runReminders(now: Date): Promise<void> {
    const { Pickup } = this.prisma.db.orm.public;

    const pickups = await Pickup.where({
      status: 'SCHEDULED',
      date: addDays(todayInManila(now), 1),
    }).all();

    await this.notify(pickups, 'REMINDER', 'primaryUserId', (n) => ({
      title: "Tomorrow's pickups",
      body: `You have ${n} scheduled pickups for tomorrow.`,
      url: '/pickups',
    }));
  }

  async runUnconfirmed(now: Date): Promise<void> {
    const today = todayInManila(now);

    await this.prisma.db.transaction(async (tx) => {
      const { Pickup, Street, Barangay } = tx.orm.public;
      const open = await Pickup.where({ status: 'SCHEDULED' })
        .where((p) => p.date.lte(today))
        .all();
      const ids = open
        .filter((p) => deadlineOf(p) <= now.getTime())
        .map((p) => p.id);
      if (ids.length === 0) return;

      const marked = await Pickup.where({ status: 'SCHEDULED' })
        .where((p) => p.id.in(ids))
        .where((p) => p.date.lte(today))
        .updateAll({ status: 'UNCONFIRMED' });
      if (marked.length === 0) return;

      const streetIds = [...new Set(marked.map((p) => p.streetId))];
      const streets = await Street.where((s) => s.id.in(streetIds)).all();
      const barangayIds = [...new Set(streets.map((s) => s.barangayId))];
      await Barangay.where((b) => b.id.in(barangayIds)).updateAll({
        scheduleUpdatedAt: new Date(),
      });
    });

    const { Pickup } = this.prisma.db.orm.public;
    const recent = await Pickup.where({ status: 'UNCONFIRMED' })
      .where((p) => p.date.gte(addDays(today, -3)))
      .where((p) => p.date.lte(today))
      .all();
    const overdue = recent.filter(
      (p) => now.getTime() - deadlineOf(p) <= ALERT_WINDOW,
    );

    await this.notify(overdue, 'UNCONFIRMED', 'backupUserId', (n) => ({
      title: 'Unconfirmed pickups',
      body: `${n} pickup(s) were not confirmed.`,
      url: '/pickups',
    }));
  }

  private async notify(
    pickups: PickupRef[],
    kind: Kind,
    recipient: 'primaryUserId' | 'backupUserId',
    message: (count: number) => PushMessage,
  ): Promise<void> {
    if (pickups.length === 0) return;
    const { Street, Barangay } = this.prisma.db.orm.public;

    const streetIds = [...new Set(pickups.map((p) => p.streetId))];
    const streets = await Street.where((s) => s.id.in(streetIds)).all();
    const barangayIds = [...new Set(streets.map((s) => s.barangayId))];
    const barangays = await Barangay.where((b) => b.id.in(barangayIds)).all();

    for (const barangay of barangays) {
      const userId = barangay[recipient];
      if (userId == null) {
        this.logger.warn(`Barangay ${barangay.id} has no ${recipient}`);
        continue;
      }

      const own = new Set(
        streets.filter((s) => s.barangayId === barangay.id).map((s) => s.id),
      );
      let fresh = 0;
      for (const pickup of pickups.filter((p) => own.has(p.streetId))) {
        if (await this.claim(userId, pickup.id, kind)) fresh++;
      }
      if (fresh > 0) await this.push(userId, message(fresh));
    }
  }

  private async claim(
    userId: number,
    pickupId: number,
    kind: Kind,
  ): Promise<boolean> {
    try {
      await this.prisma.db.orm.public.Notification.create({
        userId,
        pickupId,
        kind,
      });
      return true;
    } catch (error) {
      if ((error as { sqlState?: string }).sqlState === '23505') return false;
      throw error;
    }
  }

  private async push(userId: number, msg: PushMessage): Promise<void> {
    const { PushSubscription } = this.prisma.db.orm.public;
    const subs = await PushSubscription.where({ userId }).all();

    for (const sub of subs) {
      try {
        if ((await this.sender.send(sub, msg)) === 'gone') {
          await PushSubscription.where({ id: sub.id }).deleteAll();
        }
      } catch (error) {
        this.logger.error(
          `Failed to send push notification to user ${userId}`,
          error,
        );
      }
    }
  }
}
