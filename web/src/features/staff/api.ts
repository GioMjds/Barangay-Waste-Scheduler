import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/lib/api-client';

export interface StaffStreet {
  id: number;
  name: string;
  barangayId: number;
}

export interface StaffRule {
  id: number;
  streetId: number;
  wasteType: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  collectedBy: string;
  active: boolean;
}

export interface StaffPickup {
  id: number;
  streetId: number;
  date: string;
  startTime: string;
  endTime: string;
  wasteType: string;
  collectedBy: string;
  status: string;
  reason: string | null;
  changed: boolean;
}

export interface StaffReport {
  id: number;
  pickupId: number;
  note: string | null;
  status: string;
  createdAt: string;
  pickup: {
    id: number;
    date: string;
    startTime: string;
    endTime: string;
    wasteType: string;
    status: string;
    street: { id: number; name: string };
  };
}

export interface CreateRuleInput {
  streetId: number;
  wasteType: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  collectedBy: string;
}

export const staffStreetsQuery = queryOptions({
  queryKey: ['staff', 'streets'],
  queryFn: () => api<StaffStreet[]>('/v1/streets'),
});

export const rulesQuery = queryOptions({
  queryKey: ['staff', 'rules'],
  queryFn: () => api<StaffRule[]>('/v1/rules'),
});

export interface StaffPickupPage {
  items: StaffPickup[];
  total: number;
  limit: number;
  offset: number;
}

export const PICKUPS_PAGE_SIZE = 20;

export const pickupsInfiniteQuery = (params: {
  from?: string;
  to?: string;
  status?: string;
}) =>
  infiniteQueryOptions({
    queryKey: [
      'staff',
      'pickups',
      params.from ?? '',
      params.to ?? '',
      params.status ?? '',
    ],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const search = new URLSearchParams();
      if (params.from) search.set('from', params.from);
      if (params.to) search.set('to', params.to);
      if (params.status) search.set('status', params.status);
      search.set('limit', String(PICKUPS_PAGE_SIZE));
      search.set('offset', String(pageParam));
      return api<StaffPickupPage>(`/v1/pickups?${search.toString()}`);
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.items.length === 0) return undefined;
      const nextOffset = lastPage.offset + lastPage.items.length;
      return nextOffset < lastPage.total ? nextOffset : undefined;
    },
  });

export const reportsQuery = queryOptions({
  queryKey: ['staff', 'reports'],
  queryFn: () => api<StaffReport[]>('/v1/reports'),
});

export function createStreet(name: string): Promise<StaffStreet> {
  return api<StaffStreet>('/v1/streets', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function createRule(input: CreateRuleInput): Promise<StaffRule> {
  return api<StaffRule>('/v1/rules', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function generateRule(
  ruleId: number,
): Promise<{ rowsCreated: number }> {
  return api<{ rowsCreated: number }>(`/v1/pickups/generate/${ruleId}`, {
    method: 'POST',
  });
}

export function setPickupStatus(
  id: number,
  status: 'COLLECTED' | 'MISSED',
): Promise<StaffPickup> {
  return api<StaffPickup>(`/v1/pickups/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function applyException(input: {
  pickupId: number;
  action: 'MOVE' | 'CANCEL';
  newDate?: string;
  reason: string;
}): Promise<StaffPickup[]> {
  return api<StaffPickup[]>('/v1/pickups/exceptions', {
    method: 'POST',
    body: JSON.stringify({
      pickupIds: [input.pickupId],
      action: input.action,
      ...(input.newDate ? { newDate: input.newDate } : {}),
      reason: input.reason,
    }),
  });
}

export function resolveReport(id: number): Promise<unknown> {
  return api(`/v1/reports/${id}/resolve`, { method: 'PATCH' });
}

export interface AdminAuditQuery {
  from?: string;
  to?: string;
  action?: string;
}

export const adminAuditQuery = queryOptions({
  queryKey: ['staff', 'admin', 'audit'],
  queryFn: () => api<AdminAuditQuery[]>('/v1/admin/audit'),
});

export interface AdminSchedulePreviewVariables {
  from: string;
  to: string;
}

export const adminSchedulePreviewQuery = queryOptions({
  queryKey: ['staff', 'admin', 'schedule', 'preview'],
  queryFn: () => api<{ date: string; count: number }[]>('/v1/admin/schedule/preview'),
});

export interface RangeExceptionsInput {
  pickupIds: number[];
  action: 'MOVE' | 'CANCEL';
  newDate?: string;
  reason: string;
}

export function applyRangeExceptions(input: RangeExceptionsInput): Promise<StaffPickup[]> {
  return api<StaffPickup[]>('/v1/admin/pickups/range-exceptions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
