import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/lib/api-client';

export interface AuthUser {
  id: number;
  barangayId: number;
  role: 'OFFICIAL' | 'COLLECTOR';
}

export const meQuery = queryOptions({
  queryKey: ['auth', 'me'],
  queryFn: () => api<AuthUser>('/v1/auth/me'),
  retry: false,
});

export async function login(email: string, password: string): Promise<void> {
  // The httpOnly cookie is the session; the returned token is never stored.
  await api('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  await api('/v1/auth/logout', { method: 'POST' });
}
