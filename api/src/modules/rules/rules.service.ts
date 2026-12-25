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

  async findAll(streetId?: number, active?: boolean): Promise<RuleOutput[]> {
    let query = this.rules.orderBy((rule) => rule.updatedAt.desc());

    if (streetId !== undefined) query = query.where({ streetId });
    if (active !== undefined) query = query.where({ active });

    return ruleResponseSchema.array().parse(await query.all());
  }

  async create(input: RuleInput): Promise<RuleOutput> {
    return this.prisma.db.transaction(async (tx) => {
      const street = await tx.orm.public.Street.first({ id: input.streetId });
      if (!street)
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

  async update(id: number, input: RuleInput): Promise<RuleOutput> {
    return this.prisma.db.transaction(async (tx) => {
      const row = await tx.orm.public.ScheduleRule.where({ id }).updateFirst({
        wasteType: input.wasteType,
        weekdays: input.weekdays,
        startTime: input.startTime,
        endTime: input.endTime,
        collectedBy: input.collectedBy,
      });
      if (!row) throw new NotFoundException(`Rule with id ${id} not found`);

      const street = await tx.orm.public.Street.first({ id: row.streetId });
      await tx.orm.public.Barangay.where({
        id: street!.barangayId,
      }).updateFirst({
        scheduleUpdatedAt: new Date(),
      });

      return ruleResponseSchema.parse(row);
    });
  }

  async remove(id: number): Promise<void> {
    try {
      await this.prisma.db.transaction(async (tx) => {
        const row = await tx.orm.public.ScheduleRule.where({
          id,
        }).deleteFirst();
        if (!row) {
          throw new NotFoundException(`Rule id ${id} not found`);
        }

        const street = await tx.orm.public.Street.first({ id: row.streetId });
        await tx.orm.public.Barangay.where({
          id: street!.barangayId,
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
