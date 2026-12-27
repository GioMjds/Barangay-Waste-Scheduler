import { expect, request, test, type APIRequestContext } from '@playwright/test';

const API_BASE = 'http://localhost:3000';
const API = '/api/v1';
const password =
  process.env.PLAYWRIGHT_SEED_PASSWORD ??
  process.env.SEED_PASSWORD ??
  'demo-password';

let scheduledStreetId: number;
let scheduledStreetName: string;
let emptyStreetId: number;
let emptyStreetName: string;
let demoBarangayName: string;

function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}`;
}

function normalizeDate(value: string): string {
  return value.slice(0, 10);
}

function normalizeTime(value: string): string {
  return value.slice(0, 5);
}

function formatDate(isoDate: string): string {
  const date = new Date(`${normalizeDate(isoDate)}T00:00:00`);
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function mustBeOk(
  ctx: APIRequestContext,
  path: string,
  response: Awaited<ReturnType<typeof ctx.get>>,
): Promise<Awaited<ReturnType<typeof ctx.get>>> {
  if (!response.ok()) {
    throw new Error(
      `${path} failed with ${response.status()}: ${await response.text()}`,
    );
  }
  return response;
}

test.beforeAll(async () => {
  const ctx = await request.newContext({ baseURL: API_BASE });

  const loginRes = await mustBeOk(
    ctx,
    'POST /auth/login',
    await ctx.post(`${API}/auth/login`, {
      data: { email: 'north.primary@example.com', password },
    }),
  );
  expect(loginRes.ok()).toBeTruthy();

  const meRes = await mustBeOk(ctx, 'GET /auth/me', await ctx.get(`${API}/auth/me`));
  const me = (await meRes.json()) as { barangayId: number };

  scheduledStreetName = uniqueName('Residue Street');
  const scheduledRes = await mustBeOk(
    ctx,
    'POST /streets (scheduled)',
    await ctx.post(`${API}/streets`, {
      data: { name: scheduledStreetName, barangayId: me.barangayId },
    }),
  );
  const scheduledStreet = (await scheduledRes.json()) as { id: number };
  scheduledStreetId = scheduledStreet.id;

  emptyStreetName = uniqueName('Empty Street');
  const emptyRes = await mustBeOk(
    ctx,
    'POST /streets (empty)',
    await ctx.post(`${API}/streets`, {
      data: { name: emptyStreetName, barangayId: me.barangayId },
    }),
  );
  const emptyStreet = (await emptyRes.json()) as { id: number };
  emptyStreetId = emptyStreet.id;

  const ruleRes = await mustBeOk(
    ctx,
    'POST /rules',
    await ctx.post(`${API}/rules`, {
      data: {
        streetId: scheduledStreetId,
        wasteType: 'RESIDUAL',
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startTime: '06:00',
        endTime: '08:00',
        collectedBy: 'BARANGAY',
      },
    }),
  );
  const rule = (await ruleRes.json()) as { id: number };

  await mustBeOk(
    ctx,
    `POST /pickups/generate/${rule.id}`,
    await ctx.post(`${API}/pickups/generate/${rule.id}`),
  );

  const barangaysRes = await mustBeOk(
    ctx,
    'GET /public/barangays',
    await ctx.get(`${API}/public/barangays`),
  );
  const barangays = (await barangaysRes.json()) as Array<{
    id: number;
    name: string;
    isDemo: boolean;
  }>;
  const demo = barangays.find((b) => b.id === me.barangayId);
  if (!demo) throw new Error('Demo barangay for north.primary not found');
  demoBarangayName = demo.name;

  await ctx.dispose();
});

test('resident can pick a barangay and street and see the next pickup', async ({
  page,
}) => {
  const ctx = await request.newContext({ baseURL: API_BASE });
  const pickupsRes = await mustBeOk(
    ctx,
    'GET /public/streets/:id/pickups',
    await ctx.get(`${API}/public/streets/${scheduledStreetId}/pickups`),
  );
  const payload = (await pickupsRes.json()) as {
    isDemo: boolean;
    updatedAt: string;
    pickups: Array<{
      date: string;
      startTime: string;
      endTime: string;
      wasteType: string;
    }>;
  };
  await ctx.dispose();

  expect(payload.pickups.length).toBeGreaterThan(0);
  const next = payload.pickups[0]!;
  const expectedDate = formatDate(next.date);

  await page.goto('/');

  await page.getByLabel(/barangay/i).selectOption({ label: demoBarangayName });
  await expect(page.getByText('Demo data').first()).toBeVisible();

  await page
    .getByLabel(/street/i)
    .selectOption({ label: scheduledStreetName });

  await expect(
    page.getByRole('heading', { name: scheduledStreetName }),
  ).toBeVisible();
  await expect(page.getByText(demoBarangayName)).toBeVisible();
  await expect(page.getByText('Demo data')).toBeVisible();

  await expect(page.getByText(/last updated/i)).toBeVisible();
  await expect(page.getByText(expectedDate).first()).toBeVisible();
  await expect(
    page.getByText(new RegExp(`${normalizeTime(next.startTime)}`)).first(),
  ).toBeVisible();
  await expect(
    page.getByText(new RegExp(`${normalizeTime(next.endTime)}`)).first(),
  ).toBeVisible();
  await expect(page.getByText(/residual/i).first()).toBeVisible();
});

test('empty street shows "No schedule yet"', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel(/barangay/i).selectOption({ label: demoBarangayName });
  await page.getByLabel(/street/i).selectOption({ label: emptyStreetName });

  await expect(
    page.getByRole('heading', { name: emptyStreetName }),
  ).toBeVisible();
  await expect(page.getByText('No schedule yet')).toBeVisible();
});
