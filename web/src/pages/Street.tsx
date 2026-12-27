import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { streetPickupsQuery, type Pickup } from '@/features/public/api';

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function formatWasteType(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-PH');
}

function PickupRow({ pickup }: { pickup: Pickup }) {
  const cancelled = pickup.status === 'CANCELLED';
  return (
    <li
      className={
        cancelled
          ? 'rounded-lg border p-3 text-neutral-400 line-through'
          : 'rounded-lg border p-3'
      }
    >
      <div className="font-medium">{formatDate(pickup.date)}</div>
      <div>
        {formatTime(pickup.startTime)} – {formatTime(pickup.endTime)}
      </div>
      <div>{formatWasteType(pickup.wasteType)}</div>
      {cancelled ? <div>Cancelled{pickup.reason ? `: ${pickup.reason}` : ''}</div> : null}
    </li>
  );
}

export function StreetPage() {
  const { streetId } = useParams();
  const id = Number(streetId ?? 0);
  const { data, isPending, isError } = useQuery(streetPickupsQuery(id));

  if (isPending) return <p>Loading schedule…</p>;
  if (isError || !data) return <p>Could not load this schedule.</p>;

  return (
    <div className="flex flex-col gap-4">
      <Link to="/" className="text-sm text-blue-600 underline">
        ← All barangays
      </Link>

      <div>
        <h1 className="text-2xl font-bold">{data.street.name}</h1>
        <p className="text-neutral-600">{data.barangay.name}</p>
        {data.isDemo ? (
          <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            Demo data
          </span>
        ) : null}
      </div>

      <p className="text-sm text-neutral-500">
        Last updated: {formatUpdatedAt(data.updatedAt)}
      </p>

      {data.pickups.length === 0 ? (
        <p>No schedule yet</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.pickups.map((pickup) => (
            <PickupRow key={pickup.id} pickup={pickup} />
          ))}
        </ul>
      )}
    </div>
  );
}
