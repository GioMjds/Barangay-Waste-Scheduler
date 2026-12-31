import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  DomainException,
  conflict,
  notFound,
} from '../../common/exceptions/domain.exception.js';
import { todayInManila } from '../../common/utils/schedule.js';
import type { AuthUser } from '../auth/auth.types.js';
import {
  pickupPageSchema,
  pickupResponseSchema,
  type ApplyExceptionsInput,
  type ListPickupsQuery,
  type PickupPage,
  type PickupResponse,
  type UpdatePickupStatusInput,
} from './pickups.schema.js';

@Injectable()
export class PickupsService {
  private readonly logger = new Logger(PickupsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(
    user: AuthUser,
    { from, to, status, limit, offset }: ListPickupsQuery,
  ): Promise<PickupPage> {
    const streets = await this.prisma.db.orm.public.Street.where({
      barangayId: user.barangayId,
    }).all();

    if (streets.length === 0) return { items: [], total: 0, limit, offset };

    const streetIds = streets.map((street) => street.id);

    let query = this.prisma.db.orm.public.Pickup.where((pickup) =>
      pickup.streetId.in(streetIds),
    );

    if (from) query = query.where((pickup) => pickup.date.gte(from));
    if (to) query = query.where((pickup) => pickup.date.lte(to));
    if (status) query = query.where({ status });

    const [rows, { total }] = await Promise.all([
      query
        .orderBy([
          (pickup) => pickup.date.asc(),
          (pickup) => pickup.startTime.asc(),
          (pickup) => pickup.id.asc(),
        ])
        .limit(limit)
        .offset(offset)
        .all(),
      query.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);

    return pickupPageSchema.parse({ items: rows, total, limit, offset });
  }

  async applyExceptions(
    user: AuthUser,
    input: ApplyExceptionsInput,
    now: Date = new Date(),
  ): Promise<PickupResponse[]> {
    const ids = [...new Set(input.pickupIds)];

    if (input.action === 'MOVE') {
      if (!input.newDate) {
        throw new DomainException(
          'VALIDATION_FAILED',
          'newDate is required when moving a pickup',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (input.newDate < todayInManila(now)) {
        throw new DomainException(
          'PICKUP_DATE_IN_PAST',
          'New date cannot be in the past',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    return this.prisma.db.transaction(async (tx) => {
      const { Pickup, Street, Barangay } = tx.orm.public;

      const pickups = await Pickup.where((pickup) =>
        pickup.id.in(ids),
      ).all();

      if (pickups.length !== ids.length) {
        throw notFound('PICKUP_NOT_FOUND', 'Pickup not found');
      }

      const streetIds = [...new Set(pickups.map((pickup) => pickup.streetId))];
      const streets = await Street.where((street) =>
        street.id.in(streetIds),
      ).all();
      const streetById = new Map(streets.map((street) => [street.id, street]));

      const outOfScope = pickups.some((pickup) => {
        const street = streetById.get(pickup.streetId);
        return !street || street.barangayId !== user.barangayId;
      });
      if (outOfScope) {
        throw notFound('PICKUP_NOT_FOUND', 'Pickup not found');
      }

      if (pickups.some((pickup) => pickup.status !== 'SCHEDULED')) {
        throw conflict(
          'PICKUP_NOT_SCHEDULED',
          'Only scheduled pickups can be moved or cancelled',
        );
      }

      if (input.action === 'MOVE') {
        const newDate = input.newDate!;

        const batchKeys = pickups.map(
          (pickup) => `${pickup.streetId}:${pickup.wasteType}`,
        );
        if (new Set(batchKeys).size !== batchKeys.length) {
          throw conflict(
            'PICKUP_DATE_CLASH',
            'A pickup already exists for that street, waste type and date',
          );
        }

        const onDate = await Pickup.where({ date: newDate }).all();
        const clash = onDate.some(
          (other) =>
            !ids.includes(other.id) &&
            other.status !== 'CANCELLED' &&
            pickups.some(
              (pickup) =>
                pickup.streetId === other.streetId &&
                pickup.wasteType === other.wasteType,
            ),
        );
        if (clash) {
          throw conflict(
            'PICKUP_DATE_CLASH',
            'A pickup already exists for that street, waste type and date',
          );
        }

        await Pickup.where((pickup) => pickup.id.in(ids)).updateAll({
          date: newDate,
          changed: true,
          reason: input.reason,
        });
      } else {
        await Pickup.where((pickup) => pickup.id.in(ids)).updateAll({
          status: 'CANCELLED',
          changed: true,
          reason: input.reason,
        });
      }

      await Barangay.where({ id: user.barangayId }).updateFirst({
        scheduleUpdatedAt: new Date(),
      });

      const updated = await Pickup.where((pickup) => pickup.id.in(ids))
        .orderBy([
          (pickup) => pickup.date.asc(),
          (pickup) => pickup.startTime.asc(),
        ])
        .all();

      this.logger.log(
        `Applied ${input.action} to ${ids.length} pickup(s) in barangay ${user.barangayId}`,
      );

      return pickupResponseSchema.array().parse(updated);
    });
  }

  async setStatus(
    user: AuthUser,
    id: number,
    input: UpdatePickupStatusInput,
    now: Date = new Date(),
  ): Promise<PickupResponse> {
    return this.prisma.db.transaction(async (tx) => {
      const { Pickup, Street, Barangay } = tx.orm.public;

      const pickup = await Pickup.where({ id }).first();
      if (!pickup) throw notFound('PICKUP_NOT_FOUND', 'Pickup not found');

      const street = await Street.where({ id: pickup.streetId }).first();
      if (!street || street.barangayId !== user.barangayId) {
        throw notFound('PICKUP_NOT_FOUND', 'Pickup not found');
      }

      if (pickup.status === 'CANCELLED') {
        throw conflict(
          'PICKUP_CANCELLED',
          'A cancelled pickup cannot be confirmed',
        );
      }

      if (pickup.date > todayInManila(now)) {
        throw conflict(
          'PICKUP_IN_FUTURE',
          'A future pickup cannot be confirmed yet',
        );
      }

      const alreadyConfirmed =
        pickup.status === 'COLLECTED' || pickup.status === 'MISSED';
      if (alreadyConfirmed && user.role !== 'OFFICIAL') {
        throw new DomainException(
          'FORBIDDEN',
          'Only an official can correct a confirmed pickup',
          HttpStatus.FORBIDDEN,
        );
      }

      const updated = await Pickup.where({ id }).updateFirst({
        status: input.status,
      });

      await Barangay.where({ id: user.barangayId }).updateFirst({
        scheduleUpdatedAt: new Date(),
      });

      this.logger.log(
        `Set pickup ${id} to ${input.status} in barangay ${user.barangayId}`,
      );

      return pickupResponseSchema.parse(updated!);
    });
  }
}
