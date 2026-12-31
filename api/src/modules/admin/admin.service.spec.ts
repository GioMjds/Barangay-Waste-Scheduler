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
  eq(value: unknown): FilterDescriptor {
    return { field: this.field, op: 'eq', value };
  }
}

function matches(row: Row, filter: Filter): boolean {
  if ('field' in filter && 'op' in filter) {
    const descriptor = filter as FilterDescriptor;
    const value = row[descriptor.field];
    switch (descriptor.op) {
      case 'gte':
        return String(value) >= String(descriptor.value);
      case 'lte':
        return String(value) <= String(descriptor.value);
      case 'in':
        return (descriptor.value as unknown[]).includes(value);
      default:
        return value === descriptor.value;
    }
  }
  return Object.entries(filter).every(([key, value]) => row[key] === value);
}

function normalize(
  filter: Filter | ((fields: Record<string, FieldExpr>) => FilterDescriptor),
): Filter {
  if (typeof filter !== 'function') return filter;
  const proxy = new Proxy({} as Record<string, FieldExpr>, {
    get: (_target, prop) => new FieldExpr(String(prop)),
  });
  return filter(proxy);
}

class FakeQuery {
  constructor(
    private readonly rows: Row[],
    private readonly filters: Filter[] = [],
    private readonly orders: OrderDescriptor[] = [],
    private readonly limitValue?: number,
    private readonly offsetValue = 0,
  ) {}

  private filtered(): Row[] {
    let result = this.rows.filter((row) =>
      this.filters.every((filter) => matches(row, filter)),
    );
    for (const order of [...this.orders].reverse()) {
      result = [...result].sort((a, b) => {
        const av = String(a[order.field]);
        const bv = String(b[order.field]);
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return order.dir === 'desc' ? -cmp : cmp;
      });
    }
    return result;
  }

  where(
    filter: Filter | ((fields: Record<string, FieldExpr>) => FilterDescriptor),
  ): FakeQuery {
    return new FakeQuery(
      this.rows,
      [...this.filters, normalize(filter)],
      this.orders,
      this.limitValue,
      this.offsetValue,
    );
  }

  orderBy(
    spec:
      | ((fields: Record<string, FieldExpr>) => OrderDescriptor)
      | Array<(fields: Record<string, FieldExpr>) => OrderDescriptor>,
  ): FakeQuery {
    const proxy = new Proxy({} as Record<string, FieldExpr>, {
      get: (_target, prop) => new FieldExpr(String(prop)),
    });
    const specs = Array.isArray(spec) ? spec : [spec];
    return new FakeQuery(
      this.rows,
      this.filters,
      [...this.orders, ...specs.map((fn) => fn(proxy))],
      this.limitValue,
      this.offsetValue,
    );
  }

  limit(value: number): FakeQuery {
    return new FakeQuery(
      this.rows,
      this.filters,
      this.orders,
      value,
      this.offsetValue,
    );
  }

  offset(value: number): FakeQuery {
    return new FakeQuery(
      this.rows,
      this.filters,
      this.orders,
      this.limitValue,
      value,
    );
  }

  async all(): Promise<Row[]> {
    const rows = this.filtered();
    const end =
      this.limitValue === undefined
        ? undefined
        : this.offsetValue + this.limitValue;
    return rows.slice(this.offsetValue, end);
  }

  async first(): Promise<Row | null> {
    return (await this.all())[0] ?? null;
  }

  async aggregate(
    fn: (aggregate: { count: () => unknown }) => Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const count = this.filtered().length;
    const _ = fn;
    void _;
    return { total: count };
  }

  async updateFirst(values: Row): Promise<Row | null> {
    const row = this.filtered()[0];
    if (!row) return null;
    Object.assign(row, values);
    return row;
  }

  async updateAll(values: Row): Promise<Row[]> {
    const rows = this.filtered();
    for (const row of rows) Object.assign(row, values);
    return rows;
  }

  async deleteAll(): Promise<number> {
    const doomed = new Set(this.filtered());
    for (let i = this.rows.length - 1; i >= 0; i--) {
      if (doomed.has(this.rows[i]!)) this.rows.splice(i, 1);
    }
    return doomed.size;
  }

  async deleteFirst(): Promise<Row | null> {
    const row = this.filtered()[0];
    if (!row) return null;
    const index = this.rows.indexOf(row);
    if (index >= 0) this.rows.splice(index, 1);
    return row;
  }
}

class FakeTable {
  constructor(
    readonly rows: Row[],
    private readonly defaults: () => Row = () => ({}),
  ) {}

  where(filter?: Filter | ((f: Record<string, FieldExpr>) => FilterDescriptor)): FakeQuery {
    const query = new FakeQuery(this.rows);
    return filter === undefined ? query : query.where(filter);
  }

  async first(filter?: Row): Promise<Row | null> {
    let query = new FakeQuery(this.rows);
    if (filter) query = query.where(filter);
    return query.first();
  }

  async create(data: Row): Promise<Row> {
    const row = {
      id: this.rows.length + 1000,
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
      ...this.defaults(),
      ...data,
    };
    this.rows.push(row);
    return row;
  }

  async createAll(data: Row[]): Promise<Row[]> {
    const created: Row[] = [];
    for (const item of data) created.push(await this.create(item));
    return created;
  }
}

function makeService() {
  const streets: Row[] = [
    { id: 1, barangayId: 10, name: 'Rizal' },
    { id: 2, barangayId: 10, name: 'Mabini' },
    { id: 3, barangayId: 20, name: 'Other Barangay St' },
  ];
  const pickups: Row[] = [
    { id: 101, streetId: 1, wasteType: 'RESIDUAL', date: '2026-01-05', status: 'SCHEDULED', changed: false, reason: null },
    { id: 102, streetId: 2, wasteType: 'RECYCLABLE', date: '2026-01-06', status: 'SCHEDULED', changed: false, reason: null },
    { id: 103, streetId: 1, wasteType: 'RESIDUAL', date: '2026-01-06', status: 'COLLECTED', changed: false, reason: null },
    { id: 104, streetId: 3, wasteType: 'RESIDUAL', date: '2026-01-06', status: 'SCHEDULED', changed: false, reason: null },
    { id: 105, streetId: 1, wasteType: 'RESIDUAL', date: '2026-01-12', status: 'SCHEDULED', changed: false, reason: null },
    { id: 106, streetId: 1, wasteType: 'RESIDUAL', date: '2026-01-20', status: 'SCHEDULED', changed: false, reason: null },
  ];
  const notifications: Row[] = [
    { id: 1, userId: 11, pickupId: 101, kind: 'REMINDER' },
    { id: 2, userId: 11, pickupId: 102, kind: 'REMINDER' },
    { id: 3, userId: 11, pickupId: 104, kind: 'REMINDER' },
    { id: 4, userId: 11, pickupId: 105, kind: 'UNCONFIRMED' },
  ];
  const users: Row[] = [
    { id: 11, email: 'official@barangay.test', role: 'OFFICIAL', barangayId: 10, active: true },
    { id: 12, email: 'other@barangay.test', role: 'OFFICIAL', barangayId: 20, active: true },
  ];
  const barangays: Row[] = [
    { id: 10, scheduleUpdatedAt: new Date('2026-01-01T00:00:00.000Z') },
    { id: 20, scheduleUpdatedAt: new Date('2026-01-01T00:00:00.000Z') },
  ];
  const auditLogs: Row[] = [
    { id: 1, actorId: 11, barangayId: 10, action: 'PICKUP_STATUS_CHANGED', entityType: 'Pickup', entityId: 101, summary: 'Set to COLLECTED', createdAt: new Date('2026-01-01T01:00:00.000Z') },
    { id: 2, actorId: 12, barangayId: 20, action: 'PICKUP_STATUS_CHANGED', entityType: 'Pickup', entityId: 104, summary: 'Other barangay entry', createdAt: new Date('2026-01-01T02:00:00.000Z') },
    { id: 3, actorId: 11, barangayId: 10, action: 'RULE_CREATED', entityType: 'ScheduleRule', entityId: 7, summary: 'Created rule', createdAt: new Date('2026-01-01T03:00:00.000Z') },
  ];
  const tables = {
    Street: new FakeTable(streets),
    Pickup: new FakeTable(pickups),
    Notification: new FakeTable(notifications),
    User: new FakeTable(users),
    Barangay: new FakeTable(barangays),
    AuditLog: new FakeTable(auditLogs),
  };
  const tx = { orm: { public: tables } };
  const fakePrisma = {
    db: {
      orm: { public: tables },
      transaction: async (callback: (t: typeof tx) => Promise<unknown>) =>
        callback(tx),
    },
  };
  return { tables, streets, pickups, notifications, users, barangays, auditLogs, fakePrisma };
}

const official = { id: 11, barangayId: 10, role: 'OFFICIAL' as const };
const NOW = new Date('2026-01-01T00:00:00.000Z'); // 2026-01-01 in Manila

describe('AdminService (unit)', () => {
  it('previews scheduled pickups in range for own barangay only, grouped by date', async () => {
    const { AdminService } = await import('./admin.service.js');
    const { fakePrisma } = makeService();
    const service = new AdminService(fakePrisma as never);

    const preview = await service.previewSchedule(10, '2026-01-05', '2026-01-06');

    expect(preview).toEqual({
      from: '2026-01-05',
      to: '2026-01-06',
      total: 2,
      byDate: [
        { date: '2026-01-05', count: 1 },
        { date: '2026-01-06', count: 1 },
      ],
    });
  });

  it('range-cancels own scheduled pickups, clears their reminder claims, audits once', async () => {
    const { AdminService } = await import('./admin.service.js');
    const state = makeService();
    const service = new AdminService(state.fakePrisma as never);

    const result = await service.applyRangeExceptions(
      official,
      {
        fromDate: '2026-01-05',
        toDate: '2026-01-06',
        action: 'CANCEL',
        reason: 'Holiday',
      },
      NOW,
    );

    expect(result.updated).toBe(2);
    expect(state.pickups.find((p) => p.id === 101)).toMatchObject({
      status: 'CANCELLED',
      changed: true,
      reason: 'Holiday',
    });
    expect(state.pickups.find((p) => p.id === 102)?.status).toBe('CANCELLED');
    // Other barangay + non-scheduled untouched:
    expect(state.pickups.find((p) => p.id === 104)?.status).toBe('SCHEDULED');
    expect(state.pickups.find((p) => p.id === 103)?.status).toBe('COLLECTED');
    // Reminder claims for 101/102 gone; others remain:
    expect(state.notifications.map((n) => n.pickupId).sort()).toEqual([104, 105]);
    expect(state.barangays[0]?.scheduleUpdatedAt).not.toEqual(
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const batch = state.auditLogs.filter(
      (log) => log.action === 'PICKUP_RANGE_CANCELLED' && log.barangayId === 10,
    );
    expect(batch).toHaveLength(1);
    expect(batch[0]).toMatchObject({ actorId: 11, summary: expect.stringContaining('Holiday') });
  });

  it('range-moves by shiftDays and frees reminder claims for the new date', async () => {
    const { AdminService } = await import('./admin.service.js');
    const state = makeService();
    const service = new AdminService(state.fakePrisma as never);

    const result = await service.applyRangeExceptions(
      official,
      {
        fromDate: '2026-01-05',
        toDate: '2026-01-05',
        action: 'MOVE',
        shiftDays: 2,
        reason: 'Truck breakdown',
      },
      NOW,
    );

    expect(result.updated).toBe(1);
    expect(state.pickups.find((p) => p.id === 101)).toMatchObject({
      date: '2026-01-07',
      status: 'SCHEDULED',
      changed: true,
      reason: 'Truck breakdown',
    });
    expect(state.notifications.some((n) => n.pickupId === 101)).toBe(false);
  });

  it('rejects a range move that clashes and changes nothing', async () => {
    const { AdminService } = await import('./admin.service.js');
    const state = makeService();
    const service = new AdminService(state.fakePrisma as never);

    // 101 (Rizal RESIDUAL 2026-01-05) shifted +1 would land on 2026-01-06;
    // add an occupying scheduled pickup there for the same street+waste:
    state.pickups.push({
      id: 107, streetId: 1, wasteType: 'RESIDUAL', date: '2026-01-06',
      status: 'SCHEDULED', changed: false, reason: null,
    });

    await expect(
      service.applyRangeExceptions(
        official,
        { fromDate: '2026-01-05', toDate: '2026-01-05', action: 'MOVE', shiftDays: 1, reason: 'Holiday' },
        NOW,
      ),
    ).rejects.toMatchObject({ status: 409 });

    expect(state.pickups.find((p) => p.id === 101)?.date).toBe('2026-01-05');
    expect(state.pickups.find((p) => p.id === 101)?.changed).toBe(false);
  });

  it('rejects a range starting in the past (Manila)', async () => {
    const { AdminService } = await import('./admin.service.js');
    const state = makeService();
    const service = new AdminService(state.fakePrisma as never);

    await expect(
      service.applyRangeExceptions(
        official,
        { fromDate: '2025-12-31', toDate: '2026-01-06', action: 'CANCEL', reason: 'Holiday' },
        NOW,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('lists audit entries for own barangay only, newest first, with actor identity', async () => {
    const { AdminService } = await import('./admin.service.js');
    const { fakePrisma } = makeService();
    const service = new AdminService(fakePrisma as never);

    const page = await service.listAudit(10, { limit: 20, offset: 0 });

    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.action)).toEqual([
      'RULE_CREATED',
      'PICKUP_STATUS_CHANGED',
    ]);
    expect(page.items[0]).toMatchObject({
      actorEmail: 'official@barangay.test',
      actorRole: 'OFFICIAL',
      entityType: 'ScheduleRule',
      entityId: 7,
    });
  });

  it('records an audit entry through the supplied orm handle', async () => {
    const { AdminService } = await import('./admin.service.js');
    const state = makeService();
    const service = new AdminService(state.fakePrisma as never);

    await service.record(state.tables as never, {
      actorId: 11,
      barangayId: 10,
      action: 'TEST_ACTION',
      entityType: 'Pickup',
      entityId: 101,
      summary: 'hello',
    });

    expect(state.auditLogs.some((log) => log.action === 'TEST_ACTION')).toBe(true);
  });
});
