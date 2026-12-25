import bcrypt from 'bcrypt';
import { db } from './db.js';

export const DEMO_CITY_NAME = 'Demo City';

export const DEMO_BARANGAYS = [
  {
    name: 'Demo Barangay North',
    users: [
      { email: 'north.primary@example.com', role: 'OFFICIAL', slot: 'primary' },
      { email: 'north.backup@example.com', role: 'OFFICIAL', slot: 'backup' },
      {
        email: 'north.collector@example.com',
        role: 'COLLECTOR',
        slot: 'collector',
      },
    ],
  },
  {
    name: 'Demo Barangay South',
    users: [
      { email: 'south.primary@example.com', role: 'OFFICIAL', slot: 'primary' },
      { email: 'south.backup@example.com', role: 'OFFICIAL', slot: 'backup' },
      {
        email: 'south.collector@example.com',
        role: 'COLLECTOR',
        slot: 'collector',
      },
    ],
  },
] as const;

// Demo accounts only. Override with SEED_PASSWORD outside local development;
// reseeding never rotates the password of an existing user.
const DEMO_PASSWORD = process.env['SEED_PASSWORD'] ?? 'demo-password';

export async function seedDatabase(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await db.transaction(async (tx) => {
    const existingCity = await tx.orm.public.City.where({
      name: DEMO_CITY_NAME,
    }).first();
    const city =
      existingCity ??
      (await tx.orm.public.City.create({ name: DEMO_CITY_NAME }));

    for (const demoBarangay of DEMO_BARANGAYS) {
      const existingBarangay = await tx.orm.public.Barangay.where({
        cityId: city.id,
        name: demoBarangay.name,
      }).first();
      const barangay =
        existingBarangay ??
        (await tx.orm.public.Barangay.create({
          name: demoBarangay.name,
          cityId: city.id,
          isDemo: true,
        }));

      const seededUsers = new Map<string, number>();
      for (const demoUser of demoBarangay.users) {
        const existingUser = await tx.orm.public.User.where({
          email: demoUser.email,
        }).first();
        const user =
          existingUser ??
          (await tx.orm.public.User.create({
            email: demoUser.email,
            passwordHash,
            role: demoUser.role,
            barangayId: barangay.id,
          }));
        if (existingUser) {
          await tx.orm.public.User.where({ id: user.id }).updateFirst({
            role: demoUser.role,
            barangayId: barangay.id,
          });
        }
        seededUsers.set(demoUser.slot, user.id);
      }

      await tx.orm.public.Barangay.where({ id: barangay.id }).updateFirst({
        primaryUserId: seededUsers.get('primary')!,
        backupUserId: seededUsers.get('backup')!,
      });
    }
  });
}

if (import.meta.main) {
  try {
    await seedDatabase();
    console.log(
      `Seeded "${DEMO_CITY_NAME}" with ${DEMO_BARANGAYS.length} demo barangays.`,
    );
  } finally {
    await db.close();
  }
}
