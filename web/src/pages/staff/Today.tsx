import { useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthContext";
import { streetsQuery } from "@/features/public/api";
import {
  applyException,
  pickupsInfiniteQuery,
  setPickupStatus,
  type StaffPickup,
} from "@/features/staff/api";
import { apiErrorMessage } from "@/shared/lib/api-client";
import { StaffNav } from "./StaffNav";
import { Icon, type IconName } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Skeleton,
  controlClass,
  cx,
} from "@/components/ui";
import {
  formatCollectedBy,
  formatDate,
  formatTimeRange,
  formatWasteType,
  todayInManila,
  wasteMeta,
} from "@/shared/lib/format";

function statusBadge(status: string): { tone: "green" | "amber" | "red" | "stone"; label: string; icon?: IconName } {
  switch (status) {
    case "UNCONFIRMED":
      return { tone: "amber", label: "Unconfirmed", icon: "alert" };
    case "COLLECTED":
      return { tone: "green", label: "Collected", icon: "check" };
    case "MISSED":
      return { tone: "red", label: "Missed", icon: "x" };
    case "CANCELLED":
      return { tone: "stone", label: "Cancelled", icon: "x" };
    default:
      return { tone: "stone", label: "Scheduled", icon: "clock" };
  }
}

function PickupRow({
  pickup,
  streetName,
  isOfficial,
}: {
  pickup: StaffPickup;
  streetName: string;
  isOfficial: boolean;
}) {
  const queryClient = useQueryClient();
  const [newDate, setNewDate] = useState("");
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["staff", "pickups"] });

  const statusMutation = useMutation({
    mutationFn: (status: "COLLECTED" | "MISSED") =>
      setPickupStatus(pickup.id, status),
    onSuccess: invalidate,
  });

  const exceptionMutation = useMutation({
    mutationFn: (action: "MOVE" | "CANCEL") =>
      applyException({
        pickupId: pickup.id,
        action,
        newDate: action === "MOVE" ? newDate : undefined,
        reason,
      }),
    onSuccess: invalidate,
  });

  const error = statusMutation.error ?? exceptionMutation.error;
  const errorText = error
    ? apiErrorMessage(error, "Could not update this pickup.")
    : localError;

  const act = (action: "MOVE" | "CANCEL") => {
    setLocalError(null);
    if (!reason.trim()) {
      setLocalError("Reason is required.");
      return;
    }
    if (action === "MOVE" && !newDate) {
      setLocalError("New date is required.");
      return;
    }
    exceptionMutation.mutate(action);
  };

  const canConfirm =
    pickup.status === "SCHEDULED" || pickup.status === "UNCONFIRMED";
  const canManageExceptions = isOfficial && pickup.status === "SCHEDULED";
  const waste = wasteMeta(pickup.wasteType);
  const status = statusBadge(pickup.status);

  return (
    <li>
      <Card
        className={cx(
          "p-4 sm:p-5",
          pickup.status === "UNCONFIRMED" && "ring-amber-300/70",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="inline-flex min-w-0 items-center gap-2 text-lg font-bold text-stone-900">
            <Icon name="pin" className="h-5 w-5 shrink-0 text-green-800" />
            <span className="truncate">{streetName}</span>
          </p>
          <Badge tone={status.tone} icon={status.icon}>
            {status.label}
          </Badge>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset", waste.badgeClass)}>
            <Icon name={waste.icon} className="h-3.5 w-3.5" />
            {formatWasteType(pickup.wasteType)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <Icon name="calendar" className="h-4 w-4 text-stone-400" />
            {formatDate(pickup.date)}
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
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
            <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Reason: {pickup.reason}</span>
          </p>
        ) : null}

        {canConfirm ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              className="flex-1 sm:flex-none"
              loading={
                statusMutation.isPending &&
                statusMutation.variables === "COLLECTED"
              }
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("COLLECTED")}
            >
              <Icon name="check" className="h-5 w-5" />
              Collected
            </Button>
            <Button
              variant="danger"
              className="flex-1 sm:flex-none"
              loading={
                statusMutation.isPending &&
                statusMutation.variables === "MISSED"
              }
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("MISSED")}
            >
              <Icon name="x" className="h-5 w-5" />
              Missed
            </Button>
          </div>
        ) : null}

        {canManageExceptions ? (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-stone-50 p-3.5 ring-1 ring-stone-200 sm:p-4">
            <div>
              <p className="text-sm font-bold text-stone-800">
                Move or cancel this pickup
              </p>
              <p className="text-sm text-stone-500">
                Officials only. The reason is shown to residents.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New date" htmlFor={`new-date-${pickup.id}`}>
                <input
                  id={`new-date-${pickup.id}`}
                  type="date"
                  className={controlClass}
                  value={newDate}
                  onChange={(event) => setNewDate(event.target.value)}
                />
              </Field>
              <Field label="Reason" htmlFor={`reason-${pickup.id}`}>
                <input
                  id={`reason-${pickup.id}`}
                  type="text"
                  className={controlClass}
                  placeholder="e.g. Truck unavailable"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={
                  exceptionMutation.isPending &&
                  exceptionMutation.variables === "MOVE"
                }
                disabled={exceptionMutation.isPending}
                onClick={() => act("MOVE")}
              >
                <Icon name="calendar" className="h-4 w-4" />
                Move
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={
                  exceptionMutation.isPending &&
                  exceptionMutation.variables === "CANCEL"
                }
                disabled={exceptionMutation.isPending}
                onClick={() => act("CANCEL")}
              >
                <Icon name="x" className="h-4 w-4" />
                Cancel pickup
              </Button>
            </div>
          </div>
        ) : null}

        {errorText ? (
          <p
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {errorText}
          </p>
        ) : null}
      </Card>
    </li>
  );
}

function StatCard({
  icon,
  label,
  value,
  toneClass,
}: {
  icon: IconName;
  label: string;
  value: React.ReactNode;
  toneClass: string;
}) {
  return (
    <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
      <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl", toneClass)}>
        <Icon name={icon} className="h-4.5 w-4.5 sm:h-5.5 sm:w-5.5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xl leading-tight font-bold tabular-nums sm:text-2xl">
          {value}
        </span>
        <span className="block text-[11px] leading-tight font-bold text-stone-500 sm:text-sm">
          {label}
        </span>
      </span>
    </Card>
  );
}

function LoadMore({
  hasNextPage,
  isFetchingNextPage,
  isError,
  onLoadMore,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isError: boolean;
  onLoadMore: () => void;
}) {
  if (!hasNextPage) return null;

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        loading={isFetchingNextPage}
        disabled={isFetchingNextPage}
        onClick={onLoadMore}
      >
        <Icon name="chevD" className="h-5 w-5" />
        {isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>
      {isError ? (
        <p
          role="alert"
          className="flex items-center gap-2 text-sm font-medium text-red-800"
        >
          <Icon name="alert" className="h-4 w-4 shrink-0" />
          Could not load more pickups.
          <button
            type="button"
            className="cursor-pointer font-bold underline underline-offset-2"
            onClick={onLoadMore}
          >
            Try again
          </button>
        </p>
      ) : null}
    </div>
  );
}

export function TodayPage() {
  const { user } = useAuth();
  const today = todayInManila();

  const unconfirmed = useInfiniteQuery(
    pickupsInfiniteQuery({ status: "UNCONFIRMED" }),
  );
  const todays = useInfiniteQuery(
    pickupsInfiniteQuery({ from: today, to: today, status: "SCHEDULED" }),
  );
  const streets = useQuery(streetsQuery(user?.barangayId ?? 0));

  const streetNameById = new Map(
    (streets.data ?? []).map((street) => [street.id, street.name]),
  );
  const nameFor = (pickup: StaffPickup) =>
    streetNameById.get(pickup.streetId) ?? `Street ${pickup.streetId}`;

  const isOfficial = user?.role === "OFFICIAL";
  const unconfirmedPickups =
    unconfirmed.data?.pages.flatMap((page) => page.items) ?? [];
  const unconfirmedTotal = unconfirmed.data?.pages[0]?.total;
  const scheduledToday =
    todays.data?.pages.flatMap((page) => page.items) ?? [];
  const scheduledTotal = todays.data?.pages[0]?.total;

  return (
    <div className="pb-24 sm:pb-0">
      <StaffNav />

      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight">Today</h1>
        <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-stone-600">
          <Icon name="calendar" className="h-4.5 w-4.5 text-green-800" />
          {formatDate(today)}
          <span className="text-stone-400">· Philippine time</span>
        </p>
      </div>

      <div
        className="mt-5 grid max-w-3xl grid-cols-3 gap-2 sm:gap-3"
        aria-label="Today at a glance"
      >
        <StatCard
          icon="alert"
          label="Unconfirmed"
          value={
            unconfirmed.isPending ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              (unconfirmedTotal ?? 0)
            )
          }
          toneClass={
            (unconfirmedTotal ?? 0) > 0
              ? "bg-amber-500 text-white"
              : "bg-amber-100 text-amber-900"
          }
        />
        <StatCard
          icon="truck"
          label="Due today"
          value={
            todays.isPending ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              (scheduledTotal ?? 0)
            )
          }
          toneClass="bg-green-800/10 text-green-900"
        />
        <StatCard
          icon="pin"
          label="Streets"
          value={
            streets.isPending ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              (streets.data?.length ?? 0)
            )
          }
          toneClass="bg-sky-100 text-sky-900"
        />
      </div>

      <section className="mt-8 max-w-3xl">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-500 text-white">
            <Icon name="alert" className="h-5 w-5" />
          </span>
          <h2 className="text-xl font-bold tracking-tight">Unconfirmed</h2>
          {unconfirmedTotal !== undefined ? (
            <Badge tone={unconfirmedTotal > 0 ? "amber" : "stone"}>
              {unconfirmedTotal}
            </Badge>
          ) : null}
        </div>
        <p className="mt-1.5 text-sm text-stone-600 sm:text-base">
          Pickups whose window ended without confirmation. Please confirm or
          mark them missed.
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {unconfirmed.isPending ? (
            <div className="flex flex-col gap-3" aria-busy="true">
              <span className="sr-only">Loading…</span>
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : null}
          {unconfirmed.isError && !unconfirmed.data ? (
            <ErrorState
              message="Could not load unconfirmed pickups."
              onRetry={() => void unconfirmed.refetch()}
            />
          ) : null}
          {unconfirmed.data && unconfirmedPickups.length === 0 ? (
            <EmptyState
              icon="check"
              title="All caught up"
              description="No unconfirmed pickups. Everything whose window has ended has been confirmed."
            />
          ) : null}
          <ul className="flex flex-col gap-3">
            {unconfirmedPickups.map((pickup) => (
              <PickupRow
                key={pickup.id}
                pickup={pickup}
                streetName={nameFor(pickup)}
                isOfficial={isOfficial}
              />
            ))}
          </ul>
          <LoadMore
            hasNextPage={unconfirmed.hasNextPage}
            isFetchingNextPage={unconfirmed.isFetchingNextPage}
            isError={unconfirmed.isFetchNextPageError}
            onLoadMore={() => void unconfirmed.fetchNextPage()}
          />
        </div>
      </section>

      <section className="mt-10 max-w-3xl">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-green-800 text-white">
            <Icon name="calendar" className="h-5 w-5" />
          </span>
          <h2 className="text-xl font-bold tracking-tight">Today&apos;s pickups</h2>
          {scheduledTotal !== undefined ? (
            <Badge tone="stone">{scheduledTotal}</Badge>
          ) : null}
        </div>
        <p className="mt-1.5 text-sm text-stone-600 tabular-nums sm:text-base">
          {formatDate(today)} · Philippine time
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {todays.isPending ? (
            <div className="flex flex-col gap-3" aria-busy="true">
              <span className="sr-only">Loading…</span>
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : null}
          {todays.isError && !todays.data ? (
            <ErrorState
              message="Could not load today's pickups."
              onRetry={() => void todays.refetch()}
            />
          ) : null}
          {todays.data && scheduledToday.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No pickups scheduled for today"
              description="Nothing is due today. New pickups appear here as soon as rules generate them."
            />
          ) : null}
          <ul className="flex flex-col gap-3">
            {scheduledToday.map((pickup) => (
              <PickupRow
                key={pickup.id}
                pickup={pickup}
                streetName={nameFor(pickup)}
                isOfficial={isOfficial}
              />
            ))}
          </ul>
          <LoadMore
            hasNextPage={todays.hasNextPage}
            isFetchingNextPage={todays.isFetchingNextPage}
            isError={todays.isFetchNextPageError}
            onLoadMore={() => void todays.fetchNextPage()}
          />
        </div>
      </section>
    </div>
  );
}
