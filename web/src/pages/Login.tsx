import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { login } from '@/features/auth/api';
import { useAuth } from '@/features/auth/AuthContext';
import { ApiError } from '@/shared/lib/api-client';

export function LoginPage() {
  const { user, isPending } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const loginMutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      const from = (location.state as { from?: unknown } | null)?.from;
      navigate(typeof from === 'string' && from.startsWith('/staff') ? from : '/staff');
    },
  });

  if (!isPending && user) return <Navigate to="/staff" replace />;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Staff sign in</h1>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          loginMutation.mutate();
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            className="rounded-lg border p-2"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className="rounded-lg border p-2"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        {loginMutation.isError ? (
          <p className="text-sm text-red-600">
            {loginMutation.error instanceof ApiError &&
            loginMutation.error.status === 401
              ? 'Invalid email or password.'
              : 'Could not sign in. Please try again.'}
          </p>
        ) : null}
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-50"
          disabled={loginMutation.isPending}
        >
          Sign in
        </button>
      </form>
    </div>
  );
}
