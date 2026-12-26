import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { ClockService } from '../../common/time/clock.service.js';
import {
  isReportable,
  manilaDate,
  REPORT_WINDOW_MS,
} from '../reports/report-window.js';

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  private get orm() {
    return this.prisma.db.orm.public;
  }

  findBarangays() {
    return this.orm.Barangay.select('id', 'name', 'isDemo')
      .orderBy((b) => b.name.asc())
      .all();
  }

  async findStreets(barangayId: number) {
    const barangay = await this.orm.Barangay.first({ id: barangayId });
    if (!barangay) throw new NotFoundException('Barangay not found');

    return this.orm.Street.where({ barangayId })
      .select('id', 'name')
      .orderBy((s) => s.name.asc())
      .all();
  }

  async findPickups(streetId: number) {
    const street = await this.orm.Street.first({ id: streetId });
    if (!street) throw new NotFoundException('Street not found');

    const barangay = await this.orm.Barangay.first({ id: street.barangayId });
    if (!barangay) throw new NotFoundException('Barangay not found');

    const now = this.clock.now();
    const today = manilaDate(now);
    const since = manilaDate(new Date(now.getTime() - REPORT_WINDOW_MS));

    const pickups = await this.orm.Pickup.where({
      streetId,
    })
      .select(
        'id',
        'date',
        'startTime',
        'endTime',
        'wasteType',
        'collectedBy',
        'status',
        'reason',
        'changed',
      )
      .orderBy([
        (p) => p.date.asc(),
        (p) => p.startTime.asc(),
        (p) => p.id.asc(),
      ]);

    const upcoming = await pickups.where((p) => p.date.gte(today)).all();
    const recent = await pickups
      .where((p) => p.date.gte(since))
      .where((p) => p.date.lte(today))
      .all();

    return {
      street: { id: street.id, name: street.name },
      barangay: { id: barangay.id, name: barangay.name },
      isDemo: barangay.isDemo,
      updatedAt: barangay.scheduleUpdatedAt,
      pickups: upcoming.slice(0, 6),
      recentPickups: recent.filter((p) => isReportable(p, now)),
    };
  }
}
