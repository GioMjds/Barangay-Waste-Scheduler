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

const TEST_PASSWORD = 'task-ten-test-password';
const TEST_JWT_SECRET = 'task-ten-test-jwt-secret-at-least-32-characters';

type Row = Record<string, unknown>;

interface FilterDescriptor {
  field: string;
  op: 'eq' | 'gte' | 'lte' | 'in';
  value: unknown;
}

interface RelationDescriptor {
  relation: string;
  predicate: FilterDescriptor;
}

interface OrderDescriptor {
  field: string;
  dir: 'asc' | 'desc';
}

type Filter =
  | FilterDescriptor
  | RelationDescriptor
  | Row
  | ((fields: Fields) => FilterDescriptor | RelationDescriptor);

type Fields = Record<string, FieldTarget>;

class FieldTarget {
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

  eq(value: unknown): FilterDescriptor {
    return { field: this.field, op: 'eq', value };
  }

  asc(): OrderDescriptor {
    return { field: this.field, dir: 'asc' };
  }

  desc(): OrderDescriptor {
    return { field: this.field, dir: 'desc' };
  }

  some(
    predicate: (fields: Fields) => FilterDescriptor,
  ): RelationDescriptor {
    return { relation: this.field, predicate: predicate(fieldProxy()) };
  }
}

function fieldProxy(): Fields {
  return new Proxy({} as Fields, {
    get: (_target, prop) => new FieldTarget(String(prop)),
  });
}

type RelationResolver = (row: Row, relation: string) => Row | null;

function matches(
  row: Row,
  filter: Exclude<Filter, (...args: never[]) => unknown>,
  resolveRelation?: RelationResolver,
): boolean {
  if ('relation' in filter) {
    const descriptor = filter as RelationDescriptor;
    const related = resolveRelation?.(row, descriptor.relation);
    return related ? matches(related, descriptor.predicate) : false;
  }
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
  return Object.entries(filter as Row).every(
    ([key, value]) => row[key] === value,
  );
}

function normalizeFilter(filter: Filter): Exclude<Filter, (...args: never[]) => unknown> {
  return typeof filter === 'function'
    ? (filter as (fields: Fields) => FilterDescriptor | RelationDescriptor)(
        fieldProxy(),
      )
    : filter;
}

class FakeQuery {
  constructor(
    private readonly rows: Row[],
    private readonly filters: Array<
      Exclude<Filter, (...args: never[]) => unknown>
    > = [],
    private readonly orders: OrderDescriptor[] = [],
    private readonly resolveRelation?: RelationResolver,
    private readonly defaults: Row = {},
  ) {}

  private clone(
    filters = this.filters,
    orders = this.orders,
  ): FakeQuery {
    return new FakeQuery(
      this.rows,
      filters,
      orders,
      this.resolveRelation,
      this.defaults,
    );
  }

  where(filter: Filter): FakeQuery {
    return this.clone([...this.filters, normalizeFilter(filter)]);
  }

  orderBy(
    spec:
      | ((fields: Fields) => OrderDescriptor)
      | Array<(fields: Fields) => OrderDescriptor>,
  ): FakeQuery {
    const list = Array.isArray(spec) ? spec : [spec];
    const orders = list.map((fn) => fn(fieldProxy()));
    return this.clone(this.filters, orders);
  }

  private matching(): Row[] {
    const rows = this.rows.filter((row) =>
      this.filters.every((filter) => matches(row, filter, this.resolveRelation)),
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
    return this.matching().map((row) => ({ ...row }));
  }

  async first(filter?: Row): Promise<Row | null> {
    const query = filter ? this.where(filter) : this;
    const [row] = query.matching();
    return row ? { ...row } : null;
  }

  async create(data: Row): Promise<Row> {
    const id =
      this.rows.reduce(
        (max, row) => Math.max(max, (row.id as number) ?? 0),
        0,
      ) + 1;
    const row: Row = {
      id,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      ...this.defaults,
      ...data,
    };
    this.rows.push(row);
    return { ...row };
  }

  async updateFirst(patch: Row): Promise<Row | null> {
    const [row] = this.matching();
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  }

  async deleteFirst(): Promise<Row | null> {
    const [row] = this.matching();
    if (!row) return null;
    const index = this.rows.indexOf(row);
    if (index >= 0) this.rows.splice(index, 1);
    return { ...row };
  }
}

const tables: Record<'users' | 'streets' | 'barangays' | 'rules', Row[]> = {
  users: [],
  streets: [],
  barangays: [],
  rules: [],
};

const models = {
  User: new FakeQuery(tables.users),
  Street: new FakeQuery(tables.streets),
  Barangay: new FakeQuery(tables.barangays),
  ScheduleRule: new FakeQuery(
    tables.rules,
    [],
    [],
    (row, relation) =>
      relation === 'street'
        ? (tables.streets.find((street) => street.id === row.streetId) ??
          null)
        : null,
    { active: true },
  ),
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

let passwordHash = '';

function makeRule(overrides: Row): Row {
  return {
    id: 0,
    streetId: 100,
    wasteType: 'RESIDUAL',
    weekdays: [1],
    startTime: '06:00',
    endTime: '08:00',
    collectedBy: 'BARANGAY',
    active: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function resetTables(): void {
  tables.users.splice(
    0,
    tables.users.length,
    {
      id: 101,
      email: 'official10@example.test',
      passwordHash,
      role: 'OFFICIAL',
      barangayId: 10,
    },
    {
      id: 102,
      email: 'collector10@example.test',
      passwordHash,
      role: 'COLLECTOR',
      barangayId: 10,
    },
    {
      id: 103,
      email: 'official20@example.test',
      passwordHash,
      role: 'OFFICIAL',
      barangayId: 20,
    },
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
    { id: 100, name: 'Main', barangayId: 10, createdAt: new Date('2026-01-01T00:00:00Z') },
    { id: 101, name: 'Second', barangayId: 10, createdAt: new Date('2026-01-01T00:00:00Z') },
    { id: 200, name: 'Other', barangayId: 20, createdAt: new Date('2026-01-01T00:00:00Z') },
  );
  tables.rules.splice(
    0,
    tables.rules.length,
    makeRule({ id: 1, streetId: 100 }),
    makeRule({ id: 2, streetId: 200 }),
  );
}

describe('Streets and rules scoping (e2e)', () => {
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

  const ruleBody = (streetId: number) => ({
    streetId,
    wasteType: 'RESIDUAL',
    weekdays: [1],
    startTime: '06:00',
    endTime: '08:00',
    collectedBy: 'BARANGAY',
  });

  it('rejects collector access to streets and rules with 403', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/streets')
      .set(as(tokens.collector))
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/rules')
      .set(as(tokens.collector))
      .send(ruleBody(100))
      .expect(403);

    await request(app.getHttpServer()).get('/api/v1/streets').expect(401);
  });

  it('returns only the caller barangay streets for an official', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/streets')
      .set(as(tokens.official))
      .expect(200);

    expect((response.body as Row[]).map((street) => street.id)).toEqual([
      100, 101,
    ]);

    const other = await request(app.getHttpServer())
      .get('/api/v1/streets?barangayId=10')
      .set(as(tokens.otherOfficial))
      .expect(200);

    expect((other.body as Row[]).map((street) => street.id)).toEqual([200]);
  });

  it('creates a street in the caller barangay regardless of body barangayId', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/streets')
      .set(as(tokens.official))
      .send({ name: 'Fresh', barangayId: 20 })
      .expect(201);

    expect(response.body).toMatchObject({ name: 'Fresh', barangayId: 10 });
    expect(
      tables.streets.find((street) => street.name === 'Fresh'),
    ).toMatchObject({ barangayId: 10 });
  });

  it('hides another barangay street on update and delete with 404', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/streets/200')
      .set(as(tokens.official))
      .send({ name: 'Hijacked' })
      .expect(404);

    await request(app.getHttpServer())
      .delete('/api/v1/streets/200')
      .set(as(tokens.official))
      .expect(404);

    expect(tables.streets.find((street) => street.id === 200)).toMatchObject({
      name: 'Other',
    });
  });

  it('rejects a rule against another barangay street with 404', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/rules')
      .set(as(tokens.official))
      .send(ruleBody(200))
      .expect(404);

    expect(tables.rules).toHaveLength(2);
  });

  it('lists only own barangay rules and creates own rules', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/rules')
      .set(as(tokens.official))
      .expect(200);

    expect((response.body as Row[]).map((rule) => rule.id)).toEqual([1]);

    const created = await request(app.getHttpServer())
      .post('/api/v1/rules')
      .set(as(tokens.official))
      .send(ruleBody(101))
      .expect(201);

    expect(created.body).toMatchObject({ streetId: 101, active: true });
  });

  it('hides another barangay rule on update and delete with 404', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/rules/2')
      .set(as(tokens.official))
      .send(ruleBody(200))
      .expect(404);

    await request(app.getHttpServer())
      .delete('/api/v1/rules/2')
      .set(as(tokens.official))
      .expect(404);

    expect(tables.rules.find((rule) => rule.id === 2)).toBeTruthy();
  });
});
