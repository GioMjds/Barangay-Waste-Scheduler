const MANILA_TIME_ZONE = 'Asia/Manila';
const DAY_MS = 86_400_000;

function parseDateToUtcMs(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

function formatUtcMsToDate(ms: number): string {
  const d = new Date(ms);
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${month}-${day}`;
}

export function todayInManila(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MANILA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

export function addDays(date: string, days: number): string {
  return formatUtcMsToDate(parseDateToUtcMs(date) + days * DAY_MS);
}

export function pickupDates(
  weekdays: number[],
  from: string,
  to: string,
): string[] {
  const wanted = new Set(weekdays);
  const result: string[] = [];
  for (
    let ms = parseDateToUtcMs(from);
    ms <= parseDateToUtcMs(to);
    ms += DAY_MS
  ) {
    if (wanted.has(new Date(ms).getUTCDay())) {
      result.push(formatUtcMsToDate(ms));
    }
  }
  return result;
}

export function manilaInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+08:00`);
}

export function confirmDeadline(date: string, endTime: string): Date {
  return new Date(manilaInstant(date, endTime).getTime() + 2 * 60 * 60 * 1000);
}
