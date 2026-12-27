import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { barangaysQuery, streetsQuery } from '@/features/public/api';

export function HomePage() {
  const navigate = useNavigate();
  const [barangayId, setBarangayId] = useState(0);

  const barangays = useQuery(barangaysQuery);
  const streets = useQuery(streetsQuery(barangayId));

  const selectedBarangay = barangays.data?.find((b) => b.id === barangayId);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Waste pickup schedule</h1>

      <div className="flex flex-col gap-1">
        <label htmlFor="barangay" className="text-sm font-medium">
          Barangay
        </label>
        <select
          id="barangay"
          className="rounded-lg border p-2"
          value={barangayId}
          onChange={(event) => setBarangayId(Number(event.target.value))}
        >
          <option value={0}>Choose a barangay</option>
          {barangays.data?.map((barangay) => (
            <option key={barangay.id} value={barangay.id}>
              {barangay.name}
            </option>
          ))}
        </select>
        {selectedBarangay?.isDemo ? (
          <span className="inline-block self-start rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            Demo data
          </span>
        ) : null}
        {barangays.isPending ? <p className="text-sm">Loading barangays…</p> : null}
        {barangays.isError ? (
          <p className="text-sm text-red-600">Could not load barangays.</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="street" className="text-sm font-medium">
          Street
        </label>
        <select
          id="street"
          className="rounded-lg border p-2"
          disabled={barangayId === 0 || streets.isPending}
          onChange={(event) => {
            const streetId = Number(event.target.value);
            if (streetId > 0) navigate(`/streets/${streetId}`);
          }}
        >
          <option value={0}>Choose a street</option>
          {streets.data?.map((street) => (
            <option key={street.id} value={street.id}>
              {street.name}
            </option>
          ))}
        </select>
        {barangayId > 0 && streets.isPending ? (
          <p className="text-sm">Loading streets…</p>
        ) : null}
        {streets.isError ? (
          <p className="text-sm text-red-600">Could not load streets.</p>
        ) : null}
      </div>
    </div>
  );
}
