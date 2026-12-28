import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./AuthContext";
import type { AuthUser } from "./api";
import { Skeleton } from "@/components/ui";

export function ProtectedRoute({
  roles,
  children,
}: {
  roles?: AuthUser["role"][];
  children: ReactNode;
}) {
  const { user, isPending } = useAuth();
  const location = useLocation();

  if (isPending) {
    return (
      <div className="flex flex-col gap-3 pt-6" aria-busy="true">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }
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
