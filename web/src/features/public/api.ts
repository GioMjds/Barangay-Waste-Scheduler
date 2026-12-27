import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/lib/api-client';

export interface Barangay {
  id: number;
  name: string;
  isDemo: boolean;
}

export interface StreetSummary {
  id: number;
  name: string;
}

export interface Pickup {
  id: number;
  date: string;
  startTime: string;
  endTime: string;
  wasteType: string;
  collectedBy: string;
  status: string;
  reason: string | null;
  changed: boolean;
}

export interface StreetPickups {
  street: { id: number; name: string };
  barangay: { id: number; name: string };
  isDemo: boolean;
  updatedAt: string;
  pickups: Pickup[];
  recentPickups: Pickup[];
}

export const barangaysQuery = queryOptions({
  queryKey: ['public', 'barangays'],
  queryFn: () => api<Barangay[]>('/v1/public/barangays'),
});

export const streetsQuery = (barangayId: number) =>
  queryOptions({
    queryKey: ['public', 'barangays', barangayId, 'streets'],
    queryFn: () =>
      api<StreetSummary[]>(`/v1/public/barangays/${barangayId}/streets`),
    enabled: barangayId > 0,
  });

export const streetPickupsQuery = (streetId: number) =>
  queryOptions({
    queryKey: ['public', 'streets', streetId, 'pickups'],
    queryFn: () =>
      api<StreetPickups>(`/v1/public/streets/${streetId}/pickups`),
    enabled: streetId > 0,
  });
