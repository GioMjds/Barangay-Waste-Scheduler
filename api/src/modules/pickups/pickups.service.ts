import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { ListPickupsQuery } from './pickups.schema.js';

@Injectable()
export class PickupsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ from, to, status }: ListPickupsQuery) {
    let query = this.prisma.db.orm.public.Pickup.orderBy([
      (pickup) => pickup.date.asc(),
      (pickup) => pickup.startTime.asc(),
    ]);

    if (from) query = query.where((pickup) => pickup.date.gte(from));
    if (to) query = query.where((pickup) => pickup.date.lte(to));
    if (status) query = query.where({ status });

    const rows = await query.all();

    return rows.map((row) => ({
      ...row,
      startTime: row.startTime.slice(0, 5),
      endTime: row.endTime.slice(0, 5),
    }));
  }
}
