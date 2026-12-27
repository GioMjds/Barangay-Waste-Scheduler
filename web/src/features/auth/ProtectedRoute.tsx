import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import type { AuthUser } from './api';

export function ProtectedRoute({
  roles,
  children,
}: {
  roles?: AuthUser['role'][];
  children: ReactNode;
}) {
  const { user, isPending } = useAuth();
  const location = useLocation();

  if (isPending) return <p>Loading…</p>;
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/staff" replace />;
  }
  return <>{children}</>;
}
