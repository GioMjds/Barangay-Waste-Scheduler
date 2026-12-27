import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  ruleResponseSchema,
  type RuleInput,
  type RuleOutput,
} from './rules.schema.js';

@Injectable()
export class RulesService {
  constructor(private readonly prisma: PrismaService) {}

  private get rules() {
    return this.prisma.db.orm.public.ScheduleRule;
  }

  private inBarangay(barangayId: number) {
    return this.rules.where((rule) =>
      rule.street.some((street) => street.barangayId.eq(barangayId)),
    );
  }

  async findAll(
    barangayId: number,
    streetId?: number,
    active?: boolean,
  ): Promise<RuleOutput[]> {
    let query = this.inBarangay(barangayId).orderBy((rule) =>
      rule.updatedAt.desc(),
    );

    if (streetId !== undefined) query = query.where({ streetId });
    if (active !== undefined) query = query.where({ active });

    return ruleResponseSchema.array().parse(await query.all());
  }

  async create(barangayId: number, input: RuleInput): Promise<RuleOutput> {
    return this.prisma.db.transaction(async (tx) => {
      const street = await tx.orm.public.Street.first({ id: input.streetId });
      if (!street || street.barangayId !== barangayId)
        throw new NotFoundException(
          `Street with id ${input.streetId} not found`,
        );

      const row = await tx.orm.public.ScheduleRule.create({
        streetId: input.streetId,
        wasteType: input.wasteType,
        weekdays: input.weekdays,
        startTime: input.startTime,
        endTime: input.endTime,
        collectedBy: input.collectedBy,
      });
      await tx.orm.public.Barangay.where({ id: street.barangayId }).updateFirst(
        { scheduleUpdatedAt: new Date() },
      );

      return ruleResponseSchema.parse(row);
    });
  }

  async update(
    barangayId: number,
    id: number,
    input: RuleInput,
  ): Promise<RuleOutput> {
    return this.prisma.db.transaction(async (tx) => {
      const existing = await tx.orm.public.ScheduleRule.first({ id });
      if (!existing)
        throw new NotFoundException(`Rule with id ${id} not found`);

      const street = await tx.orm.public.Street.first({
        id: existing.streetId,
      });
      if (!street || street.barangayId !== barangayId)
        throw new NotFoundException(`Rule with id ${id} not found`);

      const row = await tx.orm.public.ScheduleRule.where({ id }).updateFirst({
        wasteType: input.wasteType,
        weekdays: input.weekdays,
        startTime: input.startTime,
        endTime: input.endTime,
        collectedBy: input.collectedBy,
      });
      if (!row) throw new NotFoundException(`Rule with id ${id} not found`);

      await tx.orm.public.Barangay.where({
        id: street.barangayId,
      }).updateFirst({
        scheduleUpdatedAt: new Date(),
      });

      return ruleResponseSchema.parse(row);
    });
  }

  async remove(barangayId: number, id: number): Promise<void> {
    try {
      await this.prisma.db.transaction(async (tx) => {
        const existing = await tx.orm.public.ScheduleRule.first({ id });
        if (!existing) {
          throw new NotFoundException(`Rule id ${id} not found`);
        }

        const street = await tx.orm.public.Street.first({
          id: existing.streetId,
        });
        if (!street || street.barangayId !== barangayId) {
          throw new NotFoundException(`Rule id ${id} not found`);
        }

        await tx.orm.public.ScheduleRule.where({ id }).deleteFirst();

        await tx.orm.public.Barangay.where({
          id: street.barangayId,
        }).updateFirst({ scheduleUpdatedAt: new Date() });
      });
    } catch (error) {
      const { sqlState } = error as { sqlState?: string };
      if (sqlState === '23503' || sqlState === '23001') {
        throw new ConflictException(
          'This rule already has pickups, so it cannot be deleted',
        );
      }
      throw error;
    }
  }
}
