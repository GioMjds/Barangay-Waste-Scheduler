import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/lib/api-client';

export const healthQuery = queryOptions({
  queryKey: ['health'],
  queryFn: () => api<{ status: string; db: string }>('/health'),
});
