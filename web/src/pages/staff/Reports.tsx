import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  reportsQuery,
  resolveReport,
  type StaffReport,
} from '@/features/staff/api';
import { apiErrorMessage } from '@/shared/lib/api-client';
import { StaffNav } from './StaffNav';

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function ReportRow({ report }: { report: StaffReport }) {
  const queryClient = useQueryClient();

  const resolveMutation = useMutation({
    mutationFn: () => resolveReport(report.id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['staff', 'reports'] }),
  });

  return (
    <li className="flex flex-col gap-1 rounded-lg border p-3">
      <div className="font-medium">{report.pickup.street.name}</div>
      <div>{formatDate(report.pickup.date)}</div>
      <div>
        {report.pickup.startTime.slice(0, 5)} –{' '}
        {report.pickup.endTime.slice(0, 5)}
      </div>
      <div>{report.note ?? 'No note'}</div>
      <div>{report.status}</div>
      {report.status === 'OPEN' ? (
        <button
          type="button"
          className="self-start rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
          disabled={resolveMutation.isPending}
          onClick={() => resolveMutation.mutate()}
        >
          Resolve
        </button>
      ) : null}
      {resolveMutation.isError ? (
        <p className="text-sm text-red-600">
          {apiErrorMessage(resolveMutation.error, 'Could not resolve this report.')}
        </p>
      ) : null}
    </li>
  );
}

export function ReportsPage() {
  const reports = useQuery(reportsQuery);

  return (
    <div className="flex flex-col gap-4">
      <StaffNav />
      <h1 className="text-2xl font-bold">Missed pickup reports</h1>
      {reports.isPending ? <p className="text-sm">Loading…</p> : null}
      {reports.isError ? (
        <p className="text-sm text-red-600">Could not load reports.</p>
      ) : null}
      {reports.data?.length === 0 ? (
        <p className="text-sm text-neutral-500">No reports.</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {reports.data?.map((report) => (
          <ReportRow key={report.id} report={report} />
        ))}
      </ul>
    </div>
  );
}
