import { Test } from '@nestjs/testing';
import {
  RequestMethod,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  addDays,
  todayInManila,
} from '../src/common/utils/schedule.js';

const TEST_PASSWORD = 'task-six-test-password';
const TEST_JWT_SECRET = 'task-six-test-jwt-secret-at-least-32-characters';

type Row = Record<string, unknown>;

interface FilterDescriptor {
  field: string;
  op: 'eq' | 'gte' | 'lte' | 'in';
  value: unknown;
}

interface OrderDescriptor {
  field: string;
  dir: 'asc' | 'desc';
}

type Filter = FilterDescriptor | Row;

class FieldExpr {
  constructor(private readonly field: string) {}

  gte(value: unknown): FilterDescriptor {
    return { field: this.field, op: 'gte', value };
  }

  lte(value: unknown): FilterDescriptor {
    return { field: this.field, op: 'lte', value };
  }

  in(value: unknown[]): FilterDescriptor {
    return { field: this.field, op: 'in', value };
  }

  asc(): OrderDescriptor {
    return { field: this.field, dir: 'asc' };
  }

  desc(): OrderDescriptor {
    return { field: this.field, dir: 'desc' };
  }
}

type Fields = Record<string, FieldExpr>;

function fieldProxy(): Fields {
  return new Proxy({} as Fields, {
    get: (_target, prop) => new FieldExpr(String(prop)),
  });
}

function matches(row: Row, filter: Filter): boolean {
  if ('field' in filter && 'op' in filter) {
    const descriptor = filter as FilterDescriptor;
    const value = row[descriptor.field];
    switch (descriptor.op) {
      case 'eq':
        return value === descriptor.value;
      case 'gte':
        return String(value) >= String(descriptor.value);
      case 'lte':
        return String(value) <= String(descriptor.value);
      case 'in':
        return (descriptor.value as unknown[]).includes(value);
    }
  }
  return Object.entries(filter).every(
    ([key, value]) => row[key] === value,
  );
}

function normalizeFilter(
  filter: Filter | ((fields: Fields) => FilterDescriptor),
): Filter {
  return typeof filter === 'function'
    ? (filter as (fields: Fields) => FilterDescriptor)(fieldProxy())
    : filter;
}

class FakeQuery {
  constructor(
    private readonly rows: Row[],
    private readonly filters: Filter[] = [],
    private readonly orders: OrderDescriptor[] = [],
    private readonly limitValue?: number,
    private readonly offsetValue: number = 0,
  ) {}

  where(
    filter: Filter | ((fields: Fields) => FilterDescriptor),
  ): FakeQuery {
    return new FakeQuery(
      this.rows,
      [...this.filters, normalizeFilter(filter)],
      this.orders,
      this.limitValue,
      this.offsetValue,
    );
  }

  orderBy(
    spec:
      | ((fields: Fields) => OrderDescriptor)
      | Array<(fields: Fields) => OrderDescriptor>,
  ): FakeQuery {
    const list = Array.isArray(spec) ? spec : [spec];
    const orders = list.map((fn) => fn(fieldProxy()));
    return new FakeQuery(
      this.rows,
      this.filters,
      orders,
      this.limitValue,
      this.offsetValue,
    );
  }

  limit(count: number): FakeQuery {
    return new FakeQuery(
      this.rows,
      this.filters,
      this.orders,
      count,
      this.offsetValue,
    );
  }

  offset(count: number): FakeQuery {
    return new FakeQuery(
      this.rows,
      this.filters,
      this.orders,
      this.limitValue,
      count,
    );
  }

  async aggregate<T extends Record<string, number>>(
    spec: (aggregate: { count: () => number }) => T,
  ): Promise<T> {
    return spec({ count: () => this.matching().length });
  }

  private matching(): Row[] {
    const rows = this.rows.filter((row) =>
      this.filters.every((filter) => matches(row, filter)),
    );
    if (this.orders.length > 0) {
      rows.sort((a, b) => {
        for (const order of this.orders) {
          const av = String(a[order.field]);
          const bv = String(b[order.field]);
          if (av !== bv) {
            return order.dir === 'asc'
              ? av.localeCompare(bv)
              : bv.localeCompare(av);
          }
        }
        return 0;
      });
    }
    return rows;
  }

  async all(): Promise<Row[]> {
    const rows = this.matching();
    const end =
      this.limitValue === undefined
        ? undefined
        : this.offsetValue + this.limitValue;
    return rows
      .slice(this.offsetValue, end)
      .map((row) => ({ ...row }));
  }

  async first(filter?: Row): Promise<Row | null> {
    const query = filter ? this.where(filter) : this;
    const [row] = query.matching();
    return row ? { ...row } : null;
  }

  async updateFirst(patch: Row): Promise<Row | null> {
    const [row] = this.matching();
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  }

  async updateAll(patch: Row): Promise<number> {
    const rows = this.matching();
    for (const row of rows) Object.assign(row, patch);
    return rows.length;
  }
}

const tables: Record<'users' | 'streets' | 'barangays' | 'pickups', Row[]> = {
  users: [],
  streets: [],
  barangays: [],
  pickups: [],
};

const models = {
  User: new FakeQuery(tables.users),
  Street: new FakeQuery(tables.streets),
  Barangay: new FakeQuery(tables.barangays),
  Pickup: new FakeQuery(tables.pickups),
};

const tx = { orm: { public: models } };

const prismaMock = {
  db: {
    orm: { public: models },
    transaction: async <T>(fn: (tx: typeof tx) => Promise<T>): Promise<T> => {
      const snapshot = structuredClone(tables);
      try {
        return await fn(tx);
      } catch (error) {
        for (const key of Object.keys(tables) as Array<keyof typeof tables>) {
          tables[key].splice(0, tables[key].length, ...snapshot[key]);
        }
        throw error;
      }
    },
  },
};

const today = todayInManila(new Date());
const future = addDays(today, 7);
const future2 = addDays(today, 14);
const future3 = addDays(today, 21);
const past = addDays(today, -1);

function makePickup(overrides: Row): Row {
  return {
    id: 0,
    ruleId: 1,
    streetId: 100,
    wasteType: 'RESIDUAL',
    collectedBy: 'BARANGAY',
    originalDate: future,
    date: future,
    startTime: '06:00:00',
    endTime: '09:00:00',
    status: 'SCHEDULED',
    reason: null,
    changed: false,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

let passwordHash = '';

function resetTables(): void {
  tables.users.splice(
    0,
    tables.users.length,
    { id: 101, email: 'official10@example.test', passwordHash, role: 'OFFICIAL', barangayId: 10 },
    { id: 102, email: 'collector10@example.test', passwordHash, role: 'COLLECTOR', barangayId: 10 },
    { id: 103, email: 'official20@example.test', passwordHash, role: 'OFFICIAL', barangayId: 20 },
  );
  tables.barangays.splice(
    0,
    tables.barangays.length,
    { id: 10, name: 'B10', scheduleUpdatedAt: new Date('2026-01-01T00:00:00Z') },
    { id: 20, name: 'B20', scheduleUpdatedAt: new Date('2026-01-01T00:00:00Z') },
  );
  tables.streets.splice(
    0,
    tables.streets.length,
    { id: 100, name: 'Main', barangayId: 10 },
    { id: 101, name: 'Second', barangayId: 10 },
    { id: 200, name: 'Other', barangayId: 20 },
  );
  tables.pickups.splice(
    0,
    tables.pickups.length,
    makePickup({ id: 1, originalDate: future, date: future }),
    makePickup({ id: 2, ruleId: 2, originalDate: future2, date: future2 }),
    makePickup({
      id: 3,
      ruleId: 3,
      wasteType: 'BIODEGRADABLE',
      originalDate: future,
      date: future,
    }),
    makePickup({
      id: 4,
      ruleId: 4,
      originalDate: today,
      date: today,
    }),
    makePickup({
      id: 5,
      ruleId: 5,
      originalDate: today,
      date: today,
      status: 'UNCONFIRMED',
    }),
    makePickup({
      id: 6,
      ruleId: 6,
      originalDate: today,
      date: today,
      status: 'COLLECTED',
    }),
    makePickup({
      id: 7,
      ruleId: 7,
      originalDate: today,
      date: today,
      status: 'CANCELLED',
      reason: 'Holiday',
      changed: true,
    }),
    makePickup({
      id: 9,
      ruleId: 9,
      streetId: 200,
      originalDate: future,
      date: future,
    }),
  );
}

function pickupById(id: number): Row {
  return tables.pickups.find((pickup) => pickup.id === id)!;
}

describe('Pickups exceptions and confirmation (e2e)', () => {
  let app: Awaited<
    ReturnType<
      Awaited<
        ReturnType<
          (typeof import('@nestjs/testing'))['Test']['createTestingModule']
        >
      >['createNestApplication']
    >
  >;

  const tokens: Record<string, string> = {};

  const originalJwtSecret = process.env.JWT_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalCorsOrigin = process.env.CORS_ORIGIN;

  async function login(email: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: TEST_PASSWORD })
      .expect(200);
    return response.body.accessToken as string;
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = 'http://localhost:5173';

    passwordHash = await bcrypt.hash(TEST_PASSWORD, 4);
    resetTables();

    const { AppModule } = await import('../src/app.module.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());

    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.setGlobalPrefix('api', {
      exclude: [
        { path: 'health/live', method: RequestMethod.GET },
        { path: 'health/ready', method: RequestMethod.GET },
      ],
    });
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    await app.init();

    tokens.official = await login('official10@example.test');
    tokens.collector = await login('collector10@example.test');
    tokens.otherOfficial = await login('official20@example.test');
  });

  beforeEach(() => {
    resetTables();
  });

  afterAll(async () => {
    await app.close();

    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }

    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }
  });

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('lists only the signed-in barangay pickups and honours filters', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/pickups')
      .set(as(tokens.official))
      .expect(200);

    const body = response.body as { items: Row[]; total: number };
    const ids = body.items.map((pickup) => pickup.id);
    expect(ids).toContain(1);
    expect(ids).not.toContain(9);
    expect(body.total).toBe(7);

    const filtered = await request(app.getHttpServer())
      .get(`/api/v1/pickups?from=${today}&to=${today}&status=SCHEDULED`)
      .set(as(tokens.collector))
      .expect(200);

    const filteredBody = filtered.body as { items: Row[]; total: number };
    expect(filteredBody.items.map((pickup) => pickup.id)).toEqual([4]);
    expect(filteredBody.total).toBe(1);

    const firstPage = await request(app.getHttpServer())
      .get('/api/v1/pickups?limit=3&offset=0')
      .set(as(tokens.official))
      .expect(200);
    const secondPage = await request(app.getHttpServer())
      .get('/api/v1/pickups?limit=3&offset=3')
      .set(as(tokens.official))
      .expect(200);

    const firstBody = firstPage.body as { items: Row[]; total: number };
    const secondBody = secondPage.body as { items: Row[]; total: number };
    expect(firstBody.items).toHaveLength(3);
    expect(secondBody.items).toHaveLength(3);
    expect(firstBody.total).toBe(7);
    expect(secondBody.total).toBe(7);
    const pagedIds = [
      ...firstBody.items.map((pickup) => pickup.id),
      ...secondBody.items.map((pickup) => pickup.id),
    ];
    expect(new Set(pagedIds).size).toBe(6);
  });

  it('moves a pickup keeping originalDate, sets changed and reason, bumps updatedAt', async () => {
    const before = tables.barangays.find((b) => b.id === 10)!
      .scheduleUpdatedAt as Date;

    const response = await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({
        pickupIds: [1],
        action: 'MOVE',
        newDate: future3,
        reason: 'Truck unavailable',
      })
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({
      id: 1,
      date: future3,
      originalDate: future,
      status: 'SCHEDULED',
      changed: true,
      reason: 'Truck unavailable',
      startTime: '06:00',
      endTime: '09:00',
    });

    expect(pickupById(1)).toMatchObject({
      date: future3,
      originalDate: future,
      changed: true,
    });

    const after = tables.barangays.find((b) => b.id === 10)!
      .scheduleUpdatedAt as Date;
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });

  it('cancels a pickup with a reason', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({ pickupIds: [2], action: 'CANCEL', reason: 'Road works' })
      .expect(200);

    expect(pickupById(2)).toMatchObject({
      status: 'CANCELLED',
      date: future2,
      originalDate: future2,
      changed: true,
      reason: 'Road works',
    });
  });

  it('rejects a missing reason with 400 and changes nothing', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({ pickupIds: [1], action: 'MOVE', newDate: future3 })
      .expect(400);

    expect(pickupById(1)).toMatchObject({ date: future, changed: false });
  });

  it('rejects a MOVE without newDate and a past newDate', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({ pickupIds: [1], action: 'MOVE', reason: 'No date' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({ pickupIds: [1], action: 'MOVE', newDate: past, reason: 'Too late' })
      .expect(400);

    expect(pickupById(1)).toMatchObject({ date: future, changed: false });
  });

  it('rejects a clash on street, waste type and date with 409 and changes nothing', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({
        pickupIds: [1, 3],
        action: 'MOVE',
        newDate: future2,
        reason: 'Clash',
      })
      .expect(409);

    expect(response.body.statusCode).toBe(409);
    expect(pickupById(1)).toMatchObject({ date: future, changed: false });
    expect(pickupById(3)).toMatchObject({ date: future, changed: false });
  });

  it('rejects moving a non-SCHEDULED pickup with 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({
        pickupIds: [6],
        action: 'MOVE',
        newDate: future3,
        reason: 'Too late',
      })
      .expect(409);

    expect(pickupById(6)).toMatchObject({ status: 'COLLECTED', changed: false });
  });

  it('forbids collectors from exceptions and hides other barangays with 404', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.collector))
      .send({ pickupIds: [1], action: 'CANCEL', reason: 'Nope' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/pickups/exceptions')
      .set(as(tokens.official))
      .send({ pickupIds: [9], action: 'CANCEL', reason: 'Other barangay' })
      .expect(404);

    expect(pickupById(1)).toMatchObject({ status: 'SCHEDULED' });
    expect(pickupById(9)).toMatchObject({ status: 'SCHEDULED' });
  });

  it('lets a collector confirm SCHEDULED and UNCONFIRMED pickups', async () => {
    const collected = await request(app.getHttpServer())
      .patch('/api/v1/pickups/4/status')
      .set(as(tokens.collector))
      .send({ status: 'COLLECTED' })
      .expect(200);

    expect(collected.body).toMatchObject({ id: 4, status: 'COLLECTED' });

    const missed = await request(app.getHttpServer())
      .patch('/api/v1/pickups/5/status')
      .set(as(tokens.collector))
      .send({ status: 'MISSED' })
      .expect(200);

    expect(missed.body).toMatchObject({ id: 5, status: 'MISSED' });
  });

  it('rejects confirming a future pickup with 409', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/pickups/1/status')
      .set(as(tokens.official))
      .send({ status: 'COLLECTED' })
      .expect(409);

    expect(pickupById(1)).toMatchObject({ status: 'SCHEDULED' });
  });

  it('rejects confirming a cancelled pickup with 409', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/pickups/7/status')
      .set(as(tokens.collector))
      .send({ status: 'COLLECTED' })
      .expect(409);

    expect(pickupById(7)).toMatchObject({ status: 'CANCELLED' });
  });

  it('forbids a collector correcting COLLECTED but allows an official', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/pickups/6/status')
      .set(as(tokens.collector))
      .send({ status: 'MISSED' })
      .expect(403);

    expect(pickupById(6)).toMatchObject({ status: 'COLLECTED' });

    const corrected = await request(app.getHttpServer())
      .patch('/api/v1/pickups/6/status')
      .set(as(tokens.official))
      .send({ status: 'MISSED' })
      .expect(200);

    expect(corrected.body).toMatchObject({ id: 6, status: 'MISSED' });
  });

  it('hides another barangay pickup on status change with 404', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/pickups/9/status')
      .set(as(tokens.official))
      .send({ status: 'COLLECTED' })
      .expect(404);

    expect(pickupById(9)).toMatchObject({ status: 'SCHEDULED' });
  });

  it('rejects an invalid target status and unauthenticated access', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/pickups/4/status')
      .set(as(tokens.collector))
      .send({ status: 'SCHEDULED' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/pickups/4/status')
      .send({ status: 'COLLECTED' })
      .expect(401);

    await request(app.getHttpServer()).get('/api/v1/pickups').expect(401);
  });
});
