import { Injectable } from '@nestjs/common';
import type { HealthIndicatorResult } from '@nestjs/terminus';
import { PrismaService } from '../database/prisma.service.js';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(private readonly prisma: PrismaService) {}

  async pingCheck(key: string): Promise<HealthIndicatorResult> {
    try {
      const plan = this.prisma.db.raw.sql`SELECT 1 AS ok`
        .returnsRow({ ok: 'pg/int4@1' })
        .build();
      await this.prisma.db.query(plan);
      return { [key]: { status: 'up' } };
    } catch {
      return { [key]: { status: 'down', message: 'Database unreachable' } };
    }
  }
}
