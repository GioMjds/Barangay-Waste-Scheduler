import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { streetsQuery } from '@/features/public/api';
import {
  applyException,
  pickupsQuery,
  setPickupStatus,
  type StaffPickup,
} from '@/features/staff/api';
import { apiErrorMessage } from '@/shared/lib/api-client';
import { StaffNav } from './StaffNav';

function todayInManila(): string {
  return new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Manila',
  });
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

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
  const [newDate, setNewDate] = useState('');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['staff', 'pickups'] });

  const statusMutation = useMutation({
    mutationFn: (status: 'COLLECTED' | 'MISSED') =>
      setPickupStatus(pickup.id, status),
    onSuccess: invalidate,
  });

  const exceptionMutation = useMutation({
    mutationFn: (action: 'MOVE' | 'CANCEL') =>
      applyException({
        pickupId: pickup.id,
        action,
        newDate: action === 'MOVE' ? newDate : undefined,
        reason,
      }),
    onSuccess: invalidate,
  });

  const error =
    statusMutation.error ?? exceptionMutation.error;
  const errorText = error
    ? apiErrorMessage(error, 'Could not update this pickup.')
    : localError;

  const act = (action: 'MOVE' | 'CANCEL') => {
    setLocalError(null);
    if (!reason.trim()) {
      setLocalError('Reason is required.');
      return;
    }
    if (action === 'MOVE' && !newDate) {
      setLocalError('New date is required.');
      return;
    }
    exceptionMutation.mutate(action);
  };

  const actionable =
    pickup.status === 'SCHEDULED' || pickup.status === 'UNCONFIRMED';

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="font-medium">{streetName}</div>
      <div>{formatDate(pickup.date)}</div>
      <div>
        {formatTime(pickup.startTime)} – {formatTime(pickup.endTime)}
      </div>
      <div>{formatWasteType(pickup.wasteType)}</div>
      <div>{pickup.status}</div>
      {pickup.reason ? <div>Reason: {pickup.reason}</div> : null}

      {actionable ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
            disabled={statusMutation.isPending}
            onClick={() => statusMutation.mutate('COLLECTED')}
          >
            Collected
          </button>
          <button
            type="button"
            className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
            disabled={statusMutation.isPending}
            onClick={() => statusMutation.mutate('MISSED')}
          >
            Missed
          </button>
        </div>
      ) : null}

      {isOfficial && actionable ? (
        <div className="flex flex-col gap-2 border-t pt-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={`new-date-${pickup.id}`} className="text-sm font-medium">
              New date
            </label>
            <input
              id={`new-date-${pickup.id}`}
              type="date"
              className="rounded-lg border p-2"
              value={newDate}
              onChange={(event) => setNewDate(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`reason-${pickup.id}`} className="text-sm font-medium">
              Reason
            </label>
            <input
              id={`reason-${pickup.id}`}
              type="text"
              className="rounded-lg border p-2"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              disabled={exceptionMutation.isPending}
              onClick={() => act('MOVE')}
            >
              Move
            </button>
            <button
              type="button"
              className="rounded-lg border px-3 py-1.5 text-red-700 disabled:opacity-50"
              disabled={exceptionMutation.isPending}
              onClick={() => act('CANCEL')}
            >
              Cancel pickup
            </button>
          </div>
        </div>
      ) : null}

      {errorText ? <p className="text-sm text-red-600">{errorText}</p> : null}
    </li>
  );
}

export function TodayPage() {
  const { user } = useAuth();
  const today = todayInManila();

  const unconfirmed = useQuery(
    pickupsQuery({
      from: addDays(today, -3),
      to: today,
      status: 'UNCONFIRMED',
    }),
  );
  const todays = useQuery(pickupsQuery({ from: today, to: today }));
  const streets = useQuery(streetsQuery(user?.barangayId ?? 0));

  const streetNameById = new Map(
    (streets.data ?? []).map((street) => [street.id, street.name]),
  );
  const nameFor = (pickup: StaffPickup) =>
    streetNameById.get(pickup.streetId) ?? `Street ${pickup.streetId}`;

  const isOfficial = user?.role === 'OFFICIAL';
  const scheduledToday = (todays.data ?? []).filter(
    (pickup) => pickup.status === 'SCHEDULED',
  );

  return (
    <div className="flex flex-col gap-4">
      <StaffNav />
      <h1 className="text-2xl font-bold">Today</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Unconfirmed</h2>
        {unconfirmed.isPending ? <p className="text-sm">Loading…</p> : null}
        {unconfirmed.isError ? (
          <p className="text-sm text-red-600">Could not load unconfirmed pickups.</p>
        ) : null}
        {unconfirmed.data?.length === 0 ? (
          <p className="text-sm text-neutral-500">No unconfirmed pickups.</p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {unconfirmed.data?.map((pickup) => (
            <PickupRow
              key={pickup.id}
              pickup={pickup}
              streetName={nameFor(pickup)}
              isOfficial={isOfficial}
            />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Today&apos;s pickups</h2>
        <p className="text-sm text-neutral-500">{formatDate(today)}</p>
        {todays.isPending ? <p className="text-sm">Loading…</p> : null}
        {todays.isError ? (
          <p className="text-sm text-red-600">Could not load today&apos;s pickups.</p>
        ) : null}
        {todays.data && scheduledToday.length === 0 ? (
          <p className="text-sm text-neutral-500">No pickups scheduled for today.</p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {scheduledToday.map((pickup) => (
            <PickupRow
              key={pickup.id}
              pickup={pickup}
              streetName={nameFor(pickup)}
              isOfficial={isOfficial}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
