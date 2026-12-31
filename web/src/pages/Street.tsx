import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import {
  reportMissedPickup,
  streetPickupsQuery,
  type Pickup,
  type StreetPickups,
} from '@/features/public/api';
import { Icon } from '@/components/icons';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Skeleton,
  cx,
} from '@/components/ui';
import { apiErrorMessage } from '@/shared/lib/api-client';
import {
  daysUntil,
  formatCollectedBy,
  formatDate,
  formatTimeRange,
  formatUpdatedAt,
  formatWasteType,
  relativeDayLabel,
  todayInManila,
  wasteMeta,
} from '@/shared/lib/format';

function BackLink() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-white pr-4 pl-2.5 text-sm font-bold text-green-900 shadow-sm ring-1 ring-stone-300 transition hover:ring-green-700 active:scale-[0.97]"
    >
      <Icon name="chevL" className="h-4 w-4" />
      All barangays
    </Link>
  );
}

function pickupDateParts(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return {
    weekday: date.toLocaleDateString('en-PH', { weekday: 'short' }),
    day: date.toLocaleDateString('en-PH', { day: 'numeric' }),
    month: date.toLocaleDateString('en-PH', { month: 'short' }),
  };
}

function PickupRow({ pickup }: { pickup: Pickup }) {
  const cancelled = pickup.status === 'CANCELLED';
  const meta = wasteMeta(pickup.wasteType);
  const parts = pickupDateParts(pickup.date);
  const diff = daysUntil(pickup.date);

  return (
    <li>
      <Card
        className={cx(
          'flex gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift sm:p-5',
          cancelled && 'opacity-70',
        )}
      >
        <div
          className={cx(
            'flex w-17 shrink-0 flex-col items-center self-start rounded-2xl px-1 py-3 text-center',
            cancelled
              ? 'bg-stone-100 text-stone-400'
              : 'bg-green-800/10 text-green-950',
          )}
        >
          <span className="text-xs font-bold tracking-wide uppercase">
            {parts.weekday}
          </span>
          <span className="text-2xl leading-tight font-bold tabular-nums">
            {parts.day}
          </span>
          <span className="text-xs font-bold tracking-wide uppercase">
            {parts.month}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={cx(
                'font-bold text-stone-900',
                cancelled && 'text-stone-400 line-through',
              )}
            >
              {formatDate(pickup.date)}
            </p>
            {!cancelled && diff >= 0 ? (
              <Badge tone="green">{relativeDayLabel(pickup.date)}</Badge>
            ) : null}
            {cancelled ? (
              <Badge tone="red" icon="x">
                Cancelled
              </Badge>
            ) : null}
            {pickup.changed && !cancelled ? (
              <Badge tone="amber" icon="refresh">
                Schedule changed
              </Badge>
            ) : null}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset',
                cancelled
                  ? 'bg-stone-100 text-stone-500 ring-stone-300'
                  : meta.badgeClass,
              )}
            >
              <Icon name={meta.icon} className="h-3.5 w-3.5" />
              {formatWasteType(pickup.wasteType)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 tabular-nums">
              <Icon name="clock" className="h-4 w-4 text-stone-400" />
              {formatTimeRange(pickup.startTime, pickup.endTime)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm text-stone-500">
              <Icon name="truck" className="h-4 w-4 text-stone-400" />
              {formatCollectedBy(pickup.collectedBy)}
            </span>
          </div>

          {pickup.reason ? (
            <p
              role={cancelled ? undefined : 'note'}
              className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200"
            >
              <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {cancelled ? 'Cancelled' : 'Reason'}: {pickup.reason}
              </span>
            </p>
          ) : null}
        </div>
      </Card>
    </li>
  );
}

function ReportMissedForm({ pickup }: { pickup: Pickup }) {
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const meta = wasteMeta(pickup.wasteType);

  const reportMutation = useMutation({
    mutationFn: () => reportMissedPickup(pickup.id, note),
    onSuccess: () => setDone(true),
  });

  if (done) {
    return (
      <div
        role="status"
        className="mt-3 flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
          <Icon name="check" className="h-5 w-5" />
        </span>
        <div>
          <p className="font-bold text-emerald-950">
            Report received — thank you.
          </p>
          <p className="text-sm text-emerald-900/80">
            Barangay staff will check on this pickup. Reporting does not change
            the schedule by itself.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mt-3 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        reportMutation.mutate();
      }}
    >
      <Field
        label="Note (optional)"
        htmlFor={`report-note-${pickup.id}`}
        hint={`Up to 300 characters. ${note.length}/300`}
      >
        <textarea
          id={`report-note-${pickup.id}`}
          className="min-h-20 w-full resize-y rounded-xl bg-white px-4 py-3 text-base text-stone-900 shadow-inner ring-1 ring-stone-300 transition placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-green-700"
          value={note}
          maxLength={300}
          placeholder="e.g. Waste was ready before the window, but no truck came."
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {reportMutation.isError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
        >
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          {apiErrorMessage(
            reportMutation.error,
            'Could not send this report. Please try again.',
          )}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="danger"
        size="sm"
        loading={reportMutation.isPending}
        className="self-start"
      >
        <Icon name="flag" className="h-4 w-4" />
        {reportMutation.isPending ? 'Sending report…' : 'Report missed pickup'}
      </Button>
      <span className="sr-only">
        {meta.label} pickup on {formatDate(pickup.date)}
      </span>
    </form>
  );
}

function NextPickupHero({ pickup }: { pickup: Pickup }) {
  const meta = wasteMeta(pickup.wasteType);
  return (
    <section
      aria-label="Next pickup"
      className="relative overflow-hidden rounded-4xl bg-green-950 p-6 text-white shadow-lift sm:p-7"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -right-10 h-44 w-44 rounded-full bg-emerald-400/20 blur-2xl"
      />
      <Icon
        name="truck"
        className="pointer-events-none absolute -right-4 -bottom-6 h-36 w-36 rotate-6 text-white/10"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span
            className={cx(
              'grid h-16 w-16 shrink-0 place-items-center rounded-3xl shadow-card ring-4 ring-white/15',
              meta.tileClass,
            )}
          >
            <Icon name={meta.icon} className="h-8 w-8" />
          </span>
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm font-bold tracking-wide text-emerald-300 uppercase">
              Next pickup
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-white normal-case ring-1 ring-white/20">
                {relativeDayLabel(pickup.date)}
              </span>
              {pickup.changed ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-amber-950 normal-case">
                  <Icon name="refresh" className="h-3.5 w-3.5" />
                  Schedule changed
                </span>
              ) : null}
            </p>
            <p className="text-lg font-bold sm:text-xl">
              {formatWasteType(pickup.wasteType)} waste
            </p>
          </div>
        </div>
      </div>
      <div className="relative mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
          <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-200 uppercase">
            <Icon name="calendar" className="h-4 w-4" /> Date
          </p>
          <p className="mt-1 font-bold">{formatDate(pickup.date)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
          <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-200 uppercase">
            <Icon name="clock" className="h-4 w-4" /> Time window
          </p>
          <p className="mt-1 font-bold tabular-nums">
            {formatTimeRange(pickup.startTime, pickup.endTime)}
          </p>
        </div>
        <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
          <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-200 uppercase">
            <Icon name="truck" className="h-4 w-4" /> Collected by
          </p>
          <p className="mt-1 font-bold">
            {formatCollectedBy(pickup.collectedBy)}
          </p>
        </div>
      </div>
      {pickup.reason ? (
        <p className="relative mt-4 flex items-start gap-2 rounded-2xl bg-amber-400/15 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-300/30">
          <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Reason: {pickup.reason}</span>
        </p>
      ) : null}
    </section>
  );
}

function StreetContent({ data }: { data: StreetPickups }) {
  const today = todayInManila();
  const nextPickup =
    data.pickups.find((pickup) => pickup.status !== 'CANCELLED') ?? null;
  const recent = data.recentPickups ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <BackLink />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
              {data.street.name}
            </h1>
            <p className="mt-1 inline-flex items-center gap-1.5 font-medium text-stone-600">
              <Icon name="pin" className="h-4.5 w-4.5 text-green-800" />
              {data.barangay.name}
            </p>
          </div>
          {data.isDemo ? (
            <Badge tone="amber" icon="tag" className="animate-pop">
              Demo data
            </Badge>
          ) : null}
        </div>
        <p className="inline-flex flex-wrap items-center gap-1.5 text-sm text-stone-500">
          <Icon name="refresh" className="h-4 w-4" />
          Last updated: {formatUpdatedAt(data.updatedAt)}
          <span className="text-stone-400">(Philippine Time)</span>
        </p>
      </div>

      {data.pickups.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No schedule yet"
          description="Your barangay hasn't published a pickup schedule for this street yet. Check back soon — new schedules appear here as soon as they're set."
        >
          <Link
            to="/"
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-green-900 active:scale-[0.97]"
          >
            <Icon name="pin" className="h-4 w-4" />
            Find another street
          </Link>
        </EmptyState>
      ) : (
        <>
          {nextPickup ? (
            <NextPickupHero pickup={nextPickup} />
          ) : (
            <p
              role="alert"
              className="flex items-start gap-3 rounded-3xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200 sm:p-5"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-500 text-white">
                <Icon name="alert" className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-bold">
                  The upcoming pickups for this street were cancelled.
                </span>
                <span className="text-sm text-amber-900/85">
                  Details from the barangay are listed below.
                </span>
              </span>
            </p>
          )}

          <section aria-labelledby="upcoming-heading">
            <div className="flex items-center gap-2.5">
              <h2
                id="upcoming-heading"
                className="text-xl font-bold tracking-tight"
              >
                Upcoming pickups
              </h2>
              <Badge tone="stone">{data.pickups.length}</Badge>
            </div>
            <ul className="mt-3 flex flex-col gap-3">
              {data.pickups.map((pickup) => (
                <PickupRow key={pickup.id} pickup={pickup} />
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 text-sm text-stone-500">
              <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
              Please have segregated waste ready before the start of the window.
              Schedules can change — the barangay posts a reason whenever a
              pickup is moved or cancelled.
            </p>
          </section>
        </>
      )}

      {recent.length > 0 ? (
        <section aria-labelledby="recent-heading">
          <div className="flex items-center gap-2.5">
            <h2
              id="recent-heading"
              className="text-xl font-bold tracking-tight"
            >
              Missed a recent pickup?
            </h2>
            <Badge tone="amber">{recent.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-stone-600 sm:text-base">
            These pickups are still within the reporting window — up to 48 hours
            after the collection window. One open report per pickup.
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {recent.map((pickup) => {
              const meta = wasteMeta(pickup.wasteType);
              return (
                <li key={pickup.id}>
                  <Card className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cx(
                          'grid h-10 w-10 place-items-center rounded-xl',
                          meta.tileClass,
                        )}
                      >
                        <Icon name={meta.icon} className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold">
                          {formatWasteType(pickup.wasteType)} ·{' '}
                          {formatDate(pickup.date)}
                        </p>
                        <p className="inline-flex items-center gap-1.5 text-sm text-stone-500 tabular-nums">
                          <Icon name="clock" className="h-3.5 w-3.5" />
                          {formatTimeRange(pickup.startTime, pickup.endTime)}
                          <span aria-hidden="true">·</span>
                          {relativeDayLabel(pickup.date, today)}
                        </p>
                      </div>
                    </div>
                    <ReportMissedForm pickup={pickup} />
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function StreetSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">Loading schedule…</span>
      <Skeleton className="h-11 w-40 rounded-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-44 w-full rounded-4xl" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

export function StreetPage() {
  const { streetId } = useParams();
  const id = Number(streetId ?? 0);
  const validId = Number.isInteger(id) && id > 0;
  const { data, isPending, isError, refetch } = useQuery(
    streetPickupsQuery(validId ? id : 0),
  );

  if (!validId) {
    return (
      <div className="mx-auto w-full max-w-3xl pt-8">
        <EmptyState
          icon="pin"
          title="This street link isn't valid"
          description="The address may be incomplete or out of date. Go back and choose your barangay and street again."
        >
          <div className="mt-2">
            <BackLink />
          </div>
        </EmptyState>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl pt-6">
        <StreetSkeleton />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl pt-8">
        <BackLink />
        <div className="mt-4">
          <ErrorState
            message="Could not load this schedule. The street may no longer exist, or there was a connection problem."
            onRetry={() => void refetch()}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl pt-6">
      <StreetContent data={data} />
    </div>
  );
}
