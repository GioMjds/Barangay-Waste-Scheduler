import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ClockService } from '../../common/time/clock.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { isReportable } from './report-window.js';
import type { CreateReportInput } from './report.schema.js';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  private get orm() {
    return this.prisma.db.orm.public;
  }

  async create(pickupId: number, input: CreateReportInput) {
    const pickup = await this.orm.Pickup.first({ id: pickupId });
    if (!pickup) throw new NotFoundException('Pickup not found');
    if (!isReportable(pickup, this.clock.now())) {
      throw new UnprocessableEntityException('This pickup cannot be reported');
    }

    try {
      const report = await this.orm.MissedReport.create({
        pickupId,
        note: input.note || null,
      });
      return {
        id: report.id,
        status: report.status,
        createdAt: report.createdAt,
      };
    } catch (error) {
      if ((error as { sqlState?: string }).sqlState === '23505') {
        throw new ConflictException('This pickup already has an open report');
      }
      throw error;
    }
  }

  findAll(barangayId: number) {
    return this.inBarangay(barangayId)
      .include('pickup', (pickup) => pickup.include('street'))
      .orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()])
      .all();
  }

  async resolve(id: number, barangayId: number) {
    const found = await this.inBarangay(barangayId).where({ id }).first();
    if (!found) throw new NotFoundException('Report not found');

    return this.orm.MissedReport.where({ id }).updateFirst({
      status: 'RESOLVED',
    });
  }

  private inBarangay(barangayId: number) {
    return this.orm.MissedReport.where((report) =>
      report.pickup.some((pickup) =>
        pickup.street.some((street) => street.barangayId.eq(barangayId)),
      ),
    );
  }
}
