import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  streetResponseSchema,
  type CreateStreetInput,
  type StreetResponse,
  type UpdateStreetInput,
} from './streets.schema.js';

@Injectable()
export class StreetsService {
  constructor(private readonly prisma: PrismaService) {}

  private get streets() {
    return this.prisma.db.orm.public.Street;
  }

  async findAll(barangayId: number): Promise<StreetResponse[]> {
    const rows = await this.streets
      .where({ barangayId })
      .orderBy((street) => street.name.asc())
      .all();

    return streetResponseSchema.array().parse(rows);
  }

  async create(
    barangayId: number,
    input: CreateStreetInput,
  ): Promise<StreetResponse> {
    try {
      const row = await this.streets.create({
        name: input.name,
        barangayId,
      });

      return streetResponseSchema.parse(row);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(
    barangayId: number,
    id: number,
    input: UpdateStreetInput,
  ): Promise<StreetResponse> {
    try {
      const row = await this.streets
        .where({ id })
        .where({ barangayId })
        .updateFirst({ name: input.name });
      if (!row) throw new NotFoundException(`Street with id ${id} not found`);
      return streetResponseSchema.parse(row);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async remove(barangayId: number, id: number): Promise<void> {
    try {
      const row = await this.streets
        .where({ id })
        .where({ barangayId })
        .deleteFirst();
      if (!row) throw new NotFoundException(`Street with id ${id} not found`);
    } catch (error) {
      this.rethrow(error);
    }
  }

  private rethrow(error: unknown): never {
    const sqlState = (error as { sqlState?: string }).sqlState;

    if (sqlState === '23505') {
      throw new ConflictException('This barangay already has that street');
    }
    if (sqlState === '23503' || sqlState === '23001') {
      throw new ConflictException(
        'Barangay does not exist, or the street still has schedules or pickups',
      );
    }
    throw error;
  }
}
