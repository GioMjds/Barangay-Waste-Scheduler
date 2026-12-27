import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { JobsCron } from '../src/modules/notifications/jobs.cron.js';
import { JobsService } from '../src/modules/notifications/jobs.service.js';
import { PushSender } from '../src/modules/notifications/push-sender.js';

// Dates are far in the past so the jobs never touch seeded or dev pickups.
const DAY = '2001-03-10';
const REMIND_AT = new Date('2001-03-09T18:00:00+08:00');
const BEFORE_DEADLINE = new Date('2001-03-10T09:59:00+08:00');
const AT_DEADLINE = new Date('2001-03-10T10:00:00+08:00');

describe('jobs', () => {
  let app: TestingModule;
  let jobs: JobsService;
  let orm: PrismaService['db']['orm']['public'];
  let sent: string[] = [];
  let seq = 0;

  const fake = {
    async send(sub: { endpoint: string }) {
      if (sub.endpoint.endsWith('boom')) throw new Error('boom');
      if (sub.endpoint.endsWith('gone')) return 'gone' as const;
      sent.push(sub.endpoint);
      return 'ok' as const;
    },
  };

  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PushSender)
      .useValue(fake)
      .overrideProvider(JobsCron)
      .useValue({}) // no real timers in tests
      .compile();
    await app.init();
    jobs = app.get(JobsService);
    orm = app.get(PrismaService).db.orm.public;
  });

  afterAll(() => app?.close());
  beforeEach(() => (sent = []));

  async function fixture({ pickups = 1, subs = ['ok'] } = {}) {
    const tag = `jobs-${Date.now()}-${++seq}`;
    const city = await orm.City.create({ name: tag });
    const barangay = await orm.Barangay.create({ name: tag, cityId: city.id });
    const user = (who: string) =>
      orm.User.create({
        email: `${who}-${tag}@test.local`,
        passwordHash: 'x',
        role: 'OFFICIAL',
        barangayId: barangay.id,
      });
    const primary = await user('primary');
    const backup = await user('backup');
    await orm.Barangay.where({ id: barangay.id }).updateFirst({
      primaryUserId: primary.id,
      backupUserId: backup.id,
    });

    const url = (who: string, s: string) =>
      `https://push.test/${tag}/${who}/${s}`;
    const subscribe = (userId: number, endpoint: string) =>
      orm.PushSubscription.create({ userId, endpoint, p256dh: 'k', auth: 'a' });
    for (const s of subs) await subscribe(primary.id, url('primary', s));
    await subscribe(backup.id, url('backup', 'ok'));

    const ids: number[] = [];
    for (let i = 0; i < pickups; i++) {
      const street = await orm.Street.create({
        name: `s${i}`,
        barangayId: barangay.id,
      });
      const window = { startTime: '06:00:00', endTime: '08:00:00' };
      const base = {
        streetId: street.id,
        wasteType: 'RESIDUAL' as const,
        collectedBy: 'BARANGAY' as const,
        ...window,
      };
      const rule = await orm.ScheduleRule.create({
        ...base,
        weekdays: [6],
        active: false,
      });
      const pickup = await orm.Pickup.create({
        ...base,
        ruleId: rule.id,
        originalDate: DAY,
        date: DAY,
      });
      ids.push(pickup.id);
    }

    const got = (who: string) =>
      sent.filter((e) => e.includes(`${tag}/${who}/`)).length;
    return { ids, got, url, primary };
  }

  const statusOf = async (id: number) =>
    (await orm.Pickup.where({ id }).first())!.status;

  it('sends one summary reminder to the primary, once', async () => {
    const f = await fixture({ pickups: 2 });
    await jobs.runReminders(REMIND_AT);
    await jobs.runReminders(REMIND_AT);
    expect(f.got('primary')).toBe(1);
    expect(f.got('backup')).toBe(0);
  });

  it('sends once when two runs overlap', async () => {
    const f = await fixture();
    await Promise.all([
      jobs.runReminders(REMIND_AT),
      jobs.runReminders(REMIND_AT),
    ]);
    expect(f.got('primary')).toBe(1);
  });

  it('marks ignored pickups after the deadline and alerts only the backup', { timeout: 60_000 }, async () => {
    const f = await fixture({ pickups: 2 });
    await orm.Pickup.where({ id: f.ids[1]! }).updateFirst({
      status: 'COLLECTED',
    });

    await jobs.runUnconfirmed(BEFORE_DEADLINE);
    expect(await statusOf(f.ids[0]!)).toBe('SCHEDULED');

    await jobs.runUnconfirmed(AT_DEADLINE);
    await jobs.runUnconfirmed(AT_DEADLINE);
    expect(await statusOf(f.ids[0]!)).toBe('UNCONFIRMED');
    expect(await statusOf(f.ids[1]!)).toBe('COLLECTED');
    expect(f.got('backup')).toBe(1);
    expect(f.got('primary')).toBe(0);
  });

  it('deletes gone subscriptions and survives a failing send', async () => {
    const f = await fixture({ subs: ['gone', 'boom', 'ok'] });
    await jobs.runReminders(REMIND_AT);
    expect(f.got('primary')).toBe(1);
    const left = await orm.PushSubscription.where({
      userId: f.primary.id,
    }).all();
    expect(left.map((s) => s.endpoint).sort()).toEqual(
      [f.url('primary', 'boom'), f.url('primary', 'ok')].sort(),
    );
  });

  it('generates pickups once, however often it runs', { timeout: 60_000 }, async () => {
    const tag = `gen-${Date.now()}`;
    const city = await orm.City.create({ name: tag });
    const barangay = await orm.Barangay.create({ name: tag, cityId: city.id });
    const street = await orm.Street.create({
      name: tag,
      barangayId: barangay.id,
    });
    const rule = await orm.ScheduleRule.create({
      streetId: street.id,
      wasteType: 'RESIDUAL',
      collectedBy: 'BARANGAY',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '06:00:00',
      endTime: '08:00:00',
    });

    try {
      const now = new Date();
      await jobs.runGeneration(now);
      await jobs.runGeneration(now);
      const rows = await orm.Pickup.where({ ruleId: rule.id }).all();
      expect(rows).toHaveLength(29); // today plus 28 days
    } finally {
      await orm.ScheduleRule.where({ id: rule.id }).updateFirst({
        active: false,
      });
    }
  });
});
