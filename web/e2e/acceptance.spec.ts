import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  expect,
  request,
  test,
  type APIRequestContext,
} from '@playwright/test';

const execFileAsync = promisify(execFile);

const API_BASE = 'http://localhost:3000';
const API = '/api/v1';
const password =
  process.env.PLAYWRIGHT_SEED_PASSWORD ??
  process.env.SEED_PASSWORD ??
  'demo-password';
const OFFICIAL_EMAIL = 'north.primary@example.com';

interface StaffPickup {
  id: number;
  streetId: number;
  date: string;
  startTime: string;
  endTime: string;
  wasteType: string;
  status: string;
  reason: string | null;
  changed: boolean;
}

function unique(prefix: string): string {
  return `${prefix} ${Date.now()}`;
}

function manilaToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function mustBeOk(
  label: string,
  response: Awaited<ReturnType<APIRequestContext['get']>>,
) {
  if (!response.ok()) {
    throw new Error(
      `${label} failed with ${response.status()}: ${await response.text()}`,
    );
  }
  return response;
}

test('acceptance: rule and exception, resident sees moved date, sweep marks unconfirmed', async ({
  page,
}) => {
  const today = manilaToday();
  const moveDate = addDays(today, 1);
  const streetName = unique('Acceptance Street');
  const reason = unique('Acceptance move');

  const ctx = await request.newContext({ baseURL: API_BASE });
  await mustBeOk(
    'POST /auth/login',
    await ctx.post(`${API}/auth/login`, {
      data: { email: OFFICIAL_EMAIL, password },
    }),
  );
  const me = (await (
    await mustBeOk('GET /auth/me', await ctx.get(`${API}/auth/me`))
  ).json()) as {
    barangayId: number;
  };

  const street = (await (
    await mustBeOk(
      'POST /streets',
      await ctx.post(`${API}/streets`, { data: { name: streetName } }),
    )
  ).json()) as { id: number };

  const rule = (await (
    await mustBeOk(
      'POST /rules',
      await ctx.post(`${API}/rules`, {
        data: {
          streetId: street.id,
          wasteType: 'RESIDUAL',
          weekdays: [weekdayOf(today)],
          startTime: '06:00',
          endTime: '08:00',
          collectedBy: 'BARANGAY',
        },
      }),
    )
  ).json()) as { id: number };

  await mustBeOk(
    'POST /pickups/generate/:id',
    await ctx.post(`${API}/pickups/generate/${rule.id}`),
  );

  const dayPickups = (await (
    await mustBeOk(
      'GET /pickups today',
      await ctx.get(`${API}/pickups?from=${today}&to=${today}`),
    )
  ).json()) as StaffPickup[];
  const pickup = dayPickups.find((p) => p.streetId === street.id);
  expect(pickup, 'generated pickup for today').toBeTruthy();

  await mustBeOk(
    'POST /pickups/exceptions MOVE',
    await ctx.post(`${API}/pickups/exceptions`, {
      data: {
        pickupIds: [pickup!.id],
        action: 'MOVE',
        newDate: moveDate,
        reason,
      },
    }),
  );

  // Resident (no account) sees the moved date first via the public endpoint.
  const anon = await request.newContext({ baseURL: API_BASE });
  const payload = (await (
    await mustBeOk(
      'GET /public/streets/:id/pickups',
      await anon.get(`${API}/public/streets/${street.id}/pickups`),
    )
  ).json()) as { pickups: StaffPickup[] };
  await anon.dispose();
  expect(payload.pickups[0]).toMatchObject({
    id: pickup!.id,
    date: moveDate,
    reason,
    changed: true,
    status: 'SCHEDULED',
  });

  const barangays = (await (
    await mustBeOk(
      'GET /public/barangays',
      await ctx.get(`${API}/public/barangays`),
    )
  ).json()) as Array<{ id: number; name: string }>;
  const barangayName = barangays.find((b) => b.id === me.barangayId)?.name;
  expect(barangayName, 'caller barangay in public list').toBeTruthy();

  await page.goto('/');
  await page.getByLabel(/barangay/i).selectOption({ label: barangayName! });
  await page.getByLabel(/street/i).selectOption({ label: streetName });
  await expect(page.getByRole('heading', { name: streetName })).toBeVisible();
  await expect(page.getByText(formatDate(moveDate)).first()).toBeVisible();

  // Run the sweep as if it were 11:00 Manila on the moved date:
  // window 06:00-08:00, confirm deadline = end + 2h = 10:00 Manila = 02:00Z.
  const apiDir = fileURLToPath(new URL('../../api', import.meta.url));
  const script = fileURLToPath(
    new URL('./run-unconfirmed.ts', import.meta.url),
  );
  await execFileAsync('bun', ['run', script, `${moveDate}T03:00:00Z`], {
    cwd: apiDir,
  });

  const unconfirmed = (await (
    await mustBeOk(
      'GET /pickups?status=UNCONFIRMED',
      await ctx.get(`${API}/pickups?status=UNCONFIRMED`),
    )
  ).json()) as StaffPickup[];
  const swept = unconfirmed.find((p) => p.id === pickup!.id);
  expect(swept, 'pickup marked UNCONFIRMED by the sweep').toMatchObject({
    status: 'UNCONFIRMED',
    date: moveDate,
  });

  await ctx.dispose();
});
