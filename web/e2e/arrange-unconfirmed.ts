/**
 * Test-only arrange helper: flips a pickup to UNCONFIRMED state (same fields the
 * unconfirmed sweep updates) and pins its date to the given Manila date so the
 * row is deterministically "past window" regardless of wall-clock time.
 * Not a Playwright test. Run with cwd=api/ so prisma/db.ts loads api/.env.
 * Usage: bun run ../web/e2e/arrange-unconfirmed.ts <pickupId> <YYYY-MM-DD>
 */
import { db } from '../../api/prisma/db.ts';

const pickupId = Number(process.argv[2]);
const date = process.argv[3];

if (!Number.isInteger(pickupId) || pickupId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
  throw new Error('usage: arrange-unconfirmed.ts <pickupId> <YYYY-MM-DD>');
}

try {
  const row = await db.orm.public.Pickup.where({ id: pickupId }).updateFirst({
    status: 'UNCONFIRMED',
    date,
    originalDate: date,
  });
  if (!row) throw new Error(`pickup ${pickupId} not found`);
  console.log(JSON.stringify({ id: row.id, status: row.status, date: String(row.date).slice(0, 10) }));
} finally {
  await db.close();
}
