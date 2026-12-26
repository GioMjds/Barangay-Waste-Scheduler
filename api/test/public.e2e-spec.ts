import 'dotenv/config';
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ClockService } from '../src/common/time/clock.service.js';
import { configureApp } from '../src/configure-app.js';
import { ACCESS_TOKEN_COOKIE } from '../src/modules/auth/auth.constants.js';

// These tests write and delete rows, so they refuse to use the normal database.
const url = process.env.E2E_DATABASE_URL;
if (!url) throw new Error('Set E2E_DATABASE_URL to a disposable database');
process.env.DATABASE_URL = url;

let now = new Date();
const at = (iso: string) => (now = new Date(iso));

// A 08:00-10:00 Manila window on 2030-03-10
const DATE = '2030-03-10';
const START = '2030-03-10T00:00:00.000Z';
const DEADLINE = '2030-03-12T02:00:00.000Z'; // window end + 48h

describe('public schedule and missed reports', () => {
  let app: NestNodeApplication;
  let db: (typeof import('../prisma/db.js'))['db'];
  let orm: (typeof db)['orm']['public'];
  let cityId: number;
  let barangayId: number;
  let otherBarangayId: number;
  let official: string;
  let otherOfficial: string;
  let collector: string;
  const userIds: number[] = [];
  const streetIds: number[] = [];
  const run = Date.now();

  // A new IP per call keeps the rate limiter out of unrelated tests
  let ipCount = 0;
  const nextIp = () => `10.0.${Math.floor(++ipCount / 250)}.${ipCount % 250}`;

  const http = () => request(app.getHttpServer());
  const get = (path: string) =>
    http().get(`/api/v1${path}`).set('X-Forwarded-For', nextIp());
  const resolve = (id: number | string) =>
    http()
      .patch(`/api/v1/reports/${id}/resolve`)
      .set('X-Forwarded-For', nextIp());
  const report = (pickupId: number | string, ip = nextIp()) =>
    http()
      .post(`/api/v1/public/pickups/${pickupId}/reports`)
      .set('X-Forwarded-For', ip);
  const bearer = (token: string) => [token, { type: 'bearer' }] as const;

  async function makeStreet() {
    const street = await orm.Street.create({
      name: `Street ${run}-${streetIds.length}`,
      barangayId,
    });
    streetIds.push(street.id);
    return street.id;
  }

  async function makeRule(streetId: number) {
    const rule = await orm.ScheduleRule.create({
      streetId,
      wasteType: 'RESIDUAL',
      weekdays: [0],
      startTime: '08:00',
      endTime: '10:00',
      collectedBy: 'BARANGAY',
    });
    return rule.id;
  }

  async function makePickup(
    options: {
      streetId?: number;
      ruleId?: number;
      date?: string;
      status?: 'SCHEDULED' | 'CANCELLED';
      reason?: string;
    } = {},
  ) {
    const streetId = options.streetId ?? (await makeStreet());
    const date = options.date ?? DATE;
    return orm.Pickup.create({
      streetId,
      ruleId: options.ruleId ?? (await makeRule(streetId)),
      wasteType: 'RESIDUAL',
      collectedBy: 'BARANGAY',
      originalDate: date,
      date,
      startTime: '08:00',
      endTime: '10:00',
      status: options.status ?? 'SCHEDULED',
      reason: options.reason ?? null,
    });
  }

  beforeAll(async () => {
    // Imported after DATABASE_URL is set
    const { AppModule } = await import('../src/app.module.js');
    db = (await import('../prisma/db.js')).db;
    orm = db.orm.public;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ClockService)
      .useValue({ now: () => now })
      .compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(
      new NodeAdapter({ trustProxy: true }),
    );
    configureApp(app);
    await app.init();

    cityId = (await orm.City.create({ name: `E2E City ${run}` })).id;
    barangayId = (await orm.Barangay.create({ name: 'Uno', cityId })).id;
    otherBarangayId = (await orm.Barangay.create({ name: 'Dos', cityId })).id;

    const secret = app.get(ConfigService).getOrThrow<string>('JWT_SECRET');
    const makeToken = async (role: 'OFFICIAL' | 'COLLECTOR', home: number) => {
      const user = await orm.User.create({
        email: `e2e-${run}-${userIds.length}@example.com`,
        passwordHash: 'unused',
        role,
        barangayId: home,
      });
      userIds.push(user.id);
      return new JwtService().sign({ sub: user.id }, { secret });
    };
    official = await makeToken('OFFICIAL', barangayId);
    otherOfficial = await makeToken('OFFICIAL', otherBarangayId);
    collector = await makeToken('COLLECTOR', barangayId);
  });

  afterAll(async () => {
    for (const streetId of streetIds) {
      const pickups = await orm.Pickup.where({ streetId }).all();
      for (const { id } of pickups) {
        await orm.MissedReport.where({ pickupId: id }).deleteAll();
      }
      await orm.Pickup.where({ streetId }).deleteAll();
      await orm.ScheduleRule.where({ streetId }).deleteAll();
      await orm.Street.where({ id: streetId }).deleteAll();
    }
    for (const id of userIds) await orm.User.where({ id }).deleteAll();
    if (cityId) {
      await orm.Barangay.where({ cityId }).deleteAll();
      await orm.City.where({ id: cityId }).deleteAll();
    }
    await app?.close();
  });

  describe('schedule', () => {
    it('lists barangays and streets', async () => {
      const streetId = await makeStreet();

      const barangays = await get('/public/barangays').expect(200);
      const streets = await get(
        `/public/barangays/${barangayId}/streets`,
      ).expect(200);

      expect(barangays.body).toContainEqual({
        id: barangayId,
        name: 'Uno',
        isDemo: false,
      });
      expect(streets.body.map((s: { id: number }) => s.id)).toContain(streetId);
    });

    it('returns no pickups for a street without rules', async () => {
      const streetId = await makeStreet();

      const { body } = await get(`/public/streets/${streetId}/pickups`).expect(
        200,
      );

      expect(body.pickups).toEqual([]);
      expect(body.recentPickups).toEqual([]);
    });

    it('starts on the next Manila date at 16:30Z and returns six, cancelled included', async () => {
      const streetId = await makeStreet();
      const ruleId = await makeRule(streetId);
      for (const day of [9, 10, 11, 12, 13, 14, 15, 16]) {
        await makePickup({
          streetId,
          ruleId,
          date: `2030-03-${String(day).padStart(2, '0')}`,
          ...(day === 11 && { status: 'CANCELLED', reason: 'Truck repair' }),
        });
      }
      at('2030-03-09T16:30:00Z'); // 00:30 on 10 March in Manila

      const { body } = await get(`/public/streets/${streetId}/pickups`).expect(
        200,
      );

      expect(body.pickups.map((p: { date: string }) => p.date)).toEqual(
        [10, 11, 12, 13, 14, 15].map((d) => `2030-03-${d}`),
      );
      expect(body.pickups[1]).toMatchObject({
        status: 'CANCELLED',
        reason: 'Truck repair',
      });
      // Yesterday is no longer upcoming but can still be reported
      expect(body.recentPickups.map((p: { date: string }) => p.date)).toEqual([
        '2030-03-09',
      ]);
    });

    it('returns 404 for an unknown street or barangay', async () => {
      await get('/public/streets/2147483647/pickups').expect(404);
      await get('/public/barangays/2147483647/streets').expect(404);
    });

    it.each(['0', '-1', '1.5', 'abc', '9999999999'])(
      'rejects the id %s with 400',
      async (id) => {
        await get(`/public/streets/${id}/pickups`).expect(400);
        await report(id).expect(400);
      },
    );
  });

  describe('reporting', () => {
    it.each([
      ['1 ms before the window starts', '2030-03-09T23:59:59.999Z', 422],
      ['exactly at the start', START, 201],
      ['exactly 48 hours after the end', DEADLINE, 201],
      ['1 ms after the deadline', '2030-03-12T02:00:00.001Z', 422],
    ])('%s gives %i', async (_label, time, status) => {
      const pickup = await makePickup();
      at(time as string);

      await report(pickup.id).expect(status as number);
    });

    it('rejects a cancelled or unknown pickup', async () => {
      const pickup = await makePickup({ status: 'CANCELLED' });
      at(START);

      await report(pickup.id).expect(422);
      await report(2147483647).expect(404);
    });

    it('does not change the pickup status', async () => {
      const pickup = await makePickup();
      at(START);

      await report(pickup.id).expect(201);

      expect((await orm.Pickup.first({ id: pickup.id }))?.status).toBe(
        'SCHEDULED',
      );
    });

    it('allows only one open report, even for simultaneous requests', async () => {
      const pickup = await makePickup();
      at(START);

      const results = await Promise.all([report(pickup.id), report(pickup.id)]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('accepts 300 characters but not 301 or a NUL character', async () => {
      const pickup = await makePickup();
      at(START);

      await report(pickup.id)
        .send({ note: 'x'.repeat(301) })
        .expect(400);
      await report(pickup.id).send({ note: 'a\u0000b' }).expect(400);
      await report(pickup.id)
        .send({ note: 'x'.repeat(300) })
        .expect(201);
    });

    it('returns 429 on the sixth request from one IP in an hour', async () => {
      const pickup = await makePickup();
      at(START);
      const ip = '203.0.113.7';

      const statuses: number[] = [];
      for (let i = 0; i < 6; i++)
        statuses.push((await report(pickup.id, ip)).status);

      expect(statuses).toEqual([201, 409, 409, 409, 409, 429]);
      await report(pickup.id, '203.0.113.8').expect(409);
    });
  });

  describe('official endpoints', () => {
    let pickupId: number;
    let reportId: number;

    beforeAll(async () => {
      pickupId = (await makePickup()).id;
      at(START);
      reportId = (await report(pickupId).expect(201)).body.id;
    });

    const ids = (body: { id: number }[]) => body.map((r) => r.id);

    it('requires a token', async () => {
      await get('/reports').expect(401);
      await resolve(reportId).expect(401);
    });

    it('forbids collectors', async () => {
      await get('/reports')
        .auth(...bearer(collector))
        .expect(403);
      await resolve(reportId)
        .auth(...bearer(collector))
        .expect(403);
    });

    it('lists reports with a bearer token or a cookie', async () => {
      const byBearer = await get('/reports')
        .auth(...bearer(official))
        .expect(200);
      const byCookie = await get('/reports')
        .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${official}`)
        .expect(200);

      expect(ids(byBearer.body)).toContain(reportId);
      expect(ids(byCookie.body)).toContain(reportId);
    });

    it('hides reports from another barangay', async () => {
      const list = await get('/reports')
        .auth(...bearer(otherOfficial))
        .expect(200);

      expect(ids(list.body)).not.toContain(reportId);
      await resolve(reportId)
        .auth(...bearer(otherOfficial))
        .expect(404);
    });

    it('resolves a report and then allows a new one', async () => {
      at(START);

      const first = await resolve(reportId)
        .auth(...bearer(official))
        .expect(200);
      expect(first.body.status).toBe('RESOLVED');
      await resolve(reportId)
        .auth(...bearer(official))
        .expect(200);
      await report(pickupId).expect(201);
    });

    it('rejects an oversized report id with 400', async () => {
      await resolve('9999999999')
        .auth(...bearer(official))
        .expect(400);
    });
  });
});
