const HOUR = 3_600_000;
export const REPORT_WINDOW_MS = 48 * HOUR;

export const manilaDate = (at: Date): string =>
  new Date(at.getTime() + 8 * HOUR).toISOString().slice(0, 10);

const manilaInstant = (date: string, time: string): number =>
  Date.parse(`${date}T${time}+08:00`);

export function isReportable(
  pickup: { date: string; startTime: string; endTime: string; status: string },
  now: Date,
): boolean {
  if (pickup.status !== 'SCHEDULED' && pickup.status !== 'UNCONFIRMED') return false;
  const at = now.getTime();

  return (
    at >= manilaInstant(pickup.date, pickup.startTime) &&
    at <= manilaInstant(pickup.date, pickup.endTime) + REPORT_WINDOW_MS
  );
}
