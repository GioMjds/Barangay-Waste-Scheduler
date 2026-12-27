import { NavLink, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { logout } from '@/features/auth/api';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive
    ? 'rounded-lg bg-blue-600 px-3 py-1.5 text-white'
    : 'rounded-lg border px-3 py-1.5';

export function StaffNav() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      navigate('/login');
    },
  });

  if (!user) return null;

  const isOfficial = user.role === 'OFFICIAL';

  return (
    <header className="mb-4 flex flex-col gap-3">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        <NavLink to="/staff" end className={linkClass}>
          Today
        </NavLink>
        {isOfficial ? (
          <>
            <NavLink to="/staff/rules" className={linkClass}>
              Rules
            </NavLink>
            <NavLink to="/staff/reports" className={linkClass}>
              Reports
            </NavLink>
          </>
        ) : null}
        <button
          type="button"
          className="ml-auto rounded-lg border px-3 py-1.5 disabled:opacity-50"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
        >
          Logout
        </button>
      </nav>
      {logoutMutation.isError ? (
        <p className="text-sm text-red-600">Could not log out.</p>
      ) : null}
    </header>
  );
}
