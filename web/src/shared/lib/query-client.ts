import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // 401 is auth state, not transient: retrying it only storms the API.
      retry: (count, error) =>
        !(
          error instanceof ApiError &&
          (error.status === 401 || error.status === 404)
        ) &&
        count < 2,
    },
  },
});
