import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

const execFileAsync = promisify(execFile);

const API_BASE = 'http://localhost:3000';
const API = '/api/v1';
const password =
  process.env.PLAYWRIGHT_SEED_PASSWORD ??
  process.env.SEED_PASSWORD ??
  'demo-password';

const OFFICIAL_EMAIL = 'north.primary@example.com';
const COLLECTOR_EMAIL = 'north.collector@example.com';

interface StaffPickup {
  id: number;
  streetId: number;
  date: string;
  status: string;
  reason: string | null;
  changed: boolean;
}

let officialCtx: APIRequestContext;
let collectorCtx: APIRequestContext;
let collectorStreetName: string;
let collectorStreetId: number;
let reportStreetName: string;
let reportNote: string;
let unconfirmedStreetName: string;
let unconfirmedStreetId: number;
let unconfirmedPickupId: number;
let unconfirmedDate: string;

let counter = 0;
function unique(prefix: string): string {
  counter += 1;
  return `${prefix} ${Date.now()}-${counter}`;
}

function manilaToday(): string {
  return new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Manila',
  });
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

async function mustBeOk(
  label: string,
  response: Awaited<ReturnType<APIRequestContext['get']>>,
): Promise<Awaited<ReturnType<APIRequestContext['get']>>> {
  if (!response.ok()) {
    throw new Error(
      `${label} failed with ${response.status()}: ${await response.text()}`,
    );
  }
  return response;
}

async function loginContext(email: string): Promise<APIRequestContext> {
  const ctx = await request.newContext({ baseURL: API_BASE });
  await mustBeOk(
    `POST /auth/login ${email}`,
    await ctx.post(`${API}/auth/login`, {
      data: { email, password },
    }),
  );
  return ctx;
}

async function createArrangedRule(
  streetName: string,
  startTime: string,
  endTime: string,
): Promise<{ streetId: number; ruleId: number }> {
  const streetRes = await mustBeOk(
    `POST /streets ${streetName}`,
    await officialCtx.post(`${API}/streets`, { data: { name: streetName } }),
  );
  const street = (await streetRes.json()) as { id: number };

  const ruleRes = await mustBeOk(
    `POST /rules ${streetName}`,
    await officialCtx.post(`${API}/rules`, {
      data: {
        streetId: street.id,
        wasteType: 'RESIDUAL',
        weekdays: [weekdayOf(manilaToday())],
        startTime,
        endTime,
        collectedBy: 'BARANGAY',
      },
    }),
  );
  const rule = (await ruleRes.json()) as { id: number };

  await mustBeOk(
    `POST /pickups/generate/${rule.id}`,
    await officialCtx.post(`${API}/pickups/generate/${rule.id}`),
  );

  return { streetId: street.id, ruleId: rule.id };
}

async function pickupForStreet(
  ctx: APIRequestContext,
  streetId: number,
  date: string,
): Promise<StaffPickup | undefined> {
  const res = await mustBeOk(
    'GET /pickups',
    await ctx.get(`${API}/pickups?from=${date}&to=${date}`),
  );
  const pickups = (await res.json()) as StaffPickup[];
  return pickups.find((pickup) => pickup.streetId === streetId);
}

async function loginUi(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/staff$/);
}

test.beforeAll(async () => {
  officialCtx = await loginContext(OFFICIAL_EMAIL);
  collectorCtx = await loginContext(COLLECTOR_EMAIL);

  const today = manilaToday();

  collectorStreetName = unique('Collector Street');
  const collector = await createArrangedRule(
    collectorStreetName,
    '20:00',
    '22:00',
  );
  collectorStreetId = collector.streetId;
  const collectorPickup = await pickupForStreet(
    officialCtx,
    collectorStreetId,
    today,
  );
  if (!collectorPickup) {
    throw new Error('Collector arranged pickup for today not found');
  }

  reportStreetName = unique('Report Street');
  reportNote = unique('Missed pickup note');
  const report = await createArrangedRule(reportStreetName, '00:00', '23:59');
  const reportPickup = await pickupForStreet(
    officialCtx,
    report.streetId,
    today,
  );
  if (!reportPickup) {
    throw new Error('Report arranged pickup for today not found');
  }

  // Arrange UNCONFIRMED pickup: generate a real pickup (today) then flip it to
  // UNCONFIRMED via a DB script (same fields the JobsService sweep sets) and pin
  // its date to a past Manila day. Reason (Manila): the API cannot create
  // past-dated pickups and the sweep has no HTTP trigger; direct DB flip is the
  // only deterministic arrange that exercises the real status/state. Residual
  // race: the 15-min cron could also touch rows, but we pin to a fixed past date
  // and assert the exact row id, so a concurrent sweep is a no-op on this row.
  unconfirmedDate = addDays(today, -1);
  unconfirmedStreetName = unique('Unconfirmed Street');
  const unc = await createArrangedRule(unconfirmedStreetName, '20:00', '22:00');
  unconfirmedStreetId = unc.streetId;
  const uncPickup = await pickupForStreet(officialCtx, unconfirmedStreetId, today);
  if (!uncPickup) throw new Error('Unconfirmed arranged pickup for today not found');
  unconfirmedPickupId = uncPickup.id;
  const apiDir = fileURLToPath(new URL('../../api', import.meta.url));
  const script = fileURLToPath(new URL('./arrange-unconfirmed.ts', import.meta.url));
  await execFileAsync('bun', ['run', script, String(unconfirmedPickupId), unconfirmedDate], { cwd: apiDir });

  const anon = await request.newContext({ baseURL: API_BASE });
  await mustBeOk(
    'POST /public/pickups/:id/reports',
    await anon.post(`${API}/public/pickups/${reportPickup.id}/reports`, {
      data: { note: reportNote },
    }),
  );
  await anon.dispose();
});

test.afterAll(async () => {
  await officialCtx.dispose();
  await collectorCtx.dispose();
});

test('official signs in, creates a street and rule, moves a pickup with a reason', async ({
  page,
}) => {
  const today = manilaToday();
  const moveDate = addDays(today, 1);
  const reason = unique('Truck unavailable');
  const streetName = unique('Official Street');

  await loginUi(page, OFFICIAL_EMAIL);

  await page.getByRole('link', { name: 'Rules' }).click();
  await expect(page).toHaveURL(/\/staff\/rules$/);

  await page.getByLabel('New street name').fill(streetName);
  await page.getByRole('button', { name: 'Create street' }).click();

  await expect(page.getByLabel('Street', { exact: true })).toContainText(
    streetName,
  );
  await page
    .getByLabel('Street', { exact: true })
    .selectOption({ label: streetName });
  await page.getByLabel('Waste type').selectOption({ label: 'Residual' });
  await page
    .getByLabel(DAY_NAMES[weekdayOf(today)]!, { exact: true })
    .check();
  await page.getByLabel('Start time').fill('20:00');
  await page.getByLabel('End time').fill('22:00');
  await page.getByLabel('Collected by').selectOption({ label: 'Barangay' });
  await page.getByRole('button', { name: 'Create rule' }).click();

  const ruleRow = page
    .getByRole('listitem')
    .filter({ hasText: streetName })
    .first();
  await expect(ruleRow).toBeVisible();

  const streetsRes = await mustBeOk(
    'GET /streets',
    await officialCtx.get(`${API}/streets`),
  );
  const streets = (await streetsRes.json()) as Array<{
    id: number;
    name: string;
  }>;
  const street = streets.find((s) => s.name === streetName);
  expect(street, 'UI-created street found via API').toBeTruthy();

  const pickup = await pickupForStreet(officialCtx, street!.id, today);
  expect(pickup, 'pickups generated for today').toBeTruthy();

  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page).toHaveURL(/\/staff$/);

  const row = page
    .getByRole('listitem')
    .filter({ hasText: streetName })
    .first();
  await expect(row).toBeVisible();
  await row.getByLabel('New date').fill(moveDate);
  await row.getByLabel('Reason').fill(reason);
  await row.getByRole('button', { name: 'Move' }).click();

  await expect(row).toBeHidden();

  const moved = await pickupForStreet(officialCtx, street!.id, moveDate);
  expect(moved, 'pickup moved to target date').toBeTruthy();
  expect(moved).toMatchObject({
    date: moveDate,
    reason,
    changed: true,
  });
});

test('collector confirms today pickup and cannot open rules', async ({
  page,
}) => {
  const today = manilaToday();

  await loginUi(page, COLLECTOR_EMAIL);

  const row = page
    .getByRole('listitem')
    .filter({ hasText: collectorStreetName })
    .first();
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Collected' }).click();
  await expect(row).toBeHidden();

  const confirmed = await pickupForStreet(
    collectorCtx,
    collectorStreetId,
    today,
  );
  expect(confirmed).toMatchObject({ status: 'COLLECTED' });

  await page.goto('/staff/rules');
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByLabel('New street name')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Rules' })).toHaveCount(0);

  const forbidden = await collectorCtx.post(`${API}/rules`, {
    data: {
      streetId: collectorStreetId,
      wasteType: 'RESIDUAL',
      weekdays: [weekdayOf(today)],
      startTime: '20:00',
      endTime: '22:00',
      collectedBy: 'BARANGAY',
    },
  });
  expect(forbidden.status()).toBe(403);
});

test('official sees a missed report and can resolve it', async ({ page }) => {
  await loginUi(page, OFFICIAL_EMAIL);

  await page.getByRole('link', { name: 'Reports' }).click();
  await expect(page).toHaveURL(/\/staff\/reports$/);

  const row = page
    .getByRole('listitem')
    .filter({ hasText: reportNote })
    .first();
  await expect(row).toBeVisible();
  await expect(row).toContainText(reportStreetName);
  await expect(row).toContainText(/open/i);

  await row.getByRole('button', { name: 'Resolve' }).click();
  await expect(row).toContainText(/resolved/i);

  const res = await mustBeOk(
    'GET /reports',
    await officialCtx.get(`${API}/reports`),
  );
  const reports = (await res.json()) as Array<{
    note: string | null;
    status: string;
  }>;
  const saved = reports.find((r) => r.note === reportNote);
  expect(saved).toMatchObject({ status: 'RESOLVED' });
});


test('official sees unconfirmed pickup first and can collect it (no move/cancel)', async ({
  page,
}) => {
  await loginUi(page, OFFICIAL_EMAIL);

  const sections = page.locator('section');
  const unconfirmedSection = sections.filter({ hasText: 'Unconfirmed' }).first();
  const todaySection = sections.filter({ hasText: "Today's pickups" }).first();
  await expect(unconfirmedSection).toBeVisible();
  await expect(todaySection).toBeVisible();

  // Unconfirmed section is rendered before Today's pickups.
  const [uBox, tBox] = await Promise.all([
    unconfirmedSection.boundingBox(),
    todaySection.boundingBox(),
  ]);
  expect(uBox, 'unconfirmed section box').toBeTruthy();
  expect(tBox, 'today section box').toBeTruthy();
  expect(uBox!.y).toBeLessThan(tBox!.y);

  const row = unconfirmedSection
    .getByRole('listitem')
    .filter({ hasText: unconfirmedStreetName })
    .first();
  await expect(row).toBeVisible();
  await expect(row).toContainText(/unconfirmed/i);
  await expect(row.getByRole('button', { name: 'Collected' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Missed' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Move' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Cancel pickup' })).toHaveCount(0);

  await row.getByRole('button', { name: 'Collected' }).click();
  await expect(row).toBeHidden();

  const res = await mustBeOk(
    'GET /pickups unconfirmed row',
    await officialCtx.get(`${API}/pickups?status=UNCONFIRMED`),
  );
  const pickups = (await res.json()) as StaffPickup[];
  const found = pickups.find((p) => p.id === unconfirmedPickupId);
  expect(found).toBeUndefined();

  const res2 = await mustBeOk(
    'GET /pickups confirmed row',
    await officialCtx.get(`${API}/pickups?from=${unconfirmedDate}&to=${unconfirmedDate}`),
  );
  const dayPickups = (await res2.json()) as StaffPickup[];
  const confirmed = dayPickups.find((p) => p.id === unconfirmedPickupId);
  expect(confirmed).toMatchObject({ status: 'COLLECTED' });
});




