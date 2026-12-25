import { db } from './../prisma/db.js';
import { seedDatabase } from './../prisma/seed.js';

const DEMO_CITY_NAME = 'Demo City';

const EXPECTED_BARANGAYS = [
  {
    name: 'Demo Barangay North',
    primaryEmail: 'north.primary@example.com',
    backupEmail: 'north.backup@example.com',
    collectorEmail: 'north.collector@example.com',
  },
  {
    name: 'Demo Barangay South',
    primaryEmail: 'south.primary@example.com',
    backupEmail: 'south.backup@example.com',
    collectorEmail: 'south.collector@example.com',
  },
] as const;

describe('seed (e2e)', () => {
  afterAll(async () => {
    const city = await db.orm.public.City.where({
      name: DEMO_CITY_NAME,
    }).first();
    if (city) {
      const barangays = await db.orm.public.Barangay.where({
        cityId: city.id,
      }).all();
      for (const barangay of barangays) {
        await db.orm.public.Barangay.where({ id: barangay.id }).updateFirst({
          primaryUserId: null,
          backupUserId: null,
        });
        await db.orm.public.User.where({ barangayId: barangay.id }).deleteAll();
      }
      await db.orm.public.Barangay.where({ cityId: city.id }).deleteAll();
      await db.orm.public.City.where({ id: city.id }).deleteAll();
    }
    await db.close();
  });

  it('seeding twice leaves one demo city, two barangays, each with primary, backup and collector', async () => {
    await seedDatabase();
    await seedDatabase();

    const cities = await db.orm.public.City.where({
      name: DEMO_CITY_NAME,
    }).all();
    expect(cities).toHaveLength(1);
    const city = cities[0]!;

    const barangays = await db.orm.public.Barangay.where({
      cityId: city.id,
    }).all();
    expect(barangays).toHaveLength(2);
    expect(barangays.map((b) => b.name).sort()).toEqual(
      EXPECTED_BARANGAYS.map((b) => b.name).sort(),
    );
    expect(barangays.every((b) => b.isDemo)).toBe(true);

    for (const expected of EXPECTED_BARANGAYS) {
      const barangay = barangays.find((b) => b.name === expected.name)!;
      const users = await db.orm.public.User.where({
        barangayId: barangay.id,
      }).all();
      expect(users).toHaveLength(3);

      const byEmail = new Map(users.map((u) => [u.email, u]));
      expect([...byEmail.keys()].sort()).toEqual(
        [
          expected.primaryEmail,
          expected.backupEmail,
          expected.collectorEmail,
        ].sort(),
      );

      const primary = byEmail.get(expected.primaryEmail)!;
      const backup = byEmail.get(expected.backupEmail)!;
      const collector = byEmail.get(expected.collectorEmail)!;
      expect(primary.role).toBe('OFFICIAL');
      expect(backup.role).toBe('OFFICIAL');
      expect(collector.role).toBe('COLLECTOR');
      expect(barangay.primaryUserId).toBe(primary.id);
      expect(barangay.backupUserId).toBe(backup.id);

      for (const user of users) {
        expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
      }
    }
  });
});
