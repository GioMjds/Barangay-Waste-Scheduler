import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  reportsQuery,
  resolveReport,
  type StaffReport,
} from "@/features/staff/api";
import { apiErrorMessage } from "@/shared/lib/api-client";
import { StaffNav } from "./StaffNav";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  cx,
} from "@/components/ui";
import {
  formatDate,
  formatTimeRange,
  formatUpdatedAt,
} from "@/shared/lib/format";

type Filter = "ALL" | "OPEN" | "RESOLVED";

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "RESOLVED", label: "Resolved" },
];

function ReportRow({ report }: { report: StaffReport }) {
  const queryClient = useQueryClient();

  const resolveMutation = useMutation({
    mutationFn: () => resolveReport(report.id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["staff", "reports"] }),
  });

  const isOpen = report.status === "OPEN";

  return (
    <li>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="inline-flex min-w-0 items-center gap-2 text-lg font-bold text-stone-900">
            <Icon name="pin" className="h-5 w-5 shrink-0 text-green-800" />
            <span className="truncate">{report.pickup.street.name}</span>
          </p>
          <Badge tone={isOpen ? "amber" : "green"} icon={isOpen ? "alert" : "check"}>
            {isOpen ? "Open" : "Resolved"}
          </Badge>
        </div>

        <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-stone-700">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="calendar" className="h-4 w-4 text-stone-400" />
            {formatDate(report.pickup.date)}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Icon name="clock" className="h-4 w-4 text-stone-400" />
            {formatTimeRange(report.pickup.startTime, report.pickup.endTime)}
          </span>
        </p>

        <blockquote className="mt-3 rounded-2xl bg-stone-50 px-4 py-3 text-stone-800 ring-1 ring-stone-200/80">
          <p className="text-sm sm:text-base">
            {report.note ? `“${report.note}”` : "No note"}
          </p>
        </blockquote>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-500">
            Reported {formatUpdatedAt(report.createdAt)}
          </p>
          {isOpen ? (
            <Button
              size="sm"
              loading={resolveMutation.isPending}
              disabled={resolveMutation.isPending}
              onClick={() => resolveMutation.mutate()}
            >
              <Icon name="check" className="h-4 w-4" />
              {resolveMutation.isPending ? "Resolving…" : "Resolve"}
            </Button>
          ) : null}
        </div>

        {resolveMutation.isError ? (
          <p
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800 ring-1 ring-red-200"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {apiErrorMessage(resolveMutation.error, "Could not resolve this report.")}
          </p>
        ) : null}
      </Card>
    </li>
  );
}

export function ReportsPage() {
  const reports = useQuery(reportsQuery);
  const [filter, setFilter] = useState<Filter>("ALL");

  const all = reports.data ?? [];
  const openCount = all.filter((report) => report.status === "OPEN").length;
  const resolvedCount = all.length - openCount;
  const visible =
    filter === "ALL"
      ? all
      : all.filter((report) => report.status === filter);

  return (
    <div className="pb-24 sm:pb-0">
      <StaffNav />

      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight">
          Missed pickup reports
        </h1>
        <p className="mt-1.5 text-stone-600">
          Sent by residents from street pages. Resolve each one once the
          barangay has followed up — reporting never changes a pickup&apos;s
          status by itself.
        </p>
      </div>

      {reports.data ? (
        <div
          className="mt-5 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter reports by status"
        >
          {FILTERS.map((item) => {
            const count =
              item.value === "ALL"
                ? all.length
                : item.value === "OPEN"
                  ? openCount
                  : resolvedCount;
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={cx(
                  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-bold transition duration-200 active:scale-[0.97]",
                  active
                    ? "bg-green-800 text-white shadow-sm"
                    : "bg-white text-stone-700 shadow-sm ring-1 ring-stone-300 hover:ring-stone-400",
                )}
              >
                {item.label}
                <span
                  className={cx(
                    "rounded-full px-2 py-0.5 text-xs tabular-nums",
                    active ? "bg-white/20" : "bg-stone-100",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mt-5 max-w-3xl">
        {reports.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <span className="sr-only">Loading…</span>
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : null}

        {reports.isError ? (
          <ErrorState
            message="Could not load reports."
            onRetry={() => void reports.refetch()}
          />
        ) : null}

        {reports.data && visible.length === 0 ? (
          <EmptyState
            icon="file"
            title={
              filter === "ALL"
                ? "No reports"
                : filter === "OPEN"
                  ? "No open reports"
                  : "No resolved reports"
            }
            description={
              filter === "ALL"
                ? "Residents haven't reported any missed pickups yet. New reports will appear here."
                : "Try a different filter above."
            }
          />
        ) : null}

        <ul className="flex flex-col gap-3">
          {visible.map((report) => (
            <ReportRow key={report.id} report={report} />
          ))}
        </ul>
      </div>
    </div>
  );
}
