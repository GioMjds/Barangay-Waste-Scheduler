import { db } from './../prisma/db.js';
import { seedDatabase } from './../prisma/seed.js';
import calauanJson from './../prisma/data/calauan.json' with { type: 'json' };

const calauan = calauanJson as {
  city: { name: string; psgcCode: string };
  barangays: {
    name: string;
    psgcCode: string;
    slug: string;
    streets: { name: string }[];
  }[];
};

const EXPECTED_STREET_COUNT = calauan.barangays.reduce(
  (sum, barangay) => sum + barangay.streets.length,
  0,
);

describe('seed (e2e)', () => {
  it('seeding twice leaves one Calauan city, 17 barangays with stable counts', async () => {
    await seedDatabase();

    const firstCounts = await countCalauan();
    expect(firstCounts.cities).toBe(1);
    expect(firstCounts.barangays).toBe(17);
    expect(firstCounts.streets).toBe(EXPECTED_STREET_COUNT);
    expect(firstCounts.users).toBe(51);

    await seedDatabase();

    const secondCounts = await countCalauan();
    expect(secondCounts).toEqual(firstCounts);

    const city = await db.orm.public.City.where({
      psgcCode: calauan.city.psgcCode,
    }).first();
    expect(city?.name).toBe(calauan.city.name);

    const barangays = await db.orm.public.Barangay.where({
      cityId: city!.id,
    }).all();
    expect(barangays.map((b) => b.name).sort()).toEqual(
      calauan.barangays.map((b) => b.name).sort(),
    );
    expect(new Set(barangays.map((b) => b.psgcCode)).size).toBe(17);
    expect(barangays.every((b) => b.psgcCode !== null)).toBe(true);
    expect(barangays.every((b) => !b.isDemo)).toBe(true);

    for (const source of calauan.barangays) {
      const barangay = barangays.find((b) => b.name === source.name)!;
      const streets = await db.orm.public.Street.where({
        barangayId: barangay.id,
      }).all();
      expect(streets.map((s) => s.name).sort()).toEqual(
        source.streets.map((s) => s.name).sort(),
      );
      for (const street of streets) {
        expect(street.sourceUrl).toMatch(/^https:\/\/www\.openstreetmap\.org\/way\//);
        expect(street.retrievedAt).not.toBeNull();
      }

      const users = await db.orm.public.User.where({
        barangayId: barangay.id,
      }).all();
      expect(users).toHaveLength(3);
      const byEmail = new Map(users.map((u) => [u.email, u]));
      const primary = byEmail.get(
        `calauan.${source.slug}.primary@example.com`,
      )!;
      const backup = byEmail.get(`calauan.${source.slug}.backup@example.com`)!;
      const collector = byEmail.get(
        `calauan.${source.slug}.collector@example.com`,
      )!;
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

async function countCalauan() {
  const city = await db.orm.public.City.where({
    psgcCode: calauan.city.psgcCode,
  }).first();
  if (!city) return { cities: 0, barangays: 0, streets: 0, users: 0 };
  const cities = await db.orm.public.City.where({
    psgcCode: calauan.city.psgcCode,
  }).all();
  const barangays = await db.orm.public.Barangay.where({
    cityId: city.id,
  }).all();
  let streets = 0;
  let users = 0;
  for (const barangay of barangays) {
    streets += (
      await db.orm.public.Street.where({ barangayId: barangay.id }).all()
    ).length;
    users += (
      await db.orm.public.User.where({ barangayId: barangay.id }).all()
    ).length;
  }
  return { cities: cities.length, barangays: barangays.length, streets, users };
}
